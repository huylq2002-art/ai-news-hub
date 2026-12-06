# AGENTS.md

Instructions for every AI coding agent working in this repository (Claude Code, Codex, Antigravity).

## 0. Workspace boundary (strict, overrides everything else)

- Work **only inside this repository's root folder** (the one containing this file). Never create, edit, move or delete anything outside it: home folder, Desktop, Documents, other projects, system folders, global config files.
- No machine-wide changes: no global installs (`pip` outside `./.venv`, `npm -g`, `choco`, `winget`, `brew`, `apt`), no `git config --global`, no changes to environment variables, PATH, registry or system settings.
- Python packages go only into `./.venv` inside the repo.
- Git: only `origin` = `huylq2002-art/ai-news-hub`. Agents never push to `main`, never force-push, never delete branches or tags, never rewrite `main` history, never touch other repositories.
- No destructive commands (`rm -rf`, `del /s`, `git clean -fdx`, `git reset --hard`) unless they only affect files you created in the current task. If in doubt, stop and ask.
- Never read, print or upload files outside the repo (e.g. `~/.ssh`, browser data, other `.env` files).
- If a task seems to need anything outside these limits, **stop and ask the owner** instead of doing it.

## Rules

1. **Read [SPEC.md](SPEC.md) first.** It is the shared contract; it wins over anything else except the JSON schemas in `schemas/`.
2. **Language:** reply, write commit messages, PR descriptions and code comments in **English**. User-facing UI text and news summaries are **Vietnamese**.
3. **Stay in your lane:** only touch files your role owns (SPEC.md section 3). If you need a change elsewhere, propose it in your PR description.
4. **Branch + PR:** Codex and Antigravity work on their own branch (`codex/...`, `antigravity/...`), open a PR into `main`, and never merge their own PR. The Tech Lead may commit contract-only changes (SPEC.md, AGENTS.md, schemas/, docs/, scripts/prompts/) directly to `main`; agents should `git pull origin main` (or rebase) to pick them up.
5. **Never** commit secrets, hand-edit `data/news.json`, or use `innerHTML` with data.
6. Before opening a PR: run `python scripts/validate_data.py` and `pytest scripts/tests` (once they exist), and check `git diff main --stat` lists only files you own.

Task briefs per agent: [docs/prompts/codex.md](docs/prompts/codex.md), [docs/prompts/antigravity.md](docs/prompts/antigravity.md).
