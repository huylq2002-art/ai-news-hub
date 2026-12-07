import json
from types import SimpleNamespace
from unittest.mock import Mock

import httpx
import pytest
from openai import APIStatusError

import summarize


VALID = {
    "title_vi": "Tin tức AI", "what_new": "Có bản mới.", "what_changed": "Nhanh hơn.",
    "who_can_use": "Có thể dùng thử.", "category": "product", "access": "partial", "tags": [],
}


def completion(content):
    return SimpleNamespace(choices=[SimpleNamespace(message=SimpleNamespace(content=content))])


def status_error(status):
    response = httpx.Response(status, request=httpx.Request("POST", "https://example.com/llm"))
    return APIStatusError("private test key", response=response, body=None)


@pytest.fixture
def clock(monkeypatch):
    clock = SimpleNamespace(now=0.0, delays=[])

    def sleep(delay):
        clock.delays.append(delay)
        clock.now += delay

    monkeypatch.setattr(summarize, "time", SimpleNamespace(monotonic=lambda: clock.now, sleep=sleep))
    return clock


def test_normalizes_invalid_category_access_and_tags():
    response = {
        **VALID, "category": "invalid", "access": ["not an access value"],
        "tags": [" AI Tools ", "AI__TOOLS", "Mô hình", "C++", "ignored"],
    }
    data = summarize.parse_summary(json.dumps(response))
    assert data["category"] == "other"
    assert data["access"] == "unknown"
    assert data["tags"] == ["ai-tools", "mo-hinh", "c"]
    assert data["summary_status"] == "ok"


def test_invalid_json_retried_once_and_prompt_keeps_json_braces(monkeypatch, clock):
    create = Mock(side_effect=[completion("bad JSON"), completion(json.dumps(VALID))])
    constructor = Mock(return_value=SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create))))
    monkeypatch.setattr(summarize, "OpenAI", constructor)
    monkeypatch.setenv("LLM_API_KEY", "primary-key")

    result = summarize.Summarizer().summarize("Article title", "Example AI", "x" * 6100, "Excerpt")

    assert result["summary_status"] == "ok"
    assert create.call_count == 2
    assert clock.delays == [4]
    constructor.assert_called_once_with(
        base_url=summarize.DEFAULT_BASE_URL, api_key="primary-key", timeout=15.0, max_retries=0,
    )
    prompt = create.call_args.kwargs["messages"][0]["content"]
    assert '{\n  "title_vi"' in prompt
    assert "Source: Example AI\nOriginal title: Article title" in prompt
    assert prompt.endswith("x" * 6000 + "\n")


@pytest.mark.parametrize("field", ["title_vi", *summarize.SUMMARY_POINTS])
def test_english_fields_retry_once_then_fail(monkeypatch, clock, field):
    english = {**VALID, field: "The new toolkit helps students compare AI responses."}
    client = Mock()
    create = client.chat.completions.create
    create.return_value = completion(json.dumps(english))
    monkeypatch.setattr(summarize, "OpenAI", Mock(return_value=client))
    monkeypatch.setenv("LLM_API_KEY", "primary-key")

    result = summarize.Summarizer().summarize("Original", "Publisher", "Article text", "Excerpt")

    assert create.call_count == 2
    assert clock.delays == [4]
    assert result == summarize.fallback_summary("Original", "Excerpt")


def test_accepts_vietnamese_after_english_retry(monkeypatch, clock):
    english = {**VALID, "title_vi": "The new toolkit helps students compare AI responses."}
    vietnamese = {**VALID, "title_vi": "Học sinh có thể dùng bộ công cụ OpenAI để so sánh câu trả lời"}
    client = Mock()
    create = client.chat.completions.create
    create.side_effect = [completion(json.dumps(english)), completion(json.dumps(vietnamese))]
    monkeypatch.setattr(summarize, "OpenAI", Mock(return_value=client))
    monkeypatch.setenv("LLM_API_KEY", "primary-key")

    result = summarize.Summarizer().summarize("Original", "Publisher", "Article text", "Excerpt")

    assert result["summary_status"] == "ok"
    assert result["title_vi"] == vietnamese["title_vi"]
    assert create.call_count == 2
    assert clock.delays == [4]


def test_transient_errors_retry_then_produce_fallback(monkeypatch, clock, caplog):
    create = Mock(side_effect=[status_error(429), status_error(500), status_error(503), status_error(503)])
    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=create)))
    monkeypatch.setattr(summarize, "OpenAI", Mock(return_value=client))
    monkeypatch.setenv("LLM_API_KEY", "private test key")
    monkeypatch.setenv("LLM_FALLBACK_BASE_URL", "https://unused.example/llm")

    data = summarize.Summarizer().summarize("Original", "Example AI", "Full content", "X" * 220)

    assert data["summary_status"] == "fallback"
    assert data["title_vi"] == "Original"
    assert data["what_new"] == "X" * 200
    assert data["what_changed"] == data["who_can_use"] == ""
    assert data["access"] == "unknown"
    assert create.call_count == 4
    assert clock.delays == [4, 4, 8]
    assert "private test key" not in caplog.text
    assert "Fallback" not in caplog.text


def test_uses_configured_second_provider_after_primary_fails(monkeypatch, clock):
    primary = Mock()
    primary.chat.completions.create.side_effect = status_error(401)
    secondary = Mock()
    secondary.chat.completions.create.return_value = completion(json.dumps(VALID))
    constructor = Mock(side_effect=[primary, secondary])
    monkeypatch.setattr(summarize, "OpenAI", constructor)
    monkeypatch.setenv("LLM_API_KEY", "primary-key")
    monkeypatch.setenv("LLM_FALLBACK_BASE_URL", "https://example.com/llm")
    monkeypatch.setenv("LLM_FALLBACK_API_KEY", "second-key")
    monkeypatch.setenv("LLM_FALLBACK_MODEL", "second-model")

    data = summarize.Summarizer().summarize("Title", "Source", "Content", "Excerpt")

    assert data["summary_status"] == "ok"
    primary.chat.completions.create.assert_called_once()
    assert secondary.chat.completions.create.call_args.kwargs["model"] == "second-model"
    assert constructor.call_args.kwargs["base_url"] == "https://example.com/llm"
    assert clock.delays == [4]
