// Nhãn từ BE là nguồn chính; fallback dành cho mock và backend chưa bổ sung typeLabel.
// icon là khóa hiển thị (NotificationItem map sang icon), tone chỉ để tô màu — không phải phân loại nghiệp vụ.
export const NOTIFICATION_GROUPS = [
  { prefix: 'SCHOOL_ANNOUNCEMENT', label: 'Thông báo nhà trường', icon: 'announcement' },
  { prefix: 'EDU_', label: 'Kế hoạch giáo dục', icon: 'education' },
  { prefix: 'REVISION_', label: 'Kế hoạch giáo dục', icon: 'education' },
  { prefix: 'PLAN_', label: 'Kế hoạch giáo dục', icon: 'education' },
  { prefix: 'DAILY_HEALTH_', label: 'Sức khỏe trong ngày', icon: 'health', tone: 'danger' },
  { prefix: 'HEALTH_', label: 'Sức khỏe', icon: 'health', tone: 'danger' },
  { prefix: 'CHILD_TB_', label: 'Sức khỏe', icon: 'health', tone: 'danger' },
  { prefix: 'CHILD_PICKED_UP', label: 'Đón trẻ', icon: 'pickup' },
  { prefix: 'PICKUP', label: 'Đón trẻ', icon: 'pickup' },
  { prefix: 'MENU_', label: 'Thực đơn', icon: 'menu' },
  { prefix: 'MEAL_COUNT', label: 'Suất ăn', icon: 'meal' },
  { prefix: 'LEAVE_REQUEST', label: 'Đơn nghỉ', icon: 'leave' },
  { prefix: 'CHILD_EVALUATION_', label: 'Đánh giá trẻ', icon: 'assessment' },
  { prefix: 'THEME_EVALUATION_', label: 'Đánh giá trẻ', icon: 'assessment' },
  { prefix: 'ASSESSMENT_', label: 'Đánh giá trẻ', icon: 'assessment' },
  { prefix: 'WEEKLY_COMMENT_', label: 'Nhận xét tuần', icon: 'comment' },
  { prefix: 'ATTENDANCE', label: 'Điểm danh', icon: 'attendance' },
  { prefix: 'CHILD_', label: 'Hồ sơ trẻ', icon: 'child' },
  { prefix: 'GUARDIAN_', label: 'Tài khoản phụ huynh', icon: 'guardian' },
  { prefix: 'ACCOUNT_', label: 'Tài khoản', icon: 'account' },
  { prefix: 'STAFF_', label: 'Phân công', icon: 'staff' },
  { prefix: 'CUTOFF_', label: 'Thời gian chốt', icon: 'cutoff', tone: 'warning' },
  { prefix: 'REWARD_', label: 'Khen thưởng', icon: 'reward' },
  { prefix: 'SCHOOL_YEAR_', label: 'Năm học', icon: 'schoolYear' },
  { prefix: 'LEADER_', label: 'Nhắc việc', icon: 'reminder', tone: 'warning' },
  { prefix: 'TRANSFER_', label: 'Luân chuyển tài sản', icon: 'asset' },
  { prefix: 'HANDOVER_', label: 'Luân chuyển tài sản', icon: 'asset' },
  { prefix: 'DISCREPANCY_', label: 'Luân chuyển tài sản', icon: 'asset' },
  { prefix: 'SUPPLEMENT_', label: 'Luân chuyển tài sản', icon: 'asset' },
  { prefix: 'INSPECTION_', label: 'Kiểm kê tài sản', icon: 'asset' },
];

/** Nhãn, khóa icon và tông màu để hiển thị một thông báo; nhãn BE (typeLabel) luôn thắng. */
export const notificationMeta = (type, serverLabel) => {
  const group = NOTIFICATION_GROUPS.find((item) => String(type || '').startsWith(item.prefix));
  return {
    label: serverLabel?.trim() || group?.label || 'Thông báo hệ thống',
    icon: group?.icon || 'default',
    tone: group?.tone || 'primary',
  };
};

export const notificationTypeLabel = (type, serverLabel) => notificationMeta(type, serverLabel).label;
