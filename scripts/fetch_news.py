"""Fetch AI news, generate summaries, and atomically publish the feed."""

import argparse
import hashlib
import json
import logging
import os
import sys
import time
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from html.parser import HTMLParser
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urljoin, urlsplit

import feedparser
import requests
from trafilatura import extract

from summarize import PROMPT_PATH, SUMMARY_POINTS, Summarizer, fallback_summary
from validate_data import DataError, NEWS_PATH, read_json, validate_news


SOURCES_PATH = Path(__file__).resolve().with_name("sources.json")
PROMPT_VERSION_PATH = PROMPT_PATH.with_suffix(".version")
USER_AGENT = "ai-news-hub-bot/1.0"
ARTICLE_MAX_BYTES = 2 * 1024 * 1024
ARTICLE_MIN_CHARS = 300
MAX_ITEMS = 200
DEFAULT_MAX_NEW_ITEMS = 40
LOG = logging.getLogger(__name__)


@dataclass
class Article:
    id: str
    url: str
    source: dict
    published_at: str
    title: str
    excerpt: str
    content: str


class ArticleReader:
    def __init__(self):
        self.next_download_at = 0.0

    def read(self, article):
        rss_text = max(article.content, article.excerpt, key=len)
        delay = self.next_download_at - time.monotonic()
        if delay > 0:
            time.sleep(delay)

        page = bytearray()
        try:
            with requests.get(
                article.url, timeout=20, headers={"User-Agent": USER_AGENT}, stream=True,
            ) as response:
                response.raise_for_status()
                for chunk in response.iter_content(chunk_size=64 * 1024):
                    if len(page) + len(chunk) > ARTICLE_MAX_BYTES:
                        return rss_text
                    page.extend(chunk)
        except requests.RequestException:
            LOG.info("Could not download article %s; using feed text", article.id)
            return rss_text
        finally:
            self.next_download_at = time.monotonic() + 1

        try:
            page_text = (extract(bytes(page), include_comments=False) or "").strip()
        except Exception:
            LOG.warning("Could not extract article %s; using feed text", article.id)
            return rss_text
        if len(page_text) < ARTICLE_MIN_CHARS:
            return rss_text
        return max(page_text, rss_text, key=len)


class FeedText(HTMLParser):
    """Keep readable feed text, including the boundaries between paragraphs."""

    BLOCK_TAGS = {"p", "div", "br", "li", "ul", "ol", "blockquote", "h1", "h2", "h3", "pre"}

    def __init__(self):
        super().__init__()
        self.parts = []

    def handle_data(self, data):
        self.parts.append(data)

    def handle_starttag(self, tag, attrs):
        if tag in self.BLOCK_TAGS:
            self.parts.append(" ")

    def handle_endtag(self, tag):
        if tag in self.BLOCK_TAGS:
            self.parts.append(" ")


def feed_text(value):
    if not value:
        return ""
    text = value.get("value", "")
    if value.get("type") in {"text/html", "application/xhtml+xml"}:
        parser = FeedText()
        parser.feed(text)
        parser.close()
        text = "".join(parser.parts)
    return " ".join(text.split())


def utc_string(value):
    return value.strftime("%Y-%m-%dT%H:%M:%SZ")


def read_feed(source, cutoff, now):
    if source["type"] != "rss":
        raise ValueError(f"Unsupported feed type: {source['type']}")

    with requests.get(source["feed_url"], timeout=20, headers={"User-Agent": USER_AGENT}) as response:
        response.raise_for_status()
        feed_url = response.url
        feed = feedparser.parse(response.content, response_headers={"content-location": feed_url})

    if not feed.version or (feed.bozo and not feed.entries):
        raise ValueError("Response is not a readable RSS or Atom feed")

    articles = []
    source_label = {"id": source["id"], "name": source["name"]}
    for entry in feed.entries:
        date = entry.get("published_parsed") or entry.get("updated_parsed")
        title = feed_text(entry.get("title_detail"))
        link = entry.get("link")
        if not date or not title or not link:
            continue

        published_at = utc_string(datetime(*date[:6], tzinfo=UTC))
        if not cutoff <= published_at <= now:
            continue

        try:
            url = urljoin(feed_url, link)
            parts = urlsplit(url)
        except ValueError:
            continue
        if parts.scheme != "https" or not parts.hostname:
            continue

        excerpt = feed_text(entry.get("summary_detail"))
        content = next((text for detail in entry.get("content", []) if (text := feed_text(detail))), "")
        articles.append(
            Article(
                id=hashlib.sha1(url.encode("utf-8")).hexdigest()[:12],
                url=url,
                source=source_label,
                published_at=published_at,
                title=title,
                excerpt=excerpt or content,
                content=content or excerpt,
            )
        )
    return articles


def collect_articles(sources, cutoff, now):
    articles = []
    successful = 0
    for source in sources:
        if not source["enabled"]:
            continue
        try:
            new_articles = read_feed(source, cutoff, now)
        except (requests.RequestException, ValueError) as error:
            LOG.warning("Could not read %s: %s", source["id"], error)
            continue
        articles.extend(new_articles)
        successful += 1

    if not successful:
        raise DataError("No enabled news source could be read")
    return articles


def select_new(articles, existing, limit, now):
    seen_ids = {item["id"] for item in existing}
    seen_urls = {item["url"] for item in existing}
    existing_dates = [item["published_at"] for item in existing if item["published_at"] <= now]
    selected = []
    for article in sorted(articles, key=lambda article: article.published_at, reverse=True):
        if len(selected) == limit:
            break
        if article.id in seen_ids or article.url in seen_urls:
            continue
        # Existing items win timestamp ties, matching the order used when merging.
        saved_ahead = sum(date >= article.published_at for date in existing_dates)
        if saved_ahead + len(selected) >= MAX_ITEMS:
            break
        selected.append(article)
        seen_ids.add(article.id)
        seen_urls.add(article.url)
    return selected


def read_prompt_version():
    version = PROMPT_VERSION_PATH.read_text(encoding="utf-8").strip()
    if not version.isascii() or not version.isdecimal():
        raise DataError(f"{PROMPT_VERSION_PATH}: expected a non-negative integer")
    return int(version)


def make_news_item(article, fetched_at, result, prompt_version):
    item = {
        "id": article.id,
        "url": article.url,
        "source": article.source,
        "published_at": article.published_at,
        "fetched_at": fetched_at,
        "category": result["category"],
        "tags": result["tags"],
        "title": {"vi": result["title_vi"], "en": ""},
        "summary": {point: {"vi": result[point], "en": ""} for point in SUMMARY_POINTS},
        "access": result["access"],
        "summary_status": result["summary_status"],
    }
    if item["summary_status"] == "ok":
        item["prompt_version"] = str(prompt_version)
    return item


def merge_items(existing, new, cutoff, now):
    recent = [item for item in existing + new if cutoff <= item["published_at"] <= now]
    return sorted(recent, key=lambda item: item["published_at"], reverse=True)[:MAX_ITEMS]


def is_sample(item):
    return item["title"]["vi"].startswith("[MẪU]")


def retry_article(item, feed_article):
    # Only fallback text is an excerpt from the source article.
    saved_excerpt = item["summary"]["what_new"]["vi"] if item["summary_status"] == "fallback" else ""
    return Article(
        id=item["id"],
        url=item["url"],
        source=item["source"],
        published_at=item["published_at"],
        title=feed_article.title if feed_article else item["title"]["vi"],
        excerpt=(feed_article.excerpt if feed_article else "") or saved_excerpt,
        content=feed_article.content if feed_article else saved_excerpt,
    )


def generate_news(existing, sources, limit, no_llm, now):
    prompt_version = read_prompt_version()
    generated_at = utc_string(now)
    cutoff = utc_string(now - timedelta(days=60))
    existing_items = [item for item in existing["items"] if not is_sample(item)]
    retry_ids = {
        item["id"] for item in existing_items
        if item["summary_status"] == "fallback"
        or "prompt_version" not in item
        or int(item["prompt_version"]) < prompt_version
    }
    articles = collect_articles(sources, cutoff, generated_at)
    new_articles = select_new(articles, existing_items, limit, generated_at)
    summarizer = Summarizer() if not no_llm and limit and (new_articles or retry_ids) else None
    reader = ArticleReader()

    new_items = []
    for article in new_articles:
        if summarizer:
            result = summarizer.summarize(article.title, article.source["name"], reader.read(article), article.excerpt)
        else:
            result = fallback_summary(article.title, article.excerpt)
        new_items.append(make_news_item(article, generated_at, result, prompt_version))

    items = merge_items(existing_items, new_items, cutoff, generated_at)
    remaining = limit - len(new_articles)
    retried = updated = 0
    if summarizer and remaining and retry_ids:
        # If a feed repeats a URL, use the most recent entry for its text.
        feed_by_url = {article.url: article for article in sorted(articles, key=lambda article: article.published_at)}
        retry_indices = [index for index, item in enumerate(items) if item["id"] in retry_ids]
        # The stable sort preserves newest-first order within each group.
        retry_indices.sort(key=lambda index: items[index]["summary_status"] != "fallback")
        for index in retry_indices[:remaining]:
            item = items[index]
            article = retry_article(item, feed_by_url.get(item["url"]))
            content = reader.read(article)
            retried += 1
            if not content and item["summary_status"] == "ok":
                continue
            result = summarizer.summarize(article.title, article.source["name"], content, article.excerpt)
            if result["summary_status"] == "ok":
                items[index] = make_news_item(article, generated_at, result, prompt_version)
                updated += 1

    fallback_count = sum(item["summary_status"] == "fallback" for item in new_items)
    LOG.info("Added %d new articles (%d fallback)", len(new_items), fallback_count)
    LOG.info("Updated %d of %d retried articles", updated, retried)
    return {
        "schema_version": existing["schema_version"],
        "generated_at": generated_at,
        "items": [item for item in items if not is_sample(item)],
    }


def write_news(path, output):
    temporary_path = None
    try:
        # Use the same directory so the validated file can replace the old one atomically.
        with NamedTemporaryFile(
            mode="w", encoding="utf-8", newline="\n", dir=path.parent,
            prefix=f".{path.name}.", suffix=".tmp", delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)
            temporary.write(output)
        validate_news(read_json(temporary_path), temporary_path)
        temporary_path.replace(path)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def non_negative_integer(value):
    try:
        number = int(value)
    except ValueError:
        number = -1
    if number < 0:
        raise argparse.ArgumentTypeError("expected a non-negative integer")
    return number


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true", help="Print the JSON without writing it.")
    parser.add_argument("--no-llm", action="store_true", help="Use feed excerpts and skip all LLM calls.")
    parser.add_argument("--limit", type=non_negative_integer, help="Lower the combined limit for new articles and retries.")
    args = parser.parse_args(argv)
    try:
        limit = non_negative_integer(os.getenv("MAX_NEW_ITEMS", str(DEFAULT_MAX_NEW_ITEMS)))
    except argparse.ArgumentTypeError as error:
        parser.error(f"MAX_NEW_ITEMS: {error}")
    if args.limit is not None:
        limit = min(limit, args.limit)

    try:
        existing = read_json(NEWS_PATH)
        validate_news(existing, NEWS_PATH)
        data = generate_news(existing, read_json(SOURCES_PATH), limit, args.no_llm, datetime.now(UTC))
        output = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
        if args.dry_run:
            validate_news(data, NEWS_PATH)
            print(output, end="")
        else:
            write_news(NEWS_PATH, output)
    except (DataError, OSError) as error:
        LOG.error("%s", error)
        return 1
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    logging.getLogger("openai").setLevel(logging.WARNING)
    sys.exit(main())
