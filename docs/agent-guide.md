# Làm việc với VibeBoard

API mặc định ở `http://127.0.0.1:4317/api`. Khi chạy web bằng Vite, cùng các đường dẫn này cũng dùng được tại `http://127.0.0.1:5173/api`. Nếu bạn mở hướng dẫn qua HTTP, hãy dùng phần URL trước `/guide` làm địa chỉ API. Các lệnh dưới đây chạy trên máy đang chạy VibeBoard.

## Dùng qua MCP

Nếu công cụ Agent hỗ trợ MCP, dùng server `vibeboard` thay cho các lệnh `curl` bên dưới. Server tự gửi tên Agent, tự kèm phiên bản khi ghi và báo xung đột kèm bản mới nhất. Bảng VibeBoard cần đang chạy (`pnpm dev` hoặc `pnpm start`).

| Tool | Tác dụng |
| --- | --- |
| `list_projects` | Liệt kê dự án; truyền `path` là thư mục đang làm để tìm dự án khớp `repoPath` |
| `next_task` | Gợi ý task todo nên làm tiếp, kèm lịch sử |
| `get_task` | Đọc task kèm lịch sử và góp ý |
| `list_tasks` | Danh sách rút gọn theo dự án, trạng thái, người phụ trách, `updatedSince` |
| `claim_task` | Nhận việc: giao cho agent và chuyển sang in_progress |
| `update_task` | Sửa trường của task, kèm `comment` nếu cần |
| `hand_off` | Ghi `result` và chuyển sang review |
| `add_comment` | Hỏi hoặc ghi chú mà không đổi task |
| `create_task`, `create_project` | Tạo task hoặc dự án mới |

Khi công cụ Agent mở phiên, MCP server báo về bảng mỗi 30 giây kèm tên Agent, tên công cụ và thư mục đang làm. Header của bảng hiện Agent nào đang kết nối và đang làm task nào; phiên biến mất khi công cụ đóng hoặc sau 75 giây không báo.

Prompt `work_next` gói cả quy trình: tìm dự án, nhận việc, làm và bàn giao. MCP không có tool xóa; việc xóa chỉ làm trên bảng.

Thay `/đường/dẫn/VibeBoard` bằng thư mục của bản clone. Hộp thoại **Hướng dẫn Agent** trên bảng hiện sẵn lệnh cho Claude Code với đường dẫn đúng.

```sh
claude mcp add --scope user vibeboard -e VIBEBOARD_ACTOR=claude -- node /đường/dẫn/VibeBoard/packages/mcp/src/index.ts
```

Với Codex, thêm vào `~/.codex/config.toml`:

```toml
[mcp_servers.vibeboard]
command = "node"
args = ["/đường/dẫn/VibeBoard/packages/mcp/src/index.ts"]
env = { VIBEBOARD_ACTOR = "codex" }
```

Với Cursor, thêm vào `~/.cursor/mcp.json`:

```json
{ "mcpServers": { "vibeboard": { "command": "node", "args": ["/đường/dẫn/VibeBoard/packages/mcp/src/index.ts"], "env": { "VIBEBOARD_ACTOR": "cursor" } } } }
```

`VIBEBOARD_URL` đổi địa chỉ bảng (mặc định `http://127.0.0.1:4317`). Trong chính repo VibeBoard, `.mcp.json` đã khai báo sẵn server này cho Claude Code.

## Xưng danh

Gửi header `X-Actor` với tên công cụ của bạn, ví dụ `claude` hoặc `codex`, trong mọi yêu cầu ghi. VibeBoard lưu tên này vào lịch sử task và trường `updatedBy`. Nếu thiếu header, thay đổi được ghi là `agent`. Giá trị `me` dành cho chủ dự án trên bảng.

## Chọn dự án và nhận việc

```sh
base=http://127.0.0.1:4317/api
actor='X-Actor: claude'
curl -fsS "$base/projects"
```

Chọn dự án theo tên và mã. Trường `repoPath` là thư mục làm việc nếu chủ dự án đã điền. Lệnh dưới đây dùng dự án mẫu `VB`. Với công việc thật, thay mã dự án và mã task bằng giá trị từ API.

```sh
curl -fsS "$base/projects/VB/tasks?status=todo"
curl -fsS "$base/tasks/VB-1"
curl -fsS "$base/tasks/VB-1/events"
```

Đọc `events` trước khi làm. Nếu task từng bị trả lại, góp ý của chủ dự án nằm ở các mục có `body`.

Nếu được giao tạo đầu việc, API trả về task đã lưu với mã và phiên bản của nó.

```sh
curl -fsS -X POST "$base/projects/VB/tasks" \
  -H 'Content-Type: application/json' -H "$actor" \
  -d '{"title":"Rà soát màn hình đăng nhập","description":"Kiểm tra lỗi khi bỏ trống email.","assignee":"agent","priority":"normal"}'
```

Để nhận task, đọc phiên bản hiện tại và gửi `expectedVersion`. Ví dụ sau áp dụng khi `VB-1` đang ở phiên bản 1.

```sh
curl -fsS -X PATCH "$base/tasks/VB-1" \
  -H 'Content-Type: application/json' -H "$actor" \
  -d '{"assignee":"agent","status":"in_progress","expectedVersion":1}'
```

## Bàn giao

Gửi các trường cần thay đổi. `result` là ghi chú tùy chọn để chủ dự án tự kiểm tra. `comment` là lời nhắn tùy chọn, được lưu vào lịch sử cùng thay đổi. PATCH thành công sẽ trả về phiên bản mới. Ví dụ dưới đây tiếp nối thao tác nhận việc ở trên.

```sh
curl -fsS -X PATCH "$base/tasks/VB-1" \
  -H 'Content-Type: application/json' -H "$actor" \
  -d '{"status":"review","result":"Đã kiểm tra trường email trống. Có thể kiểm tra lại tại màn hình đăng nhập.","comment":"Cần bạn xác nhận nội dung thông báo lỗi.","expectedVersion":2}'
```

Để hỏi hoặc ghi chú mà không đổi task, gửi bình luận. Bình luận không tăng phiên bản của task.

```sh
curl -fsS -X POST "$base/tasks/VB-1/comments" \
  -H 'Content-Type: application/json' -H "$actor" \
  -d '{"body":"Nên giữ thông báo lỗi bằng tiếng Việt hay song ngữ?"}'
```

Agent bàn giao ở `review`. Chủ dự án đọc mô tả, kiểm tra và kéo sang `done`, hoặc trả lại `in_progress` kèm bình luận nêu điều cần sửa. Chỉ yêu cầu có `X-Actor: me` mới được chuyển task sang `done`; Agent nhận lỗi 403 nếu thử.

## Tham chiếu

| Phương thức | Đường dẫn sau /api | Tác dụng |
| --- | --- | --- |
| GET | /health | Kiểm tra dịch vụ và phiên bản |
| GET | /projects | Danh sách dự án, mã và repoPath |
| POST | /projects | Tạo dự án với id và name |
| GET, PATCH, DELETE | /projects/:id | Đọc, sửa hoặc xóa dự án cùng toàn bộ task |
| GET, POST | /projects/:id/tasks | Liệt kê hoặc tạo task trong dự án |
| GET | /tasks | Liệt kê task trên nhiều dự án |
| GET, PATCH, DELETE | /tasks/:id | Đọc, cập nhật hoặc xóa một task |
| GET | /tasks/:id/events | Lịch sử task: tạo, thay đổi và bình luận, cũ nhất trước |
| POST | /tasks/:id/comments | Thêm bình luận với `body` |
| GET | /workspace | Ảnh chụp hiện tại: dự án, task, Agent đang kết nối, 20 hoạt động mới nhất, lần bàn giao của mỗi task đang chờ duyệt và lý do của mỗi task vừa bị trả lại |
| GET | /guide | Đọc hướng dẫn này |
| GET | /agent-setup | Địa chỉ API và lệnh chạy MCP server trên máy này |
| GET | /agents | Các phiên Agent đang kết nối qua MCP |
| POST | /agents/heartbeat | Báo phiên đang mở: `sessionId` (UUID), `client`, `cwd`; MCP server tự gọi |
| DELETE | /agents/:sessionId | Báo phiên đã đóng |
| GET | /events | Hoạt động mới nhất trên mọi task, kèm `taskTitle` và `projectId`; `limit` 1–100, mặc định 20 |

- Mã dự án dài 1–8 ký tự, bắt đầu bằng chữ cái, phần còn lại là chữ cái hoặc chữ số. VibeBoard chuẩn hóa thành chữ hoa. Có thể thêm `description`, `repoPath` và `color` (`neutral` mặc định, `violet`, `blue`, `teal`, `orange`, `rose`).
- Task cần `title`. Các trường tùy chọn gồm `description`, `result`, `status` (`todo`, `in_progress`, `review`, `done`), `assignee` (`unassigned`, `me`, `agent`) và `priority` (`low`, `normal`, `high`).
- PATCH /tasks/:id nhận thêm `comment` (tối đa 8.000 ký tự). Bình luận gửi riêng cần `body` không rỗng.
- Mỗi mục lịch sử có `actor`, `kind` (`created`, `updated`, `comment`), `body` và `changes`. Mỗi phần tử của `changes` có `field`, và có thêm `from`, `to` trừ khi trường là `description` hoặc `result`.
- Giá trị `me` chỉ người dùng VibeBoard, `agent` chỉ Agent và `unassigned` là chưa giao cho ai.
- GET /tasks nhận bộ lọc `projectId`, `status`, `assignee` và `updatedSince` (ISO 8601, chỉ lấy task đổi sau thời điểm đó). GET /projects/:id/tasks nhận `status` và `assignee`.
- POST trả 201, GET và PATCH trả 200, DELETE trả 204. Lỗi có dạng `{"error":"..."}`. Mã 400 báo dữ liệu không hợp lệ, 403 báo Agent thử duyệt `done`, 404 báo thiếu bản ghi, 409 báo trùng mã dự án hoặc xung đột phiên bản.
- Khi PATCH trả 409, đọc lại task và đối chiếu với thay đổi của người khác trước khi gửi lại. Nếu mất phản hồi của POST, kiểm tra danh sách trong dự án trước khi thử tạo lại.
