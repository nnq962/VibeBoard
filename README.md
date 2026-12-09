# VibeBoard 1.0.0

Bảng công việc cá nhân để bạn và Agent làm việc trên nhiều dự án. Bạn thêm yêu cầu, Agent cập nhật tiến độ qua HTTP API, rồi bạn kiểm tra và kéo thẻ từ **Chờ duyệt** sang **Hoàn tất**. Dữ liệu nằm trong SQLite trên máy chạy ứng dụng.

## Chạy trên máy

Dùng Node.js 24.14 trở lên và pnpm 10.33.2. Chạy các lệnh sau từ thư mục gốc của bản clone.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Mở [bảng công việc](http://127.0.0.1:5173). Lệnh này chạy cả web lẫn API. Để dùng bản build với một tiến trình duy nhất, chạy hai lệnh sau.

```sh
pnpm build
pnpm start
```

Mở [VibeBoard bản build](http://127.0.0.1:4317). Dừng chế độ dev trước khi chạy bản build trên cùng cổng.

## Hạn mức Agent

Chọn **Hạn mức Agent** ở cuối thanh bên để xem số dư và lịch đặt lại. Bảng đọc lại mỗi phút khi đang mở. Nút **Làm mới** kiểm tra theo yêu cầu.

| Công cụ | Nguồn số liệu trên máy chạy VibeBoard |
| --- | --- |
| Codex | Hạn mức của tài khoản CLI hiện tại qua `account/rateLimits/read`. [Tài liệu Codex](https://developers.openai.com/codex/app-server/) |
| Antigravity | Các nhóm mô hình và hạn mức do `agy usage --json` cung cấp. Dùng CLI từ phiên bản 1.5.22 trong PATH, `~/.local/bin` hoặc `data/tools` của bản clone. [Tài liệu Google](https://antigravity.google/docs/cli/commands/usage/) |
| Claude Code | Trên macOS, nếu đã dùng OneNotch, VibeBoard đọc bản ghi `rate-limits.json` của thanh trạng thái. Mốc cập nhật là lúc OneNotch ghi tệp. Bản ghi quá 15 phút được đánh dấu cũ, kỳ đã đặt lại sẽ được ẩn. [Thanh trạng thái Claude Code](https://code.claude.com/docs/en/statusline) |
| Gemini CLI | VibeBoard hiển thị hướng dẫn mở `/stats model` trong phiên Gemini CLI. [Danh sách lệnh Gemini CLI](https://geminicli.com/docs/reference/commands/) |

API cục bộ `GET /api/agent-usage` trả trạng thái từng công cụ cùng số dư và thời điểm đo. Hạn mức được đọc độc lập với dữ liệu dự án trong SQLite.

## Bắt đầu dự án thật

1. Trong thanh bên, chọn **Thêm dự án**, đặt tên và mã để tạo task có mã riêng như `WEB-1`. Bạn có thể điền đường dẫn repo để Agent biết cần làm việc ở đâu.
2. Chọn **Thêm công việc**, viết mô tả và chọn người phụ trách. Mở thẻ để đọc mô tả và kết quả. Chọn **Chỉnh sửa** để cập nhật nội dung. Kéo giữa các cột để lưu trạng thái mới. Trên bàn phím, bạn cũng có thể mở tiêu đề thẻ và đổi trường **Trạng thái**.
3. Mở **Hướng dẫn Agent** và sao chép yêu cầu vào công cụ Agent đang dùng. Bảng đọc lại dữ liệu sau mỗi bốn giây khi tab hiển thị và khi quay lại tab.
4. Chọn **Chờ tôi duyệt** để xem công việc chờ kiểm tra của mọi dự án. Chọn **Duyệt hoàn tất** trong chi tiết hoặc kéo thẻ trên bảng Kanban.

Lần khởi tạo đầu có một dự án mẫu gồm bảy task. Các dự án bạn tự tạo luôn bắt đầu trống. Bạn có thể xóa mẫu trong **Cài đặt dự án**. Để tạo DB mới hoàn toàn trống, đặt `VIBEBOARD_DEMO=0` trước lần chạy đầu tiên.

## Cây thư mục

```text
apps/
  web/                React, Vite, Tailwind CSS và Animate UI
    .agents/skills/   Skill Animate UI chính thức cho Agent
    src/              Màn hình bảng và biểu mẫu
      components/ui/  Component shadcn/ui Base Nova và primitive Animate UI
      ui/             Trường nhập liệu dùng trong các biểu mẫu
      app.css         Bộ màu Neutral và bố cục bảng công việc
      assets/iconly/  Các icon Iconly Pro dùng trong VibeBoard
  api/                Fastify và kho dữ liệu SQLite
    migrations/       Thay đổi cấu trúc DB theo phiên bản
    src/              HTTP routes, lưu trữ và dữ liệu mẫu
    test/             Kiểm thử tích hợp API và lưu trữ
packages/
  contracts/          Schema Zod và kiểu TypeScript dùng chung
data/                 Tự tạo khi chạy, được Git bỏ qua
docs/
  agent-guide.md      Tài liệu HTTP API và ví dụ gọi bằng curl
```

## Lệnh phát triển

| Lệnh | Tác dụng |
| --- | --- |
| `pnpm dev:web` / `pnpm dev:api` | Chạy riêng một ứng dụng |
| `pnpm typecheck` | Kiểm tra kiểu trên toàn workspace |
| `pnpm test` | Chạy kiểm thử với DB tạm |
| `pnpm test:web` | Kiểm tra biểu mẫu và sắp xếp bằng Google Chrome trên máy, dùng SQLite trong bộ nhớ |
| `pnpm build` | Kiểm tra kiểu và tạo bản build web |

DB mặc định ở `data/vibeboard.sqlite`. Đổi vị trí bằng `VIBEBOARD_DB` (nên dùng đường dẫn tuyệt đối). Đổi cổng API bằng `VIBEBOARD_PORT` trước khi chạy. Cả web và API mặc định lắng nghe trên `127.0.0.1` cho một người và Agent chạy cùng máy.

Xem [hướng dẫn cho Agent](docs/agent-guide.md) và [mẫu Sidebar Base UI](https://animate-ui.com/docs/primitives/base-ui/sidebar).
