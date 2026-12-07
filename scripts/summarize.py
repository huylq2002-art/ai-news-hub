"""Generate and normalize Vietnamese summaries via OpenAI-compatible providers."""

import json
import logging
import os
import re
import time
import unicodedata
from pathlib import Path

from openai import APIError, APIStatusError, OpenAI, OpenAIError


PROMPT_PATH = Path(__file__).resolve().parent / "prompts" / "summarize_vi.txt"
DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai/"
DEFAULT_MODEL = "gemini-3.1-flash-lite"
SUMMARY_POINTS = ("what_new", "what_changed", "who_can_use")
CATEGORIES = ("model_release", "product", "research", "open_source", "policy", "tutorial", "other")
ACCESS_VALUES = ("free", "partial", "paid", "none", "unknown")
VIETNAMESE_LETTERS = re.compile(
    "[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]",
    re.IGNORECASE,
)
LOG = logging.getLogger(__name__)


def fallback_summary(title, excerpt):
    return {
        "title_vi": title,
        "what_new": excerpt[:200],
        "what_changed": "",
        "who_can_use": "",
        "category": "other",
        "access": "unknown",
        "tags": [],
        "summary_status": "fallback",
    }


def normalize_tags(tags):
    normalized = []
    for tag in tags:
        if not isinstance(tag, str):
            continue
        ascii_tag = unicodedata.normalize("NFKD", tag.lower()).encode("ascii", "ignore").decode()
        slug = re.sub(r"[^a-z0-9]+", "-", ascii_tag).strip("-")
        if slug and slug not in normalized:
            normalized.append(slug)
        if len(normalized) == 3:
            break
    return normalized


def parse_summary(content):
    data = json.loads(content)
    if not isinstance(data, dict):
        raise ValueError("The summary must be a JSON object")

    summary = {}
    for field in ("title_vi", *SUMMARY_POINTS):
        value = data.get(field)
        if not isinstance(value, str) or not value.strip():
            raise ValueError(f"Missing or invalid {field}")
        value = unicodedata.normalize("NFC", " ".join(value.split()))
        if field == "title_vi":
            value = value[:90]
        else:
            sentences = re.split(r"(?<=[.!?])\s+", value, maxsplit=2)
            value = " ".join(sentences[:2])[:219]
        if len(value) > 40 and not VIETNAMESE_LETTERS.search(value):
            raise ValueError(f"{field} lacks Vietnamese diacritics")
        summary[field] = value

    if "category" not in data or "access" not in data or not isinstance(data.get("tags"), list):
        raise ValueError("Missing category, access, or tags")
    summary["category"] = data["category"] if data["category"] in CATEGORIES else "other"
    summary["access"] = data["access"] if data["access"] in ACCESS_VALUES else "unknown"
    summary["tags"] = normalize_tags(data["tags"])
    summary["summary_status"] = "ok"
    return summary


class Summarizer:
    def __init__(self):
        self.providers = []
        self.next_call_at = 0.0

        primary_key = os.getenv("LLM_API_KEY", "").strip()
        if primary_key:
            base_url = os.getenv("LLM_BASE_URL", "").strip() or DEFAULT_BASE_URL
            model = os.getenv("LLM_MODEL", "").strip() or DEFAULT_MODEL
            self.add_provider("Primary", base_url, primary_key, model)

        fallback_url = os.getenv("LLM_FALLBACK_BASE_URL", "").strip()
        fallback_key = os.getenv("LLM_FALLBACK_API_KEY", "").strip()
        fallback_model = os.getenv("LLM_FALLBACK_MODEL", "").strip()
        if fallback_url and fallback_key and fallback_model:
            self.add_provider("Fallback", fallback_url, fallback_key, fallback_model)

        if self.providers:
            self.prompt = PROMPT_PATH.read_text(encoding="utf-8")

    def add_provider(self, name, base_url, key, model):
        try:
            client = OpenAI(base_url=base_url, api_key=key, timeout=15.0, max_retries=0)
        except (OpenAIError, ValueError):
            LOG.warning("%s LLM configuration is invalid", name)
            return
        self.providers.append((name, client, model))

    def summarize(self, title, source, content, excerpt):
        if self.providers:
            prompt = self.prompt.replace("{source}", source).replace("{title}", title)
            prompt = prompt.replace("{content}", content[:6000])
            for name, client, model in self.providers:
                summary = self.call_provider(name, client, model, prompt)
                if summary is not None:
                    return summary
        return fallback_summary(title, excerpt)

    def call_provider(self, name, client, model, prompt):
        backoff = iter((2, 4, 8))
        retried_response = False
        # Allow one initial call and up to three retries per provider.
        for attempt in range(4):
            delay = self.next_call_at - time.monotonic()
            if delay > 0:
                time.sleep(delay)
            self.next_call_at = time.monotonic() + 4

            try:
                response = client.chat.completions.create(
                    model=model,
                    messages=[{"role": "user", "content": prompt}],
                )
            except APIStatusError as error:
                # Avoid logging exception bodies, URLs or headers from the SDK.
                status = error.status_code
                LOG.warning("%s LLM returned HTTP %s", name, status)
                if attempt == 3 or (status != 429 and not 500 <= status < 600):
                    break
                self.next_call_at = max(self.next_call_at, time.monotonic() + next(backoff))
                continue
            except APIError:
                LOG.warning("%s LLM request failed", name)
                break

            try:
                content = response.choices[0].message.content if response.choices else None
                return parse_summary(content)
            except (ValueError, TypeError):
                LOG.warning("%s LLM returned an invalid summary", name)
                if retried_response:
                    break
                retried_response = True
        return None
