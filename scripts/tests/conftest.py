import sys
from pathlib import Path

import httpx
import pytest
import requests


sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    def block_network(*args, **kwargs):
        pytest.fail("Unit tests must mock all HTTP requests")

    monkeypatch.setattr(requests.Session, "request", block_network)
    monkeypatch.setattr(httpx.Client, "send", block_network)
    for suffix in ("API_KEY", "BASE_URL", "MODEL"):
        monkeypatch.delenv(f"LLM_{suffix}", raising=False)
        monkeypatch.delenv(f"LLM_FALLBACK_{suffix}", raising=False)
    monkeypatch.delenv("MAX_NEW_ITEMS", raising=False)


@pytest.fixture
def existing_news():
    item = {
        "id": "0123456789ab",
        "url": "https://example.com/news/known",
        "source": {"id": "existing", "name": "Existing source"},
        "published_at": "2026-12-06T20:00:00Z",
        "fetched_at": "2026-12-07T00:00:00Z",
        "title": {"vi": "Tin đã lưu", "en": ""},
        "summary": {
            "what_new": {"vi": "Nội dung bài viết", "en": ""},
            "what_changed": {"vi": "", "en": ""},
            "who_can_use": {"vi": "", "en": ""},
        },
        "category": "other",
        "access": "unknown",
        "tags": [],
        "summary_status": "fallback",
    }
    older = {
        **item, "id": "abcdef012345", "url": "https://example.com/news/saved",
        "published_at": "2026-12-04T20:00:00Z",
    }
    return {"schema_version": "1.0", "generated_at": item["fetched_at"], "items": [item, older]}
