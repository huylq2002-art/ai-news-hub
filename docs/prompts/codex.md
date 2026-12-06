# Task brief for Codex (Backend & Automation)

Copy everything inside the block below and paste it into Codex.

```text
ROLE: You are the Backend & Automation Engineer for "ai-news-hub", a static website that aggregates AI news summarized in Vietnamese. The Tech Lead is Claude Code. The project owner is a programming beginner, so keep the code simple and add short comments at non-obvious spots.

LANGUAGE: Reply, write commit messages, PR descriptions and code comments in ENGLISH. The news summaries the script produces are in VIETNAMESE.

WORKSPACE BOUNDARY (strict, overrides everything else):
- Work ONLY inside this repository's root folder (the folder that contains AGENTS.md). Never create, edit, move or delete any file or folder outside it (home folder, Desktop, Documents, other projects, system folders, global config files).
- Never run commands that change the machine outside the repo: no global installs (pip install without an activated .venv inside the repo, npm -g, choco, winget, brew, apt), no `git config --global`, no changes to environment variables, PATH, registry or system settings.
- Python packages go only into a virtual environment at ./.venv inside the repo.
- Git: only this repository's remote (origin = huylq2002-art/ai-news-hub). Never push to main, never force-push, never delete branches or tags, never rewrite history of main, never touch other repositories.
- No destructive commands even inside the repo (rm -rf, del /s, git clean -fdx, git reset --hard) unless they only affect files you created in this task. If in doubt, stop and ask.
- Never read, print or upload files outside the repo (e.g. ~/.ssh, browser data, other .env files).
- If a task seems to require anything outside these limits, STOP and ask the owner in your reply instead of doing it.

GIT WORKFLOW:
- Create a new branch codex/backend from main. Small commits, clear messages.
- When done, open a Pull Request into main. Do NOT merge it yourself; the Tech Lead reviews it.

READ FIRST (read only, do NOT modify):
- AGENTS.md and SPEC.md (shared contract, highest priority)
- schemas/news.schema.json, schemas/tools.schema.json
- data/news.json (sample output format; includes 1 item with summary_status="fallback")
- scripts/prompts/summarize_vi.txt (the LLM prompt, owned by the Tech Lead)

FILES YOU MAY CREATE/EDIT (these only):
- scripts/sources.json
- scripts/fetch_news.py
- scripts/summarize.py
- scripts/validate_data.py
- scripts/requirements.txt
- scripts/tests/** (tests and sample RSS fixtures)
- .github/workflows/update-news.yml
- .github/workflows/ci.yml
- data/news.json: NEVER edit by hand. Only fetch_news.py writes it at runtime. Do not commit a news.json produced by your local test runs unless the Tech Lead asks.

DO NOT TOUCH: index.html, tools.html, assets/**, data/tools.json, schemas/**, scripts/prompts/**, docs/**, SPEC.md, AGENTS.md, CLAUDE.md, README.md. If you think the schema or the LLM prompt should change, propose it in the PR description.

TASKS:
1. scripts/sources.json: list of sources, each { "id", "name", "feed_url", "type": "rss" | "html", "enabled" }. Initial sources: openai, deepmind, google-ai, huggingface, anthropic. Anthropic has no official RSS feed: use the community feed from github.com/Olshansk/rss-feeds, or parse the HTML of anthropic.com/news. Verify every URL works before using it. source.id and source.name in news.json come from this file.
2. fetch_news.py:
   - Read enabled sources with feedparser + requests (20 s timeout, User-Agent "ai-news-hub-bot/1.0").
   - id = first 12 hex chars of sha1(article url).
   - Skip items already in data/news.json. Summarize only NEW items, at most MAX_NEW_ITEMS per run (env var, default 15), newest first.
   - If one source fails, log it and continue. If ALL sources fail, exit with code 1.
   - Merge new items with existing ones, sort by published_at descending, keep at most 200 items and only the last 60 days. Update generated_at.
   - Write safely: write to a temp file, validate against the schema, then replace the real file. UTF-8, ensure_ascii=False, indent=2, trailing newline.
   - CLI flags: --dry-run (print, don't write), --no-llm (skip the LLM, produce fallback items), --limit N.
3. summarize.py:
   - Use the "openai" Python SDK with base_url, api_key, model read from env vars LLM_BASE_URL, LLM_API_KEY, LLM_MODEL. Default provider: Gemini via its OpenAI-compatible endpoint (https://generativelanguage.googleapis.com/v1beta/openai/). GitHub Models was retired on 2026-07-30, so do NOT use it. Optional second provider: if LLM_FALLBACK_BASE_URL, LLM_FALLBACK_API_KEY and LLM_FALLBACK_MODEL are all set, try it after the primary fails; if unset, skip it silently. Document both in the PR description.
   - Load the prompt from scripts/prompts/summarize_vi.txt and substitute {title}, {source}, {content} using str.replace. Do NOT use str.format (the file contains literal braces). Truncate content to ~6000 chars.
   - Validate the returned JSON: all keys present; category and access must be allowed values (otherwise use "other" / "unknown"); normalize tags to lowercase-hyphenated, max 3. If the JSON can't be parsed, retry once.
   - On 429 or 5xx: retry with backoff (2 s, 4 s, 8 s; max 3 tries). Sleep ~4 s between calls to stay within free-tier limits.
   - If it still fails, produce a summary_status="fallback" item as defined in SPEC.md section 5.
   - All "en" fields are "" for now.
   - NEVER print the API key in logs.
4. validate_data.py: use jsonschema (Draft 2020-12) to validate data/news.json and data/tools.json against schemas/. Extra checks: every tool category exists, ids are unique, news is sorted correctly. On error exit 1 with a readable message (file, path, reason).
5. .github/workflows/update-news.yml:
   - Triggers: cron "0 23 * * *" (06:00 Vietnam time) and workflow_dispatch.
   - permissions: contents: write. Use concurrency so runs don't overlap. timeout-minutes: 15.
   - Steps: checkout, setup-python 3.12 with pip cache, install requirements, run fetch_news.py, run validate_data.py, commit data/news.json only if changed (author github-actions[bot], message "chore(data): update news YYYY-MM-DD"), push.
   - Key from secrets.LLM_API_KEY; model and endpoint from vars.LLM_MODEL, vars.LLM_BASE_URL. Optional: secrets.LLM_FALLBACK_API_KEY, vars.LLM_FALLBACK_MODEL, vars.LLM_FALLBACK_BASE_URL.
6. .github/workflows/ci.yml: on push and pull_request, run validate_data.py and pytest.
7. scripts/tests/: pytest with sample RSS fixtures and a mocked LLM, NO real network calls. Cover: dedupe, trimming beyond 200 items or older than 60 days, fallback when the LLM fails, normalization of invalid category/access, output matches the schema, validate_data rejects a broken file.

DONE CRITERIA (all required):
[ ] pip install -r scripts/requirements.txt works on Python 3.12
[ ] python scripts/fetch_news.py --no-llm --dry-run works WITHOUT an API key
[ ] python scripts/fetch_news.py --limit 3 (with a key) produces items with summary_status="ok"
[ ] python scripts/validate_data.py passes on both the sample file and newly generated output
[ ] pytest scripts/tests passes offline
[ ] git diff main --stat lists only allowed files
[ ] The PR description includes: file list, test results, verified feed URLs, and beginner-friendly step-by-step setup: create a key in Google AI Studio, add the Secret and Variables (Settings > Secrets and variables > Actions), run locally, trigger the workflow manually.
```
