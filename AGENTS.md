# AGENTS.md

Instructions for every AI coding agent working in this repository (Claude Code, Codex, Antigravity).

1. **Read [SPEC.md](SPEC.md) first.** It is the shared contract; it wins over anything else except the JSON schemas in `schemas/`.
2. **Language:** reply, write commit messages, PR descriptions and code comments in **English**. User-facing UI text and news summaries are **Vietnamese**.
3. **Stay in your lane:** only touch files your role owns (SPEC.md section 3). If you need a change elsewhere, propose it in your PR description.
4. **Branch + PR:** Codex and Antigravity work on their own branch (`codex/...`, `antigravity/...`), open a PR into `main`, and never merge their own PR. The Tech Lead may commit contract-only changes (SPEC.md, AGENTS.md, schemas/, docs/, scripts/prompts/) directly to `main`; agents should `git pull origin main` (or rebase) to pick them up.
5. **Never** commit secrets, hand-edit `data/news.json`, or use `innerHTML` with data.
6. Before opening a PR: run `python scripts/validate_data.py` and `pytest scripts/tests` (once they exist), and check `git diff main --stat` lists only files you own.

Task briefs per agent: [docs/prompts/codex.md](docs/prompts/codex.md), [docs/prompts/antigravity.md](docs/prompts/antigravity.md).
