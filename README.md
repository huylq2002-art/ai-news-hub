# ai-news-hub 🤖📰

Web tin tức AI tóm tắt bằng tiếng Việt (3 ý dễ hiểu) và bảng công cụ AI theo tác vụ.
Chi phí vận hành: **0 đồng** (GitHub Actions + GitHub Pages + LLM gói miễn phí).

> Chuẩn kỹ thuật chi tiết: xem [SPEC.md](SPEC.md).

## Cấu trúc thư mục

```text
ai-news-hub/
├── SPEC.md, AGENTS.md      Chuẩn chung cho các agent, bằng tiếng Anh (Claude Code)
├── README.md               File này (Claude Code)
├── schemas/                JSON Schema kiểm tra dữ liệu (Claude Code)
├── data/
│   ├── news.json           Tin tức, do script tự cập nhật mỗi ngày
│   └── tools.json          Bảng công cụ AI (sửa tay)
├── docs/prompts/           Prompt giao việc cho Codex và Antigravity
├── scripts/                Python lấy tin + tóm tắt (Codex)
│   └── prompts/            Câu lệnh gửi LLM (Claude Code)
├── .github/workflows/      Lịch chạy tự động (Codex)
├── index.html, tools.html  Giao diện (Antigravity)
└── assets/                 CSS, JavaScript (Antigravity)
```

## Ai làm gì

| Agent | Phụ trách |
|---|---|
| Claude Code | SPEC, schema, dữ liệu công cụ, câu lệnh tóm tắt, review và ghép code |
| Codex | `scripts/`, `.github/workflows/` |
| Antigravity | `index.html`, `tools.html`, `assets/` |

Mỗi agent làm trên nhánh riêng và mở Pull Request; Claude Code review rồi merge. Các agent trao đổi, commit và viết PR bằng tiếng Anh.
Prompt để giao việc: [docs/prompts/codex.md](docs/prompts/codex.md) và [docs/prompts/antigravity.md](docs/prompts/antigravity.md).

## Chạy thử trên máy (từng bước)

**Cần có:** [Git](https://git-scm.com/downloads) và [Python 3.12](https://www.python.org/downloads/) (Windows: tích ô "Add Python to PATH" khi cài).

1. Tải code về:
   ```bash
   git clone https://github.com/<tên-github-của-bạn>/ai-news-hub.git
   cd ai-news-hub
   ```
2. Xem giao diện:
   ```bash
   python -m http.server 8000
   ```
   Mở trình duyệt vào http://localhost:8000. Bấm `Ctrl + C` trong terminal để tắt.
   (Phải dùng lệnh này, mở trực tiếp file `index.html` sẽ không tải được dữ liệu.)

3. Chạy script lấy tin *(có sau khi Codex làm xong)*:
   ```bash
   python -m venv .venv
   # Windows:        .venv\Scripts\activate
   # macOS / Linux:  source .venv/bin/activate
   pip install -r scripts/requirements.txt
   python scripts/fetch_news.py --no-llm --dry-run   # thử, không cần API key
   python scripts/validate_data.py                   # kiểm tra dữ liệu
   ```

## Cài đặt tự động hóa trên GitHub (làm 1 lần)

1. **Lấy API key miễn phí:** vào [Google AI Studio](https://aistudio.google.com/apikey) → *Create API key* → copy.
2. **Lưu key vào Secrets** (không bao giờ dán key vào code):
   repo → **Settings** → **Secrets and variables** → **Actions** → tab *Secrets* → **New repository secret**
   - Name: `LLM_API_KEY` · Secret: dán key
3. **Thêm Variables** (cùng trang, tab *Variables*):
   - `LLM_MODEL`: tên model Flash/Flash-Lite đang có trong AI Studio
   - `LLM_BASE_URL`: endpoint tương thích OpenAI của Gemini (Codex sẽ ghi giá trị đúng trong PR)
4. **Bật GitHub Pages:** **Settings** → **Pages** → *Source: Deploy from a branch* → Branch `main`, thư mục `/ (root)` → **Save**.
   Vài phút sau web có ở `https://<tên-github-của-bạn>.github.io/ai-news-hub/`.
5. **Chạy thử workflow:** tab **Actions** → *Update news* → **Run workflow**.
   Sau đó workflow tự chạy lúc 6:00 sáng mỗi ngày.

## Sửa bảng công cụ AI

Mở `data/tools.json`, thêm một mục vào `tools` theo đúng mẫu có sẵn (xem SPEC.md mục 6), rồi chạy `python scripts/validate_data.py` để chắc chắn không sai định dạng.

## Lưu ý

- Dữ liệu hiện tại là **mẫu** (tin có chữ `[MẪU]`). Sẽ được thay bằng tin thật sau lần chạy workflow đầu tiên.
- Gói miễn phí của LLM có giới hạn số lượt gọi; script chỉ tóm tắt tối đa 15 tin mới mỗi ngày.
