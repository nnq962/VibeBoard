# Giao diện VibeBoard

Dùng preset shadcn/ui Base Nova, bộ màu Neutral và [skill Animate UI](.agents/skills/animate-ui/SKILL.md). Cấu hình registry nằm trong `components.json`.

## Đặt file ở đâu

```text
src/
  App.tsx              Ghép layout, trạng thái cấp trang (phạm vi, tìm kiếm, panel đang mở)
  main.tsx, app.css    Điểm vào và CSS dùng chung (bố cục bảng, chi tiết task)
  icons.tsx            Biểu tượng Iconly; giữ ở đây vì components/ui/toast.tsx import @/icons
  lib/                 Hàm thuần, không phải React: api.ts (gọi API, lỗi), text.ts (bỏ dấu, gợi ý mã), utils.ts (cn)
  hooks/               Hook dùng ở nhiều nơi: use-workspace, use-polling, use-hash-scope, use-form-feedback
  features/
    tasks/             Board, TaskList, ReviewInbox, TaskToolbar + filters, TaskPanel (TaskDetail / TaskForm), TaskActivity,
                       review-actions (duyệt / trả lại dùng chung)
    projects/          ProjectForm, ProjectHeader
    shell/             Sidebar, WorkspaceBar, WorkspaceEmpty
    agent/             AgentGuide
  components/
    app/               Khối dựng của riêng VibeBoard: OverlayLayout, EditorActions, ActionError, form-fields, presentation, ThemeToggle
    ui/                Component shadcn sinh bằng CLI
    animate-ui/        Component Animate UI sinh bằng CLI
```

- Màn hình hoặc phần của một màn hình thuộc về một thư mục trong `features/`. Một feature được import từ `components/app`, `hooks`, `lib`, và từ feature khác chỉ khi thật cần.
- Thứ dùng ở từ hai feature trở lên đưa xuống `components/app` (giao diện), `hooks` (trạng thái, hiệu ứng) hoặc `lib` (hàm thuần).
- Import bằng alias `@/` cho mọi thứ ngoài thư mục hiện tại; dùng `./` trong cùng thư mục.
- Không sửa tay `components/ui` và `components/animate-ui`. Hai thư mục này được bỏ qua khi lint và định dạng để còn cập nhật bằng CLI.
- Giữ mỗi file quanh một component chính, dưới khoảng 300 dòng. Khi một file vượt mức đó, tách theo màn hình hoặc vai trò như `TaskPanel` → `TaskDetail` + `TaskForm`.

## Component và mẫu tương tác

Biểu tượng động là Lottie của Iconly Pro (kiểu Light) trong `src/assets/iconly/motion`, hiển thị qua `MotionIcon` (`components/app/MotionIcon.tsx`): `loop` cho việc đang diễn ra, `once` cho một khoảnh khắc, `hover` cho nút. Nét đen của icon được vẽ bằng màu chữ, nên đặt màu bằng class `text-*`. Thêm icon mới bằng cách chép file JSON từ bộ Iconly Pro vào thư mục đó và khai báo tên trong `sources`. Giữ ít icon lặp trên màn hình; khi giảm chuyển động, icon đứng yên.

Thanh điều hướng dùng [Sidebar Base UI](https://animate-ui.com/docs/primitives/base-ui/sidebar). Mã trong `src/components/ui/sidebar.tsx` dùng Provider, Gap, Container và Highlight của `@animate-ui/react/primitives/sidebar`. Biểu tượng Panel Left được cài từ registry của Animate UI. Các biểu tượng công việc dùng Iconly Pro trong `src/assets/iconly`.

Dùng `toast` từ `src/components/ui/toast.tsx` để báo kết quả thao tác, `AlertDialog` (qua `EditorActions`) để xác nhận xóa và `CopyButton` của Animate UI để sao chép. Trong biểu mẫu, dùng các trường trong `components/app/form-fields.tsx` cùng `useFormFeedback` để hiện `FieldError` ngay dưới ô cần sửa, và `ActionError` cho lỗi của cả thao tác. Panel và hộp thoại dựng trên `OverlayLayout`.

Mô tả, kết quả và cách kiểm tra hiển thị qua `RichText` (`components/app/RichText.tsx`): Markdown GFM, khối code dùng `CodeBlock` của shadcn đã qua Animate UI (`components/ui/code-block.tsx`), tô màu bằng `shiki` tải khi cần (`lib/highlighter.tsx`). `CopyRichText` sao chép cả HTML sạch lẫn Markdown gốc. Form có dữ liệu chưa lưu dùng `useDiscardGuard` (`components/app/DiscardGuard.tsx`) để hỏi lại trước khi đóng.

Trên Kanban, mỗi cột xếp task theo `rank`. `features/tasks/use-lane-drop.ts` tính chỗ thả từ vị trí con trỏ so với các thẻ trong cột và vẽ vạch chèn; `Board` gửi `placeBefore` khi thả.

Gọi API qua `api()` trong `lib/api.ts`; hàm này gửi `X-Actor: me` để lịch sử task ghi đúng người thao tác. Dữ liệu cần làm mới định kỳ dùng `usePolling`.

Khi cần thêm component, chạy hai lệnh sau từ thư mục web với tên component tương ứng.

```sh
pnpm exec shadcn add <component>
pnpm dlx @animate-ui/cli@latest animate <component>
```

## Tài liệu API

Trang `#docs` (`features/docs/DocsPage.tsx`) hiển thị `docs/agent-guide.md` qua `/api/guide`, nên chỉ sửa nội dung ở file Markdown đó: Agent vẫn đọc bản văn bản tại `/api/guide`. Tiêu đề `##` và `###` thành mục lục; khối mã có nút sao chép; đường dẫn `/đường/dẫn/VibeBoard` được thay bằng thư mục thật của máy.

## Kiểm tra

Chạy `pnpm lint`, `pnpm test`, `pnpm build` và `pnpm test:web` từ thư mục gốc. `pnpm format` sửa định dạng và các lỗi lint tự sửa được.

Kiểm tra thu gọn sidebar bằng bàn phím, menu trên điện thoại, tiêu đề hộp thoại ở 320 px và luồng Agent bàn giao để người dùng duyệt hoặc trả lại. Dùng SQLite tạm khi tạo hoặc xóa dữ liệu kiểm thử.
