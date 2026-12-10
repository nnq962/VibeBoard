# VibeBoard

Hướng dẫn đọc và cập nhật công việc nằm trong [docs/agent-guide.md](docs/agent-guide.md). Ưu tiên dùng MCP server `vibeboard` (khai báo trong `.mcp.json`) thay cho `curl`. Khi được giao làm một task, kiểm tra đúng dự án và thư mục repo, nhận task bằng phiên bản hiện tại, rồi bàn giao ở trạng thái review.

Khi sửa giao diện, dùng [hướng dẫn web](apps/web/AGENTS.md), [skill Animate UI](apps/web/.agents/skills/animate-ui/SKILL.md) và [bộ biểu tượng Iconly cục bộ](apps/web/src/assets/iconly).

Chạy `pnpm lint`, `pnpm test` và `pnpm build` từ thư mục gốc để kiểm tra thay đổi; `pnpm format` sửa định dạng. Thay đổi cấu trúc DB bằng file migration mới `apps/api/migrations/00N-ten.sql`, không sửa file đã có.
