# Làm việc với VibeBoard

API mặc định ở `http://127.0.0.1:4317/api`. Khi chạy web bằng Vite, cùng các đường dẫn này cũng dùng được tại `http://127.0.0.1:5173/api`. Nếu bạn mở hướng dẫn qua HTTP, hãy dùng phần URL trước `/guide` làm địa chỉ API. Các lệnh dưới đây chạy trên máy đang chạy VibeBoard.

## Dùng qua MCP

Nếu công cụ Agent hỗ trợ MCP, dùng server `vibeboard` thay cho các lệnh `curl` bên dưới. Server tự gửi tên Agent, tự kèm phiên bản khi ghi và báo xung đột kèm bản mới nhất. Bảng VibeBoard cần đang chạy (`pnpm dev` hoặc `pnpm start`).

| Tool | Tác dụng |
| --- | --- |
| `list_projects` | Liệt kê dự án kèm mốc đang làm, các mốc đang mở và nhãn; truyền `path` là thư mục đang làm để tìm dự án khớp `repoPath` |
| `list_milestones`, `list_labels` | Các mốc (thứ tự, ngày, đã đóng, đang làm) và các nhãn của một dự án; chỉ đọc |
| `next_task` | Gợi ý việc nên làm tiếp, kèm lịch sử: việc bị trả lại, rồi việc đang làm hoặc chờ duyệt có góp ý mới, rồi task todo: việc thuộc mốc đang làm trước, rồi ưu tiên cao, rồi hạn chót sớm |
| `get_task` | Đọc task kèm lịch sử, góp ý và các ảnh trong đó |
| `list_tasks` | Danh sách rút gọn theo dự án, trạng thái, người phụ trách, `updatedSince`, `milestone`, `label`, `dueBefore`, `q` |
| `claim_task` | Nhận việc: giao cho agent và chuyển sang in_progress; bị từ chối khi phiên Agent khác đang làm task đó |
| `update_task` | Sửa trường của task, kể cả `milestone`, `labels`, `dueDate`, `verify`, kèm `comment` nếu cần |
| `update_steps` | Chia task thành các bước và đánh dấu bước đã xong; thẻ hiện tiến độ, ví dụ 3/5. Gửi cả danh sách mỗi lần |
| `hand_off` | Ghi `result` và `verify`, rồi chuyển sang review; `images` đính kèm ảnh kết quả từ đường dẫn trên máy; bị từ chối khi chủ dự án có góp ý mà phiên này chưa đọc (gọi `get_task` rồi bàn giao lại) |
| `add_comment` | Ghi chú mà không đổi task, đính ảnh được qua `images`; kèm `question: true` khi cần chủ dự án trả lời mới làm tiếp được, và `options` là các phương án để bấm chọn |
| `wait_for_answer` | Đứng chờ chủ dự án trả lời các câu hỏi đang mở của task, rồi trả về câu trả lời để làm tiếp; hết giờ thì gọi lại |
| `save_document` | Chỉ khi chủ dự án yêu cầu: lưu báo cáo, kế hoạch, bài viết vào mục Tài liệu của dự án; trùng tên thì thay bản cũ. Khi bàn giao, gửi luôn qua `document` của `hand_off` và chỉ ghi `result` một hai câu |
| `list_documents`, `read_document` | Liệt kê và đọc tài liệu của dự án, kèm góp ý của chủ dự án; sửa xong thì `save_document` với `resolves` là mã các góp ý đó |
| `project_context` | Đọc bối cảnh dự án do chủ dự án viết; `claim_task` đã kèm sẵn |
| `suggest_context` | Đề xuất điều mọi phiên sau nên biết; chủ dự án duyệt mới được lưu |
| `create_task`, `create_project` | Tạo task hoặc dự án mới |

Khi công cụ Agent mở phiên, MCP server báo về bảng mỗi 30 giây kèm tên Agent, tên công cụ và thư mục đang làm. Header của bảng hiện Agent nào đang kết nối và đang làm task nào; phiên biến mất khi công cụ đóng hoặc sau 75 giây không báo.

Task đang làm thuộc về phiên đã nhận nó. Khi phiên đó còn kết nối, Agent hoặc phiên khác không nhận, không đổi `status` hay `assignee` của task được (lỗi 423), nhưng vẫn đọc và bình luận được. Task được mở khóa khi bàn giao, khi phiên kia đóng hoặc mất kết nối, hoặc khi chủ dự án chuyển nó khỏi Đang làm. Chủ dự án không bị khóa.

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
tool_timeout_sec = 120
```

`tool_timeout_sec` cho Codex đủ thời gian đứng chờ mỗi lần gọi `wait_for_answer`.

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

Gửi các trường cần thay đổi. `result` ghi Agent đã làm gì: thay đổi chính, lệnh đã chạy, commit hoặc PR. `verify` ghi các bước chủ dự án làm để tự thấy kết quả: mở ở đâu, bấm gì, thấy gì; hộp **Chờ tôi duyệt** hiện nó ngay dưới kết quả. Bảng hiển thị `description`, `result` và `verify` dạng Markdown (GFM): tiêu đề, danh sách, bảng, khối code, liên kết; một lần xuống dòng vẫn là xuống dòng. Hãy viết `result` và `verify` bằng Markdown để chủ dự án đọc nhanh và sao chép sang nơi khác vẫn giữ định dạng. `comment` là lời nhắn tùy chọn, được lưu vào lịch sử cùng thay đổi. PATCH thành công sẽ trả về phiên bản mới. Ví dụ dưới đây tiếp nối thao tác nhận việc ở trên.

```sh
curl -fsS -X PATCH "$base/tasks/VB-1" \
  -H 'Content-Type: application/json' -H "$actor" \
  -d '{"status":"review","result":"Đã thêm kiểm tra trường email trống.","verify":"Mở màn hình đăng nhập › bỏ trống email › bấm Đăng nhập › thấy thông báo lỗi.","comment":"Cần bạn xác nhận nội dung thông báo lỗi.","expectedVersion":2}'
```

Để hỏi hoặc ghi chú mà không đổi task, gửi bình luận. Bình luận không tăng phiên bản của task. Thêm `"question": true` khi cần chủ dự án trả lời mới làm tiếp được: câu hỏi hiện trên header, trong mục **Chờ tôi duyệt** và trên thẻ Kanban cho tới khi chủ dự án viết vào task hoặc task được bàn giao. Kèm `options` (2–6 phương án, mỗi phương án tối đa 120 ký tự) để chủ dự án trả lời bằng một cú bấm.

```sh
curl -fsS -X POST "$base/tasks/VB-1/comments" \
  -H 'Content-Type: application/json' -H "$actor" \
  -d '{"body":"Nên giữ thông báo lỗi bằng tiếng Việt hay song ngữ?","question":true,"options":["Tiếng Việt","Song ngữ"]}'
```

Agent bàn giao ở `review`. Chủ dự án đọc mô tả, kiểm tra và kéo sang `done`, hoặc trả lại `in_progress` kèm bình luận nêu điều cần sửa. Agent tự chuyển task sang `done` được, nhưng chỉ làm vậy khi chủ dự án bảo; mặc định vẫn bàn giao ở `review`. Agent không tạo được task ở sẵn `done` (lỗi 403).

## Tham chiếu

| Phương thức | Đường dẫn sau /api | Tác dụng |
| --- | --- | --- |
| GET | /health | Kiểm tra dịch vụ và phiên bản |
| GET | /projects | Danh sách dự án, mã và repoPath |
| POST | /projects | Tạo dự án với id và name |
| GET, PATCH, DELETE | /projects/:id | Đọc, sửa hoặc xóa dự án cùng toàn bộ task |
| GET, POST | /projects/:id/milestones | Liệt kê mốc theo thứ tự, hoặc tạo mốc với `name`, `dueDate`, `closed` |
| PATCH, DELETE | /milestones/:id | Đổi tên, thứ tự (`position`), ngày, đóng/mở, hoặc xóa mốc; task của mốc đã xóa về không có mốc |
| GET, POST | /projects/:id/labels | Liệt kê nhãn, hoặc tạo nhãn với `name` và `color` |
| PATCH, DELETE | /labels/:id | Đổi tên, màu, hoặc xóa nhãn khỏi mọi task |
| GET, POST | /projects/:id/tasks | Liệt kê hoặc tạo task trong dự án |
| GET, PUT | /projects/:id/documents | Liệt kê tài liệu, hoặc lưu một tài liệu với `title`, `body` (Markdown, tối đa 200.000 ký tự) và `taskId` nếu thuộc một task; trùng `title` thì thay nội dung, giữ bản trước |
| GET, DELETE | /documents/:id | Đọc tài liệu kèm các bản cũ (`versions`) và góp ý (`notes`), hoặc xóa (chỉ chủ bảng) |
| GET, POST | /documents/:id/versions/:version, /documents/:id/restore | Đọc một bản cũ, hoặc khôi phục bản `version` (chỉ chủ bảng) |
| POST | /documents/:id/notes | Góp ý với `body`, `quote` là đoạn được góp ý; chỉ chủ bảng |
| PATCH | /document-notes/:id | Đánh dấu góp ý đã xử lý với `resolved` |
| POST | /projects/:id/context-notes | Đề xuất thêm vào bối cảnh dự án với `body` (tối đa 4.000 ký tự, 20 đề xuất chờ mỗi dự án) |
| POST, DELETE | /context-notes/:id/take, /context-notes/:id | Lưu đề xuất vào bối cảnh, hoặc bỏ; chỉ chủ bảng |
| GET | /projects/:id/export | Tệp JSON của dự án: mốc, nhãn, task, lịch sử, tài liệu và ảnh (`format: "vibeboard-project"`, `version: 1`) |
| POST | /projects/:id/import | Nhập tệp xuất vào dự án chưa có task; chỉ chủ bảng (`X-Actor: me`), Agent nhận 403, dự án đã có task trả 409 |
| GET | /tasks | Liệt kê task trên nhiều dự án |
| GET, PATCH, DELETE | /tasks/:id | Đọc, cập nhật hoặc xóa một task |
| PUT | /tasks/:id/steps | Thay danh sách bước của task: `steps` gồm tối đa 20 mục `{title, done}`; không tăng phiên bản, không ghi lịch sử |
| GET | /tasks/:id/events | Lịch sử task: tạo, thay đổi và bình luận, cũ nhất trước |
| POST | /tasks/:id/wait | Báo Agent đang đứng chờ; trả về `open` là số câu hỏi chưa được trả lời. Gọi mỗi giây cho tới khi `open` bằng 0 |
| POST | /tasks/:id/comments | Thêm bình luận với `body`, và `question: true` nếu cần chủ dự án trả lời, kèm `options` nếu có sẵn phương án. Chủ dự án trả lời với `answerTo` là id của câu hỏi; bình luận không có `answerTo` trả lời mọi câu hỏi đang mở của task |
| POST | /attachments?name=… | Tải ảnh lên (nội dung là chính ảnh PNG, JPEG, WebP hoặc GIF, tối đa 10 MB); trả về `id` để chèn `![tên](/api/attachments/<id>)` vào mô tả, kết quả hoặc bình luận |
| GET | /attachments/:id | Đọc một ảnh |
| GET | /workspace | Ảnh chụp hiện tại: dự án, task, Agent đang kết nối, 20 hoạt động mới nhất, lần bàn giao của mỗi task đang chờ duyệt, câu hỏi chưa được trả lời (`questions`) và lý do của mỗi task vừa bị trả lại |
| GET | /storage | Dung lượng đang dùng (byte): dữ liệu, ảnh, bản sao lưu, từng dự án, và số ngày giữ công việc đã xong (`retentionDays`) |
| PATCH | /storage | Đặt `retentionDays` (30, 90, 180, 365, hoặc `null` để giữ mãi); chỉ chủ bảng |
| GET, DELETE | /storage/finished?days=…&projectId=… | Đếm, hoặc xóa hẳn công việc đã xong không đổi gì trong số ngày đó; chỉ chủ bảng được xóa |
| GET | /system | Trạng thái của bảng: phiên bản, thời điểm khởi động, RAM, CPU và cập nhật |
| GET | /system/logs?source=board | Nhật ký của bảng (`board`) hoặc của việc cập nhật (`update`) |
| PATCH, POST | /system, /system/restart, /system/update | Bật tắt tự cập nhật, khởi động lại, cập nhật; chỉ chủ bảng, khi bảng chạy ngầm |
| GET | /guide | Đọc hướng dẫn này |
| GET | /agent-setup | Địa chỉ API và lệnh chạy MCP server trên máy này |
| GET | /agents | Các phiên Agent đang kết nối qua MCP |
| POST | /agents/heartbeat | Báo phiên đang mở: `sessionId` (UUID), `client`, `cwd`; MCP server tự gọi |
| DELETE | /agents/:sessionId | Báo phiên đã đóng |
| GET | /follow-ups | Việc Agent nên quay lại: task bị trả lại (`returned`) và task có góp ý mới của chủ dự án (`feedback`); bỏ qua task phiên khác đang làm |
| GET | /events | Hoạt động mới nhất trên mọi task, kèm `taskTitle` và `projectId`; `limit` 1–100, mặc định 20 |

- Mã dự án dài 1–8 ký tự, bắt đầu bằng chữ cái, phần còn lại là chữ cái hoặc chữ số. VibeBoard chuẩn hóa thành chữ hoa. Có thể thêm `description`, `repoPath` và `color` (`neutral` mặc định, `violet`, `blue`, `teal`, `orange`, `rose`).
- Task cần `title`. Các trường tùy chọn gồm `description`, `result`, `verify` (tối đa 8.000 ký tự), `status` (`todo`, `in_progress`, `review`, `done`), `assignee` (`unassigned`, `me`, `agent`), `priority` (`low`, `normal`, `high`), `milestone` (tên mốc hoặc `null`), `labels` (mảng tên nhãn, tối đa 20) và `dueDate` (`YYYY-MM-DD` hoặc `null`).
- Mốc và nhãn thuộc từng dự án, gửi và nhận bằng tên, không phân biệt hoa thường. Tên chưa có trong dự án của task bị từ chối với mã 400 kèm danh sách tên hợp lệ; API không tự tạo mốc hay nhãn. Tên mốc tối đa 40 ký tự, tên nhãn tối đa 24 ký tự, không trùng trong một dự án. `context` của dự án là bối cảnh dạng Markdown, tối đa 6.000 ký tự, chỉ chủ bảng sửa được qua PATCH. PATCH /projects/:id nhận `activeMilestone` (tên mốc hoặc `null`) để đặt mốc đang làm.
- PATCH /tasks/:id nhận thêm `comment` (tối đa 8.000 ký tự) và `placeBefore`: mã task mà task này sẽ đứng ngay trước trong cột Kanban (cột mới nếu đổi `status`), hoặc `null` để xếp cuối cột. Chỉ đổi chỗ trong cột thì task không tăng phiên bản và không ghi lịch sử. Đổi `status` mà không kèm `placeBefore` thì task lên đầu cột mới. Mỗi task có `rank`: số nhỏ đứng trước. Bình luận gửi riêng cần `body` không rỗng.
- Mỗi mục lịch sử có `actor`, `kind` (`created`, `updated`, `comment`), `body` và `changes`. Mỗi phần tử của `changes` có `field`, và có thêm `from`, `to` trừ khi trường là `description`, `result` hoặc `verify`. Với `milestone` và `labels`, `from`/`to` là tên (nhiều nhãn nối bằng `, `); chuỗi rỗng nghĩa là không có.
- Giá trị `me` chỉ người dùng VibeBoard, `agent` chỉ Agent và `unassigned` là chưa giao cho ai.
- GET /tasks nhận bộ lọc `projectId`, `status`, `assignee`, `updatedSince` (ISO 8601, chỉ lấy task đổi sau thời điểm đó), `milestone` (tên, hoặc `none` cho task chưa có mốc), `label` (lặp lại được, lấy task có ít nhất một nhãn), `dueBefore` (`YYYY-MM-DD`, lấy task có hạn từ ngày đó trở về trước) và `q` (từ khóa tìm trong mã, tiêu đề, mô tả, tên mốc và nhãn, không phân biệt dấu). GET /projects/:id/tasks nhận các bộ lọc đó trừ `projectId`.
- POST trả 201, GET và PATCH trả 200, DELETE trả 204. Lỗi có dạng `{"error":"..."}`. Mã 400 báo dữ liệu không hợp lệ, 403 báo thao tác chỉ dành cho chủ bảng, 404 báo thiếu bản ghi, 409 báo trùng mã dự án hoặc xung đột phiên bản, 423 báo task đang do một phiên Agent khác làm.
- Khi PATCH trả 409, đọc lại task và đối chiếu với thay đổi của người khác trước khi gửi lại. Nếu mất phản hồi của POST, kiểm tra danh sách trong dự án trước khi thử tạo lại.
