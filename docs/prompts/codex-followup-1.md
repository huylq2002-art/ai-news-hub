# Codex follow-up 1: better summaries, retry fallbacks, drop samples

Copy everything inside the block below and paste it into Codex.

```text
Follow AGENTS.md (section 0 workspace boundary + rules) and SPEC.md. Reply, commit and write the PR in English.

CONTEXT: PR #1 is merged and the daily workflow runs with Gemini. Live data on main (commit b0e00a7) shows 3 problems:
1. Summaries are too thin. RSS entries only carry a short teaser, so most points read "Bài chưa nói rõ ...". Example: the OpenAI "Dot" item and the Hugging Face "EVA-Bench" item.
2. 16 items saved as summary_status="fallback" during the first run (before the API key existed) are never re-summarized, because dedupe skips existing ids.
3. The 4 sample items with titles starting "[MẪU]" (and placeholder URLs) are still in data/news.json.

GIT: git checkout main && git pull origin main, then create branch codex/followup-1. Open a PR into main. Do not merge it. Normal push only, no force-push.

FILES YOU MAY EDIT: scripts/fetch_news.py, scripts/summarize.py, scripts/requirements.txt, scripts/tests/**, .github/workflows/update-news.yml (only if needed). Nothing else. Do not hand-edit data/news.json and do not commit a locally generated one.

TASKS:
A. Full article text: before summarizing, download the article page (same User-Agent, 20 s timeout, max 2 MB) and extract the main text. Prefer the "trafilatura" library (pin a version range in requirements.txt); fall back to the RSS summary/content if download or extraction fails or returns < 300 chars. Pass the longer of the two to the LLM (still truncated to ~6000 chars). Respect a polite 1 s delay between page downloads.
B. Retry fallbacks: on each run, existing items with summary_status="fallback" are eligible for re-summarization, newest first, and they share the same MAX_NEW_ITEMS budget with brand-new items (new items first, then fallbacks). On success, replace the item in place (keep id, url, published_at; update fetched_at, title, summary, category, access, tags, summary_status="ok"). On failure keep it as fallback.
C. Drop samples: when writing output, remove any item whose title.vi starts with "[MẪU]". Keep this rule permanently (it is cheap and protects against the seed file).
D. Tests (offline, mocked network/LLM): extraction fallback to RSS text, fallback items get retried and replaced, budget ordering (new before fallback), sample items removed. Existing 15 tests must still pass.

DONE CRITERIA:
[ ] pytest scripts/tests passes offline; python scripts/validate_data.py passes
[ ] python scripts/fetch_news.py --no-llm --dry-run works without a key
[ ] git diff origin/main --stat lists only allowed files
[ ] PR description: what changed, test output, and one before/after example summary if you could run it with a key (skip and say so if no key locally)
```
