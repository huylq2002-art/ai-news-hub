import hashlib
import json
from copy import deepcopy
from datetime import UTC, datetime, timedelta
from pathlib import Path
from unittest.mock import Mock

import pytest
import requests

import fetch_news
from validate_data import DataError, validate_news


NOW = datetime(2026, 12, 7, 12, tzinfo=UTC)
SOURCE = {
    "id": "example", "name": "Example AI", "feed_url": "https://example.com/feed.xml",
    "type": "rss", "enabled": True,
}


@pytest.fixture
def mock_feed(monkeypatch):
    response = requests.Response()
    response.status_code = 200
    response.url = SOURCE["feed_url"]
    response._content = (Path(__file__).parent / "fixtures" / "news.xml").read_bytes()
    response._content_consumed = True
    request = Mock(return_value=response)
    monkeypatch.setattr(fetch_news.requests, "get", request)
    return request


@pytest.fixture
def article_page(monkeypatch):
    article = fetch_news.Article(
        "0123456789ab", "https://example.com/news/article", SOURCE,
        fetch_news.utc_string(NOW), "Article title", "RSS summary", "More details from the RSS feed.",
    )
    response = requests.Response()
    response.status_code = 200
    response.url = article.url
    response._content = b"<html><body><article>Article body</article></body></html>"
    response._content_consumed = True
    request = Mock(return_value=response)
    monkeypatch.setattr(fetch_news.requests, "get", request)
    return article, request


def test_extracts_main_text_from_article_page(article_page):
    article, request = article_page
    body = (
        "The team released a new evaluation toolkit this morning. It measures how well assistants "
        "can work with graphs and tables across several example tasks. The public repository includes "
        "sample datasets with detailed annotations. Students can download the examples to compare model "
        "responses and reproduce the evaluation locally using a script provided by the research team."
    )
    request.return_value._content = f"<html><body><article><p>{body}</p></article></body></html>".encode()

    assert fetch_news.ArticleReader().read(article) == body
    request.assert_called_once_with(
        article.url, timeout=20, headers={"User-Agent": "ai-news-hub-bot/1.0"}, stream=True,
    )


@pytest.mark.parametrize("page_text", [None, "x" * 299, "x" * 300])
def test_uses_longer_rss_field_if_page_text_is_missing_short_or_shorter(article_page, monkeypatch, page_text):
    article, _ = article_page
    article.excerpt = "RSS summary with more detail. " * 12
    monkeypatch.setattr(fetch_news, "extract", Mock(return_value=page_text))

    assert fetch_news.ArticleReader().read(article) == article.excerpt


def test_short_page_is_rejected_even_when_it_is_longer_than_rss(article_page, monkeypatch):
    article, _ = article_page
    monkeypatch.setattr(fetch_news, "extract", Mock(return_value="x" * 299))

    assert fetch_news.ArticleReader().read(article) == article.content


def test_download_and_extraction_failures_use_rss(article_page, monkeypatch):
    article, request = article_page
    extract = Mock(side_effect=ValueError("Unreadable article"))
    monkeypatch.setattr(fetch_news, "extract", extract)

    assert fetch_news.ArticleReader().read(article) == article.content
    extract.assert_called_once()
    extract.reset_mock()
    request.side_effect = requests.Timeout("Article download timed out")
    assert fetch_news.ArticleReader().read(article) == article.content
    extract.assert_not_called()


def test_article_download_stops_at_size_limit(article_page, monkeypatch):
    article, request = article_page

    def oversized_page(chunk_size):
        for _ in range(fetch_news.ARTICLE_MAX_BYTES // chunk_size):
            yield b"x" * chunk_size
        yield b"x"
        pytest.fail("Article download continued past the size limit")

    request.return_value.iter_content = oversized_page
    extract = Mock()
    monkeypatch.setattr(fetch_news, "extract", extract)

    assert fetch_news.ArticleReader().read(article) == article.content
    extract.assert_not_called()


def test_article_downloads_are_spaced_one_second_apart(article_page, monkeypatch):
    article, _ = article_page
    monkeypatch.setattr(fetch_news.time, "monotonic", Mock(side_effect=[0.0, 0.5, 0.75, 2.0]))
    sleep = Mock()
    monkeypatch.setattr(fetch_news.time, "sleep", sleep)
    monkeypatch.setattr(fetch_news, "extract", Mock(return_value=None))
    reader = fetch_news.ArticleReader()

    reader.read(article)
    sleep.assert_not_called()
    reader.read(article)
    sleep.assert_called_once_with(0.75)


@pytest.fixture
def mock_article_reader(monkeypatch):
    read = Mock(side_effect=lambda article: max(article.content, article.excerpt, key=len))
    monkeypatch.setattr(fetch_news.ArticleReader, "read", read)
    return read


@pytest.fixture
def mock_summarize(monkeypatch):
    summarize = Mock(return_value={
        "title_vi": "Tin mới", "what_new": "Có bản mới.", "what_changed": "Nhanh hơn.",
        "who_can_use": "Đã phát hành.", "category": "product", "access": "free", "tags": ["ai"],
        "summary_status": "ok",
    })
    monkeypatch.setattr(fetch_news, "Summarizer", lambda: Mock(summarize=summarize))
    return summarize


def test_only_newest_unique_articles_are_summarized(mock_feed, mock_article_reader, mock_summarize, existing_news):
    data = fetch_news.generate_news(existing_news, [SOURCE], limit=2, no_llm=False, now=NOW)

    new_items = [item for item in data["items"] if item["source"]["id"] == SOURCE["id"]]
    assert [item["url"] for item in new_items] == [
        "https://example.com/news/newest", "https://example.com/news/second",
    ]
    assert new_items[0]["published_at"] == "2026-12-06T19:40:00Z"
    assert new_items[0]["id"] == hashlib.sha1(new_items[0]["url"].encode()).hexdigest()[:12]
    assert new_items[0]["summary_status"] == "ok"
    assert new_items[0]["prompt_version"] == str(fetch_news.read_prompt_version())
    assert new_items[0]["title"] == {"vi": "Tin mới", "en": ""}
    assert new_items[1]["source"] == {"id": SOURCE["id"], "name": SOURCE["name"]}
    assert mock_summarize.call_count == 2
    mock_summarize.assert_called_with(
        "Second newest article", SOURCE["name"], "Full feed content. Another paragraph.",
        "Feed excerpt & details.",
    )
    mock_feed.assert_called_once_with(
        SOURCE["feed_url"], timeout=20, headers={"User-Agent": "ai-news-hub-bot/1.0"},
    )
    validate_news(data, Path("generated.json"))


def test_duplicate_feed_entries_are_removed_before_summarizing(mock_feed, existing_news):
    data = fetch_news.generate_news(existing_news, [SOURCE, SOURCE], limit=10, no_llm=True, now=NOW)
    items = [item for item in data["items"] if item["source"]["id"] == SOURCE["id"]]
    assert len(items) == 3
    assert len({item["url"] for item in items}) == 3
    assert all(item["summary_status"] == "fallback" for item in items)
    assert all("prompt_version" not in item for item in items)


def test_merge_trims_age_and_capacity():
    now = fetch_news.utc_string(NOW)
    cutoff = fetch_news.utc_string(NOW - timedelta(days=60))
    old = {"id": "old", "published_at": fetch_news.utc_string(NOW - timedelta(days=61))}
    edge = {"id": "edge", "published_at": cutoff}
    assert fetch_news.merge_items([old], [edge], cutoff, now) == [edge]

    items = [
        {"id": str(offset), "published_at": fetch_news.utc_string(NOW - timedelta(hours=offset))}
        for offset in range(201)
    ]
    assert fetch_news.merge_items(items[1:] + [old], items[:1], cutoff, now) == items[:200]


def test_skips_articles_that_would_be_trimmed(mock_feed, mock_article_reader, mock_summarize, existing_news):
    item = existing_news["items"][0]
    prompt_version = str(fetch_news.read_prompt_version())
    existing_news["items"] = [
        {
            **item,
            "id": f"{index:012x}",
            "published_at": "2026-12-06T18:00:00Z",
            "summary_status": "ok",
            "prompt_version": prompt_version,
        }
        for index in range(200)
    ]
    data = fetch_news.generate_news(existing_news, [SOURCE], limit=15, no_llm=False, now=NOW)

    assert len(data["items"]) == 200
    assert data["items"][0]["url"] == "https://example.com/news/newest"
    mock_summarize.assert_called_once()


def test_new_articles_use_budget_before_saved_fallbacks(mock_feed, mock_article_reader, mock_summarize, existing_news):
    known, older = existing_news["items"]

    data = fetch_news.generate_news(existing_news, [SOURCE], limit=4, no_llm=False, now=NOW)

    assert [call.args[0] for call in mock_summarize.call_args_list] == [
        "Newest article", "Second newest article", "Third newest article", "Known article",
    ]
    mock_summarize.assert_called_with(
        "Known article", known["source"]["name"], "This article is already in the feed.",
        "This article is already in the feed.",
    )
    recovered = next(item for item in data["items"] if item["id"] == known["id"])
    assert {key: recovered[key] for key in ("id", "url", "source", "published_at")} == {
        key: known[key] for key in ("id", "url", "source", "published_at")
    }
    assert recovered["title"] == {"vi": "Tin mới", "en": ""}
    assert recovered["summary"] == {
        "what_new": {"vi": "Có bản mới.", "en": ""},
        "what_changed": {"vi": "Nhanh hơn.", "en": ""},
        "who_can_use": {"vi": "Đã phát hành.", "en": ""},
    }
    assert recovered["category"] == "product"
    assert recovered["access"] == "free"
    assert recovered["tags"] == ["ai"]
    assert recovered["summary_status"] == "ok"
    assert recovered["prompt_version"] == str(fetch_news.read_prompt_version())
    assert recovered["fetched_at"] == fetch_news.utc_string(NOW)
    assert older in data["items"]
    validate_news(data, Path("generated.json"))


def test_saved_fallbacks_retry_newest_first_without_feed_entries(
    monkeypatch, mock_article_reader, mock_summarize, existing_news,
):
    known, older = existing_news["items"]
    monkeypatch.setattr(fetch_news, "collect_articles", Mock(return_value=[]))
    mock_summarize.side_effect = [fetch_news.fallback_summary("Unused", "Unused"), mock_summarize.return_value]

    data = fetch_news.generate_news(existing_news, [SOURCE], limit=2, no_llm=False, now=NOW)

    assert [call.args[0].url for call in mock_article_reader.call_args_list] == [known["url"], older["url"]]
    assert data["items"][0] == known
    assert data["items"][1]["id"] == older["id"]
    assert data["items"][1]["summary_status"] == "ok"
    saved_excerpt = older["summary"]["what_new"]["vi"]
    mock_summarize.assert_called_with(older["title"]["vi"], older["source"]["name"], saved_excerpt, saved_excerpt)


def test_retries_fallbacks_then_outdated_summaries_with_remaining_budget(
    monkeypatch, tmp_path, mock_article_reader, mock_summarize, existing_news,
):
    version_path = tmp_path / "summarize_vi.version"
    version_path.write_text("10\n", encoding="utf-8")
    monkeypatch.setattr(fetch_news, "PROMPT_VERSION_PATH", version_path)
    base = existing_news["items"][0]
    saved = [
        {
            **base,
            "id": f"{index:012x}",
            "url": f"https://example.com/news/{index}",
            "published_at": fetch_news.utc_string(NOW - timedelta(hours=index)),
            "title": {"vi": title, "en": ""},
            "summary_status": status,
            **version,
        }
        for index, (title, status, version) in enumerate([
            ("Current", "ok", {"prompt_version": "10"}),
            ("Future", "ok", {"prompt_version": "11"}),
            ("Outdated", "ok", {"prompt_version": "9"}),
            ("Unversioned", "ok", {}),
            ("Newest fallback", "fallback", {}),
            ("Older fallback", "fallback", {}),
            ("Beyond budget", "ok", {}),
        ], start=1)
    ]
    existing_news["items"] = saved
    new = fetch_news.Article(
        "abc123def456", "https://example.com/news/new", {"id": SOURCE["id"], "name": SOURCE["name"]},
        fetch_news.utc_string(NOW - timedelta(hours=12)), "New article", "RSS", "RSS",
    )
    monkeypatch.setattr(fetch_news, "collect_articles", Mock(return_value=[new]))
    mock_article_reader.side_effect = None
    mock_article_reader.return_value = "Full article text"

    data = fetch_news.generate_news(existing_news, [SOURCE], limit=5, no_llm=False, now=NOW)

    assert [call.args[0] for call in mock_summarize.call_args_list] == [
        "New article", "Newest fallback", "Older fallback", "Outdated", "Unversioned",
    ]
    assert all(call.args[2] == "Full article text" for call in mock_summarize.call_args_list)
    by_id = {item["id"]: item for item in data["items"]}
    for item in saved[2:6]:
        recovered = by_id[item["id"]]
        assert recovered["prompt_version"] == "10"
        assert recovered["fetched_at"] == fetch_news.utc_string(NOW)
        assert {key: recovered[key] for key in ("id", "url", "published_at", "source")} == {
            key: item[key] for key in ("id", "url", "published_at", "source")
        }
    assert by_id[new.id]["prompt_version"] == "10"
    for item in [*saved[:2], saved[-1]]:
        assert by_id[item["id"]] == item
    validate_news(data, Path("generated.json"))


def test_failed_resummary_preserves_old_ok_item(monkeypatch, mock_article_reader, mock_summarize, existing_news):
    old_item = {**existing_news["items"][0], "summary_status": "ok", "prompt_version": "0"}
    expected = deepcopy(old_item)
    existing_news["items"] = [old_item]
    monkeypatch.setattr(fetch_news, "collect_articles", Mock(return_value=[]))
    mock_article_reader.side_effect = None
    mock_article_reader.return_value = "Full article text"
    mock_summarize.return_value = fetch_news.fallback_summary("Failed", "Failed")

    data = fetch_news.generate_news(existing_news, [SOURCE], limit=1, no_llm=False, now=NOW)

    mock_summarize.assert_called_once()
    assert data["items"] == [expected]


def test_outdated_summary_is_preserved_without_source_text(
    monkeypatch, mock_article_reader, mock_summarize, existing_news,
):
    old_item = {**existing_news["items"][0], "summary_status": "ok"}
    existing_news["items"] = [old_item]
    monkeypatch.setattr(fetch_news, "collect_articles", Mock(return_value=[]))

    data = fetch_news.generate_news(existing_news, [SOURCE], limit=1, no_llm=False, now=NOW)

    mock_article_reader.assert_called_once()
    mock_summarize.assert_not_called()
    assert data["items"] == [old_item]


def test_sample_items_are_removed_without_llm(mock_feed, existing_news):
    sample, real = existing_news["items"]
    sample["title"] = {"vi": "[MẪU] Tin mẫu", "en": ""}

    data = fetch_news.generate_news(existing_news, [SOURCE], limit=0, no_llm=True, now=NOW)

    assert data["items"] == [real]


def test_source_failure_continues_and_all_fail_returns_one(mock_feed, monkeypatch, caplog):
    response = mock_feed.return_value
    bad_source = {**SOURCE, "id": "unavailable", "feed_url": "https://example.com/unavailable"}
    mock_feed.side_effect = [requests.Timeout("timed out"), response]
    assert fetch_news.collect_articles([bad_source, SOURCE], "2026-12-06T00:00:00Z", fetch_news.utc_string(NOW))
    assert "Could not read unavailable" in caplog.text

    mock_feed.side_effect = requests.Timeout("timed out")
    real_read_json = fetch_news.read_json
    monkeypatch.setattr(
        fetch_news, "read_json",
        lambda path: [bad_source] if path == fetch_news.SOURCES_PATH else real_read_json(path),
    )
    assert fetch_news.main(["--no-llm", "--dry-run"]) == 1


def test_dry_run_skips_llm_and_honors_environment_limit(mock_feed, monkeypatch, tmp_path, capsys, existing_news):
    class FixedDatetime(datetime):
        @classmethod
        def now(cls, tz=None):
            return NOW

    path = tmp_path / "news.json"
    fetch_news.write_news(path, json.dumps(existing_news))
    contents_before = path.read_bytes()
    source_path = tmp_path / "sources.json"
    source_path.write_text(json.dumps([SOURCE]), encoding="utf-8")
    monkeypatch.setattr(fetch_news, "NEWS_PATH", path)
    monkeypatch.setattr(fetch_news, "SOURCES_PATH", source_path)
    monkeypatch.setattr(fetch_news, "datetime", FixedDatetime)
    monkeypatch.setattr(fetch_news, "Summarizer", Mock(side_effect=AssertionError("LLM used")))
    monkeypatch.setenv("MAX_NEW_ITEMS", "1")

    assert fetch_news.main(["--no-llm", "--dry-run", "--limit", "3"]) == 0
    output = capsys.readouterr().out
    data = json.loads(output)
    assert output.endswith("\n")
    assert len(data["items"]) == len(existing_news["items"]) + 1
    assert next(item for item in data["items"] if item["source"]["id"] == SOURCE["id"])["summary_status"] == "fallback"
    assert path.read_bytes() == contents_before
    mock_feed.assert_called_once_with(SOURCE["feed_url"], timeout=20, headers={"User-Agent": fetch_news.USER_AGENT})
    validate_news(data, path)

    assert fetch_news.main(["--no-llm", "--limit", "1"]) == 0
    assert path.read_bytes().decode("utf-8") == output


@pytest.mark.parametrize("options, expected", [([], 40), (["--limit", "3"], 3)])
def test_default_budget_is_40_with_a_cli_limit_override(monkeypatch, capsys, existing_news, options, expected):
    articles = [
        fetch_news.Article(
            id=f"{index:012x}",
            url=f"https://example.com/news/new-{index}",
            source={"id": SOURCE["id"], "name": SOURCE["name"]},
            published_at=fetch_news.utc_string(NOW - timedelta(minutes=index + 1)),
            title="New article",
            excerpt="RSS excerpt",
            content="RSS content",
        )
        for index in range(45)
    ]
    monkeypatch.setattr(fetch_news, "collect_articles", Mock(return_value=articles))
    monkeypatch.setattr(fetch_news, "read_json", lambda path: existing_news if path == fetch_news.NEWS_PATH else [SOURCE])
    monkeypatch.setattr(fetch_news, "datetime", Mock(now=lambda tz: NOW))

    assert fetch_news.main(["--dry-run", "--no-llm", *options]) == 0

    items = json.loads(capsys.readouterr().out)["items"]
    assert sum(item["source"]["id"] == SOURCE["id"] for item in items) == expected


def test_invalid_output_keeps_existing_file(tmp_path, existing_news):
    path = tmp_path / "news.json"
    original = json.dumps(existing_news)
    fetch_news.write_news(path, original)
    with pytest.raises(DataError, match="generated_at"):
        fetch_news.write_news(path, '{"items": [], "schema_version": "1.0"}')
    assert path.read_text(encoding="utf-8") == original
    assert list(tmp_path.iterdir()) == [path]
