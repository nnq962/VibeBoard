# VibeBoard

Hướng dẫn đọc và cập nhật công việc nằm trong [docs/agent-guide.md](docs/agent-guide.md). Khi được giao làm một task, kiểm tra đúng dự án và thư mục repo, nhận task bằng phiên bản hiện tại, rồi bàn giao ở trạng thái review.

Khi sửa giao diện, dùng [skill Astryx của dự án](apps/web/.agents/skills/astryx-project/SKILL.md). Chạy lệnh CLI trong `apps/web`. Theme VibeBoard mở rộng Neutral. Sau khi sửa `src/themes/vibeboard/vibeboardTheme.ts`, chạy `pnpm run theme:build` trong `apps/web`.

Chạy `pnpm test` và `pnpm build` từ thư mục gốc để kiểm tra thay đổi.
