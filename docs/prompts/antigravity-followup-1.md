# Antigravity follow-up 1: tool comparison view, hide unsummarized news

Copy everything inside the block below and paste it into Antigravity.

```text
Follow AGENTS.md (section 0 workspace boundary + rules) and SPEC.md v1.2. Reply, commit and write the PR in English. UI text stays Vietnamese.

CONTEXT: The Tech Lead pushed to main a richer data/tools.json (schema 1.1): 16 tools, at least 3 per category, plus new optional fields:
- categories[].description, categories[].recommendation (LocalizedText)
- tools[].best_for (LocalizedText), tools[].strengths and tools[].limitations (arrays of LocalizedText, max 3)
News items may now carry an optional "prompt_version" field (ignore it in the UI).

GIT: git checkout main && git pull origin main, then branch antigravity/followup-1. Open a PR into main with screenshots. Do not merge. Normal push only. If you cannot open the PR (no gh CLI), push the branch and give the owner the compare link.

FILES YOU MAY EDIT: index.html, tools.html, assets/** only.

TASKS:
1. Tools page, comparison view (main ask from the owner: "có phần so sánh"):
   - When a category chip is selected, show above the list a "So sánh nhanh" panel: the category description, then the recommendation text in a highlighted box labelled "Nên chọn gì?".
   - Below it, a side-by-side comparison of the tools in that category: one column per tool (horizontal scroll with snap on mobile is OK here; cards must stay readable at 375px). Rows: Phù hợp nhất cho (best_for), Gói miễn phí (pricing.free_tier), Trả phí từ, Độ dễ dùng, Tiếng Việt, Điểm mạnh (strengths as a list), Hạn chế (limitations as a list), Link.
   - With "Tất cả" selected, no comparison panel; the existing table/cards stay, and each tool row/card gets a collapsible "Điểm mạnh / Hạn chế" section.
   - All optional fields must degrade gracefully when missing (old data).
   - Add a small note under the tools list: "Giá và hạn mức miễn phí có thể thay đổi. Kiểm tra lần cuối: <last_verified>."
2. News page: hide items with summary_status="fallback" by default (they show English text). Add a toggle/checkbox "Hiện cả tin chưa tóm tắt" (off by default, synced to URL ?all=1). The result count reflects what is shown.
3. Keep every rule from the original brief: no innerHTML with data, https-only links, i18n via UI_STRINGS, keyboard access, dark mode, no horizontal page scroll at 375px (the comparison scroller may scroll inside its own container).

BROWSER TESTS:
- python -m http.server 8000; test at 375, 768, 1280 widths, light and dark. 0 console errors.
- Tools: each of the 6 chips shows the comparison panel with ≥3 columns and the recommendation box. "Tất cả" shows no panel. ?cat=code loads with the panel.
- News: by default no item shows the "Chưa tóm tắt" badge; enabling the toggle shows them; ?all=1 restores the toggle on reload.
- Lighthouse mobile Accessibility ≥ 90, Performance ≥ 90.

DONE CRITERIA:
[ ] All tests above pass, screenshots in the PR (or listed in your reply)
[ ] git diff origin/main --stat lists only index.html, tools.html, assets/**
```
