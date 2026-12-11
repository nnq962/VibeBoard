# VibeBoard

Hướng dẫn đọc và cập nhật công việc nằm trong [docs/agent-guide.md](docs/agent-guide.md). Ưu tiên dùng MCP server `vibeboard` (khai báo trong `.mcp.json`) thay cho `curl`. Khi được giao làm một task, kiểm tra đúng dự án và thư mục repo, nhận task bằng phiên bản hiện tại, rồi bàn giao ở trạng thái review.

Khi sửa giao diện, dùng [hướng dẫn web](apps/web/AGENTS.md), [skill Animate UI](apps/web/.agents/skills/animate-ui/SKILL.md) và [bộ biểu tượng Iconly cục bộ](apps/web/src/assets/iconly).

Cả ứng dụng dùng một số phiên bản chung, khai báo trong năm file `package.json` (gốc, `apps/web`, `apps/api`, `packages/mcp`, `packages/contracts`) và hiện ở thanh bên, `/api/health` và MCP server. Mỗi commit đổi mã ứng dụng (`src`, `migrations`, `public` của các package) phải tăng phiên bản bằng `pnpm bump patch` (sửa lỗi, chỉnh giao diện), `pnpm bump minor` (tính năng mới) hoặc `pnpm bump major` (đổi API, MCP hay dữ liệu không tương thích), rồi ghi một hoặc vài dòng vào mục mới trong [CHANGELOG.md](CHANGELOG.md). Nhiều thay đổi gộp trong một commit chỉ tăng một lần, theo mức cao nhất. Thay đổi chỉ ở test hoặc tài liệu không cần tăng. `pnpm lint` báo lỗi khi các file lệch số, khi CHANGELOG thiếu mục của phiên bản hiện tại, hoặc khi mã đã đổi so với commit trước mà phiên bản chưa đổi.

Khi bảng được cài chạy ngầm (`pnpm board install`), mỗi commit trên `main` tự được build và chạy thay bản cũ, nên chỉ commit lên `main` khi mọi kiểm tra đã qua và không cần tự khởi động lại bảng. Xem kết quả bằng `pnpm board status` hoặc trang Hệ thống. Thử API đang sửa thì dùng `VIBEBOARD_PORT` và `VIBEBOARD_DB` khác, không dùng dữ liệu thật.

Chạy `pnpm lint`, `pnpm test` và `pnpm build` từ thư mục gốc để kiểm tra thay đổi; `pnpm format` sửa định dạng. Thay đổi cấu trúc DB bằng file migration mới `apps/api/migrations/00N-ten.sql`, không sửa file đã có.
