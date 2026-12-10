import { createLabel, createMilestone, createTask, defaultProjectColor } from '@vibeboard/contracts'
import type { LabelInput, MilestoneInput, ProjectInput, TaskInput } from '@vibeboard/contracts'

/** A day `days` from when the demo is created, as YYYY-MM-DD: the demo's dates stay near today. */
function inDays(days: number) {
  return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10)
}

export const demoProject: ProjectInput = {
  id: 'VB',
  name: 'Dự án mẫu',
  color: defaultProjectColor,
  repoPath: '',
  description: 'Không gian mẫu để lên kế hoạch, giao việc cho Agent và duyệt bản phát hành đầu tiên.',
}

export const demoMilestones: MilestoneInput[] = [
  createMilestone.parse({ name: '1.0', dueDate: inDays(14) }),
  createMilestone.parse({ name: '1.1', dueDate: inDays(45) }),
]
export const demoActiveMilestone = '1.0'

export const demoLabels: LabelInput[] = [
  createLabel.parse({ name: 'ui', color: 'blue' }),
  createLabel.parse({ name: 'api', color: 'teal' }),
  createLabel.parse({ name: 'docs', color: 'violet' }),
  createLabel.parse({ name: 'bug', color: 'rose' }),
]

const examples = [
  {
    title: 'Chốt phạm vi bản đầu tiên',
    dueDate: inDays(3),
    labels: ['docs'],
    milestone: '1.0',
    description: 'Chọn những tính năng cần có cho phiên bản 1.0 và viết tiêu chí nghiệm thu.',
    status: 'todo',
    priority: 'high',
    assignee: 'me',
  },
  {
    title: 'Soạn hướng dẫn cho Agent',
    labels: ['docs', 'api'],
    milestone: '1.0',
    description: 'Ghi cách tìm dự án, nhận công việc và bàn giao kết quả qua API.',
    status: 'todo',
    priority: 'normal',
    assignee: 'agent',
  },
  {
    title: 'Thiết kế thẻ công việc',
    dueDate: inDays(-2),
    labels: ['ui'],
    milestone: '1.0',
    description: 'Hiển thị tiêu đề, mức ưu tiên và người phụ trách trên mỗi thẻ.',
    status: 'in_progress',
    priority: 'high',
    assignee: 'agent',
  },
  {
    title: 'Viết nội dung trạng thái trống',
    labels: ['ui', 'docs'],
    milestone: '1.1',
    description: 'Giúp người dùng biết cách thêm công việc đầu tiên vào bảng.',
    status: 'in_progress',
    priority: 'low',
    assignee: 'me',
  },
  {
    title: 'Kiểm tra luồng kéo thả',
    dueDate: inDays(1),
    labels: ['ui', 'bug'],
    milestone: '1.0',
    description: 'Thử kéo thẻ này sang Hoàn tất, tải lại trang và kiểm tra vị trí vừa lưu.',
    result: 'Có thể đổi trạng thái bằng cách kéo thẻ hoặc mở chi tiết và chọn trạng thái mới.',
    verify: 'Kéo thẻ này sang Hoàn tất › tải lại trang › thẻ vẫn ở cột Hoàn tất.',
    status: 'review',
    priority: 'high',
    assignee: 'agent',
  },
  {
    title: 'Duyệt giao diện bảng dự án',
    labels: ['ui'],
    description: 'Đọc thử các thẻ và kiểm tra bốn cột trạng thái trên màn hình của bạn.',
    status: 'review',
    priority: 'normal',
    assignee: 'me',
  },
  {
    title: 'Khởi tạo cơ sở dữ liệu',
    dueDate: inDays(-5),
    labels: ['api'],
    milestone: '1.0',
    description: 'Lưu các dự án và công việc trong một tệp SQLite cục bộ.',
    status: 'done',
    priority: 'normal',
    assignee: 'agent',
  },
]

export const demoTasks: TaskInput[] = examples.map((task) => createTask.parse(task))
