import { createTask, defaultProjectColor } from '@vibeboard/contracts'
import type { ProjectInput, TaskInput } from '@vibeboard/contracts'

export const demoProject: ProjectInput = {
  id: 'VB',
  name: 'Dự án mẫu',
  color: defaultProjectColor,
  repoPath: '',
  description: 'Không gian mẫu để lên kế hoạch, giao việc cho Agent và duyệt bản phát hành đầu tiên.',
}

const examples = [
  {
    title: 'Chốt phạm vi bản đầu tiên',
    description: 'Chọn những tính năng cần có cho phiên bản 1.0 và viết tiêu chí nghiệm thu.',
    status: 'todo',
    priority: 'high',
    assignee: 'me',
  },
  {
    title: 'Soạn hướng dẫn cho Agent',
    description: 'Ghi cách tìm dự án, nhận công việc và bàn giao kết quả qua API.',
    status: 'todo',
    priority: 'normal',
    assignee: 'agent',
  },
  {
    title: 'Thiết kế thẻ công việc',
    description: 'Hiển thị tiêu đề, mức ưu tiên và người phụ trách trên mỗi thẻ.',
    status: 'in_progress',
    priority: 'high',
    assignee: 'agent',
  },
  {
    title: 'Viết nội dung trạng thái trống',
    description: 'Giúp người dùng biết cách thêm công việc đầu tiên vào bảng.',
    status: 'in_progress',
    priority: 'low',
    assignee: 'me',
  },
  {
    title: 'Kiểm tra luồng kéo thả',
    description: 'Thử kéo thẻ này sang Hoàn tất, tải lại trang và kiểm tra vị trí vừa lưu.',
    result: 'Có thể đổi trạng thái bằng cách kéo thẻ hoặc mở chi tiết và chọn trạng thái mới.',
    status: 'review',
    priority: 'high',
    assignee: 'agent',
  },
  {
    title: 'Duyệt giao diện bảng dự án',
    description: 'Đọc thử các thẻ và kiểm tra bốn cột trạng thái trên màn hình của bạn.',
    status: 'review',
    priority: 'normal',
    assignee: 'me',
  },
  {
    title: 'Khởi tạo cơ sở dữ liệu',
    description: 'Lưu các dự án và công việc trong một tệp SQLite cục bộ.',
    status: 'done',
    priority: 'normal',
    assignee: 'agent',
  },
]

export const demoTasks: TaskInput[] = examples.map((task) => createTask.parse(task))
