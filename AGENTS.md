# VibeBoard

Hướng dẫn đọc và cập nhật công việc nằm trong [docs/agent-guide.md](docs/agent-guide.md). Khi được giao làm một task, kiểm tra đúng dự án và thư mục repo, nhận task bằng phiên bản hiện tại, rồi bàn giao ở trạng thái review.

Khi sửa giao diện, dùng [skill BoardUI](apps/web/.agents/skills/boardui/SKILL.md) và [quy tắc web](apps/web/AGENTS.md). Chạy CLI trong `apps/web`. Dùng biểu tượng [Iconly Pro trong repo](apps/web/src/assets/iconly) qua [icons.tsx](apps/web/src/icons.tsx).

Chạy `pnpm test` và `pnpm build` từ thư mục gốc để kiểm tra thay đổi.
