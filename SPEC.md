# SPEC.md — Shared contract for ai-news-hub

> Every agent (Claude Code, Codex, Antigravity) **must read this file before working**.
> Only the Tech Lead (Claude Code) edits this file. To propose a change, write it in your Pull Request description.
> **Agents communicate in English** (replies, commit messages, PR descriptions, code comments).
> **User-facing content is Vietnamese** (UI text, news summaries).

Version: 1.2 · Updated: 2026-12-07

## 1. Goal

A zero-cost static website with 2 pages:

1. **AI News** (`index.html`): news from official sources (OpenAI, Google DeepMind, Google AI, Hugging Face, Anthropic…). Each item is summarized in Vietnamese for beginners in 3 points:
   - **What's new?** (`what_new`) — UI label: "Có gì mới?"
   - **How is it different from before?** (`what_changed`) — UI label: "Khác gì trước đây?"
   - **Can ordinary people / students use it?** (`who_can_use`) — UI label: "Mình dùng được không?"
2. **AI Tools** (`tools.html`): a catalog of AI tools by task, with filters, showing how far the free tier goes, ease of use, and the official link.

Display language: **Vietnamese**. Data is always bilingual (`vi`/`en`) so English can be switched on later without code changes.

Audience: the project owner first (daily use), then general users and students in Vietnam. The owner is a programming beginner: keep code simple and readable, and add short comments at non-obvious spots.

## 2. Tech stack

| Layer | Technology |
|---|---|
| Frontend | Plain HTML + CSS + JavaScript (ES modules). No framework, no npm, no build step, no CDN libraries |
| Data | `data/news.json`, `data/tools.json` |
| Backend | Python 3.12: `feedparser`, `requests`, `openai` (SDK), `jsonschema`, `pytest` |
| LLM | Any OpenAI-compatible endpoint. Primary: Gemini API free tier (`https://generativelanguage.googleapis.com/v1beta/openai/`). No second provider required (GitHub Models was retired on 2026-07-30); if the LLM fails, items are saved with `summary_status = "fallback"` and retried later only if a second provider is configured via optional `LLM_FALLBACK_*` variables |
| Automation | GitHub Actions, cron `0 23 * * *` (06:00 Vietnam time) + manual trigger |
| Hosting | GitHub Pages, branch `main`, root folder (public repo) |

## 3. File ownership (mandatory)

| Path | Owner | Everyone else |
|---|---|---|
| `SPEC.md`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `.gitignore`, `.nojekyll` | Claude Code | read only |
| `schemas/**` | Claude Code | read only |
| `data/tools.json` | Claude Code (and the owner by hand) | read only |
| `data/news.json` | **Only** `scripts/fetch_news.py` writes it. Initial sample by Claude Code | read only, never hand-edit |
| `scripts/prompts/**` | Claude Code | Codex loads it in code |
| `docs/**` | Claude Code | read only |
| `scripts/**` (except `scripts/prompts/`) | Codex | do not touch |
| `.github/workflows/**` | Codex | do not touch |
| `index.html`, `tools.html`, `assets/**` | Antigravity | do not touch |

Workflow: each agent works on its own branch (`codex/...`, `antigravity/...`) and opens a Pull Request into `main`. Claude Code reviews and merges. Never merge your own PR.

## 4. Shared data conventions

- **LocalizedText** = `{"vi": string, "en": string}`. Both keys always present. `en` may be `""`; the UI then falls back to `vi`.
- Datetimes: ISO 8601 UTC, `YYYY-MM-DDTHH:MM:SSZ`. Dates: `YYYY-MM-DD`.
- `id`: lowercase letters, digits, hyphens. News items: `id = sha1(url)[:12]` (hex).
- URLs always start with `https://`.
- JSON files: UTF-8, Vietnamese not escaped (`ensure_ascii=False`), 2-space indent, trailing newline.
- `schema_version`: additive change → `1.x`; renamed/removed field → `2.0`.
- The machine-checkable source of truth is `schemas/*.schema.json` (JSON Schema Draft 2020-12). If SPEC and schema disagree, **the schema wins**; report it to the Tech Lead.

## 5. `data/news.json`

```text
{
  schema_version: "1.0",
  generated_at:   datetime,
  items: [ {
    id:            sha1(url)[:12],
    url:           https://... (original article),
    source:        { id, name },
    published_at:  datetime,
    fetched_at:    datetime,
    category:      model_release | product | research | open_source | policy | tutorial | other,
    tags:          [string] (max 5, lowercase-hyphenated),
    title:         LocalizedText (vi must be non-empty),
    summary: {
      what_new:     LocalizedText,
      what_changed: LocalizedText,
      who_can_use:  LocalizedText
    },
    access:         free | partial | paid | none | unknown,
    summary_status: ok | fallback,
    prompt_version: string of digits (optional; version of the LLM prompt that produced the summary)
  } ]
}
```

Rules:
- Sorted by `published_at` descending (newest first).
- Keep at most **200 items** and only items from the last **60 days**.
- `summary_status = "fallback"`: the LLM failed. `title.vi` = original title, `what_new.vi` = original excerpt (≤ 200 chars), the other two points = `""`. The UI shows a "Chưa tóm tắt" (not summarized yet) badge.
- `access` meaning: `free` fully free · `partial` free with limits · `paid` requires payment · `none` not released to users (research/announcement) · `unknown` not stated.

## 6. `data/tools.json`

```text
{
  schema_version: "1.0",
  updated_at:     date,
  categories: [ {
    id, name: LocalizedText, icon: emoji,
    description:    LocalizedText (optional; one line on what the category is for),
    recommendation: LocalizedText (optional; "which tool to pick when" comparison verdict)
  } ],
  tools: [ {
    id, name, vendor, url,
    categories:          [category id] (must exist in categories),
    description:         LocalizedText,
    pricing: {
      model:         free | freemium | paid | open_source,
      free_tier:     LocalizedText (how far the free tier goes),
      paid_from_usd: number | null (USD/month, null = unknown)
    },
    ease_of_use:         1..5 (5 = very easy),
    vietnamese_support:  good | basic | none,
    platforms:           [web | ios | android | desktop | extension | api],
    best_for:            LocalizedText (optional; who/what it suits best),
    strengths:           [LocalizedText] (optional, max 3),
    limitations:         [LocalizedText] (optional, max 3),
    last_verified:       date
  } ]
}
```

Content rule: every category has **at least 3 tools** (a tool may belong to several categories). All tools curated by the Tech Lead fill `best_for`, `strengths`, `limitations`, and every category fills `description` and `recommendation`.

## 7. Summary generation (LLM)

- The current prompt version is in `scripts/prompts/summarize_vi.version` (a single integer). Items whose `prompt_version` is missing or lower than it are eligible for re-summarization (see the Codex brief).

- The LLM prompt lives in `scripts/prompts/summarize_vi.txt` (owned by Claude Code). Code only loads it and substitutes `{title}`, `{source}`, `{content}` with `str.replace` (**not `str.format`** — the file contains literal `{}` from the JSON example).
- Output language: Vietnamese. Audience: beginners and Vietnamese students. Short sentences, no jargon (or explain it in parentheses).
- Each point: max 2 sentences, under 220 characters. Never invent facts not in the article.

## 8. Security

- The API key lives only in GitHub Secrets (`LLM_API_KEY`). Model and endpoint live in GitHub Variables (`LLM_MODEL`, `LLM_BASE_URL`). Optional second provider: `LLM_FALLBACK_API_KEY` (Secret), `LLM_FALLBACK_MODEL`, `LLM_FALLBACK_BASE_URL` (Variables); if unset, it is skipped. Never commit `.env`, never print the key to logs.
- Frontend: JSON data is rendered only via `textContent` / `createElement`, **never `innerHTML`**. External links use `target="_blank" rel="noopener noreferrer"` and accept only `https://` URLs.

## 9. Project-wide definition of done

- [ ] `python scripts/validate_data.py` passes
- [ ] `pytest scripts/tests` passes offline
- [ ] The site works via `python -m http.server 8000` and on GitHub Pages
- [ ] The daily workflow succeeds and commits `data/news.json`
- [ ] No file changed outside its owner's scope (section 3)
