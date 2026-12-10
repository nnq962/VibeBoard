# Giao diện VibeBoard

Dùng preset shadcn/ui Base Nova, bộ màu Neutral và [skill Animate UI](.agents/skills/animate-ui/SKILL.md). Cấu hình registry nằm trong `components.json`.

Thanh điều hướng dùng [Sidebar Base UI](https://animate-ui.com/docs/primitives/base-ui/sidebar). Mã trong `src/components/ui/sidebar.tsx` dùng Provider, Gap, Container và Highlight của `@animate-ui/react/primitives/sidebar`. Biểu tượng Panel Left được cài từ registry của Animate UI. Các biểu tượng công việc dùng Iconly Pro trong `src/assets/iconly`.

Dùng `toast` từ `src/components/ui/toast.tsx` để báo kết quả thao tác, `AlertDialog` để xác nhận xóa và `CopyButton` của Animate UI để sao chép. Trong biểu mẫu, dùng `FieldError` ngay dưới ô cần sửa và `Alert` cho lỗi của cả thao tác.

Khi cần thêm component, chạy hai lệnh sau từ thư mục web với tên component tương ứng.

```sh
pnpm exec shadcn add <component>
pnpm dlx @animate-ui/cli@latest animate <component>
```

Kiểm tra thu gọn sidebar bằng bàn phím, menu trên điện thoại, tiêu đề hộp thoại ở 320 px và luồng Agent bàn giao để người dùng duyệt. Dùng SQLite tạm khi tạo hoặc xóa dữ liệu kiểm thử.
