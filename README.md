# VibeBoard

Bảng công việc cá nhân để bạn và Agent làm việc trên nhiều dự án. Bạn thêm yêu cầu, Agent cập nhật tiến độ qua HTTP API, rồi bạn kiểm tra và kéo thẻ từ **Chờ duyệt** sang **Hoàn tất**. Dữ liệu nằm trong SQLite trên máy chạy ứng dụng.

## Cài đặt và chạy

### 1. Chuẩn bị

Cần Node.js 24.14 trở lên và pnpm 10.33.2. Corepack đi kèm Node sẽ tự lấy đúng phiên bản pnpm mà dự án khai báo.

```sh
node -v
corepack enable
```

### 2. Lấy mã nguồn và cài thư viện

```sh
git clone git@github.com:nnq962/VibeBoard.git
cd VibeBoard
pnpm install --frozen-lockfile
```

### 3. Chạy bảng công việc

**Trên macOS**, cài một lần để bảng chạy ngầm, tự chạy mỗi khi đăng nhập và tự cập nhật:

```sh
pnpm board install
```

Mỗi commit mới trên `main` được build thành một bản riêng trong `data/app`, chạy thử trên bản sao dữ liệu rồi mới thay bản đang chạy; bản lỗi thì bảng giữ bản cũ. Code đang sửa dở trong thư mục repo không ảnh hưởng tới bảng. Trang **Hệ thống** (cuối thanh bên) cho xem RAM, CPU, nhật ký, khởi động lại và cập nhật. Trong Terminal có `pnpm board status`, `logs`, `update`, `restart` và `uninstall`.

**Chạy tay**, trên mọi hệ điều hành: build một lần rồi chạy một tiến trình duy nhất phục vụ cả web lẫn API:

```sh
pnpm build
pnpm start
```

Mở [VibeBoard](http://127.0.0.1:4317). Dừng bằng `Ctrl+C`; dữ liệu vẫn giữ nguyên. Sau mỗi lần cập nhật mã nguồn (`git pull`), chạy lại `pnpm install --frozen-lockfile` và `pnpm build`.

Khi sửa mã nguồn, dùng chế độ phát triển: web tự tải lại khi file thay đổi.

```sh
pnpm dev
```

Mở [bảng công việc](http://127.0.0.1:5173). Chế độ này cũng chạy API ở cổng 4317. Nếu bảng đã chạy ở cổng đó, web dùng API của bảng ấy. Để thử thay đổi của API, chạy riêng với cổng và dữ liệu khác: `VIBEBOARD_PORT=4400 VIBEBOARD_DB=/tmp/thu.sqlite pnpm dev`.

### 4. Kết nối Agent qua MCP

Bảng phải đang chạy. Mở **Hướng dẫn Agent** ở cuối thanh bên, chọn **Sao chép lệnh** và chạy lệnh đó một lần trong Terminal. Lệnh có dạng sau, với đường dẫn thật của bản clone:

```sh
claude mcp add --scope user vibeboard -e VIBEBOARD_ACTOR=claude -- node /đường/dẫn/VibeBoard/packages/mcp/src/index.ts
```

Mở một phiên Claude Code mới trong repo cần làm, rồi gõ `/mcp__vibeboard__work_next` hoặc nói "lấy việc tiếp theo trên VibeBoard". Header của bảng hiện Agent đang kết nối. Cấu hình cho Codex và Cursor nằm trong **Tài liệu API** (thanh bên, hoặc `#docs`). Trong chính repo VibeBoard, `.mcp.json` đã khai báo sẵn server này.

### 5. Sao lưu

Toàn bộ dự án và task nằm trong thư mục `data/` (Git bỏ qua). Để sao lưu, dừng bảng rồi chép cả thư mục `data/` sang nơi khác.

## Bắt đầu dự án thật

1. Trong thanh bên, chọn **Thêm dự án**, đặt tên và mã để tạo task có mã riêng như `WEB-1`. Bạn có thể điền đường dẫn repo để Agent biết cần làm việc ở đâu.
2. Chọn **Thêm công việc**, viết mô tả và chọn người phụ trách. Mở thẻ để đọc mô tả và kết quả. Chọn **Chỉnh sửa** để cập nhật nội dung. Kéo giữa các cột để lưu trạng thái mới. Trên bàn phím, bạn cũng có thể mở tiêu đề thẻ và đổi trường **Trạng thái**.
3. Mở **Hướng dẫn Agent**, sao chép lệnh cài MCP để Claude Code, Codex hoặc Cursor dùng bảng bằng tool, rồi sao chép yêu cầu vào Agent. Bảng đọc lại dữ liệu sau mỗi bốn giây khi tab hiển thị và khi quay lại tab. Bấm vào Agent ở đầu trang để xem **Phiên** hoặc **Hoạt động**. Muốn nhận thông báo khi dùng tab khác, bật **Báo ngoài tab** trong **Chờ tôi duyệt**, cho phép trình duyệt gửi thông báo và giữ bảng mở.
4. Chọn **Chờ tôi duyệt** để mở hộp duyệt của mọi dự án: mỗi task hiện kết quả Agent ghi, lời nhắn khi bàn giao, ai gửi và gửi lúc nào. Chọn **Duyệt** ngay trên task, hoặc **Trả lại** và ghi điều cần sửa; Agent đọc góp ý trong lịch sử task. Bạn cũng có thể duyệt trong chi tiết task hoặc kéo thẻ trên bảng Kanban. Chỉ bạn được chuyển task sang Hoàn tất.

Lần khởi tạo đầu có một dự án mẫu gồm bảy task. Các dự án bạn tự tạo luôn bắt đầu trống. Bạn có thể xóa mẫu trong **Cài đặt dự án**. Để tạo DB mới hoàn toàn trống, đặt `VIBEBOARD_DEMO=0` trước lần chạy đầu tiên.

## Cây thư mục

```text
apps/
  web/                React, Vite, Tailwind CSS và Animate UI
    .agents/skills/   Skill Animate UI chính thức cho Agent
    src/
      features/       Màn hình theo nhóm: tasks, projects, shell, agent
      components/app/ Khối dựng riêng của VibeBoard: panel, trường nhập liệu, nhãn trạng thái
      components/ui/  Component shadcn/ui Base Nova và primitive Animate UI
      hooks/, lib/    Dữ liệu, polling, điều hướng; gọi API và xử lý chữ
      app.css         Bộ màu Neutral và bố cục bảng công việc
      assets/iconly/  Các icon Iconly Pro dùng trong VibeBoard
  api/                Fastify và kho dữ liệu SQLite
    migrations/       Thay đổi cấu trúc DB theo phiên bản
    src/              HTTP routes, lưu trữ và dữ liệu mẫu
    test/             Kiểm thử tích hợp API và lưu trữ
packages/
  contracts/          Schema Zod và kiểu TypeScript dùng chung
  mcp/                MCP server cho Agent, gọi HTTP API của bảng
data/                 Tự tạo khi chạy, được Git bỏ qua
docs/
  agent-guide.md      Tài liệu MCP, HTTP API và ví dụ gọi bằng curl
.mcp.json             Khai báo MCP server cho Claude Code trong repo này
```

## Lệnh phát triển

| Lệnh | Tác dụng |
| --- | --- |
| `pnpm dev:web` / `pnpm dev:api` | Chạy riêng một ứng dụng |
| `pnpm typecheck` | Kiểm tra kiểu trên toàn workspace |
| `pnpm lint` / `pnpm format` | Kiểm tra hoặc sửa lint (oxlint) và định dạng (Prettier) |
| `pnpm test` | Chạy kiểm thử API và MCP server với DB tạm |
| `pnpm mcp` | Chạy MCP server qua stdio (thường do công cụ Agent tự chạy) |
| `pnpm test:web` | Kiểm tra biểu mẫu và sắp xếp bằng Google Chrome trên máy, dùng SQLite trong bộ nhớ |
| `pnpm build` | Kiểm tra kiểu và tạo bản build web |

DB mặc định ở `data/vibeboard.sqlite`. Đổi vị trí bằng `VIBEBOARD_DB` (nên dùng đường dẫn tuyệt đối). Đổi cổng API bằng `VIBEBOARD_PORT` trước khi chạy. Cả web và API mặc định lắng nghe trên `127.0.0.1` cho một người và Agent chạy cùng máy.

Xem [hướng dẫn cho Agent](docs/agent-guide.md) và [mẫu Sidebar Base UI](https://animate-ui.com/docs/primitives/base-ui/sidebar).
