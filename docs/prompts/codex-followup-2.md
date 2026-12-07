# Codex follow-up 2: re-summarize weak items with the new prompt

Copy everything inside the block below and paste it into Codex.

```text
Follow AGENTS.md (section 0 workspace boundary + rules) and SPEC.md v1.2. Reply, commit and write the PR in English.

CONTEXT: The owner reports many news items still read "chưa rõ" and some still show English text. Causes: (1) ~15 items were summarized from RSS teasers before full-text extraction existed and are never redone; (2) fallback items (English title/excerpt) clear slowly because the budget is 15 per run. The Tech Lead has already pushed to main: an improved prompt (scripts/prompts/summarize_vi.txt), a prompt version file scripts/prompts/summarize_vi.version (currently "2"), and an optional news item field "prompt_version" in schemas/news.schema.json.

GIT: git checkout main && git pull origin main, then branch codex/followup-2. Open a PR into main. Do not merge. Normal push only.

FILES YOU MAY EDIT: scripts/fetch_news.py, scripts/summarize.py, scripts/tests/**, .github/workflows/update-news.yml. Nothing else. Do not hand-edit or commit data/news.json.

TASKS:
A. Read the integer in scripts/prompts/summarize_vi.version at startup. Every successfully summarized item gets "prompt_version": "<that integer as string>". Fallback items do not get the field.
B. Re-summarization queue, processed after brand-new items and sharing the run budget, in this priority order:
   1) summary_status="fallback" items (newest first),
   2) "ok" items whose prompt_version is missing or lower than the current version (newest first).
   Re-summarize with the full-text reader from PR #3. On success replace the item in place (keep id, url, published_at, source). On failure keep the old item unchanged (do NOT downgrade an "ok" item to fallback).
C. Budget: raise the default MAX_NEW_ITEMS to 40 (still overridable by env var / --limit), and keep the ~4 s spacing between LLM calls. Make sure the workflow timeout (currently 15 min) still fits 40 calls plus page downloads; raise to 25 min if needed.
D. Guard against English output: after parsing the LLM JSON, if title_vi or any of the three points looks English (e.g. no Vietnamese diacritics at all in a text longer than 40 chars), retry once; if still English, treat as a failure (rule B: keep the old item).
E. Tests (offline, mocked): prompt_version stamping, queue priority (new > fallback > outdated ok), failed re-summary keeps the old ok item, English-output guard, default budget 40. All existing tests must pass.

DONE CRITERIA:
[ ] pytest scripts/tests passes offline; python scripts/validate_data.py passes
[ ] python scripts/fetch_news.py --no-llm --dry-run works without a key
[ ] git diff origin/main --stat lists only allowed files
[ ] PR description: what changed and test output
```
