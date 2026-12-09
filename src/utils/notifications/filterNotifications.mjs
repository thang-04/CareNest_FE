import { calendarDaysAgo, normalizeText } from '../format.js';
import { notificationMeta } from '../notificationLabel.mjs';

// days = số ngày lịch tính lùi tính cả hôm nay (7 ngày qua = hôm nay + 6 ngày trước)
export const NOTIFICATION_RANGES = [
  { value: 'today', label: 'Hôm nay', days: 0 },
  { value: '7d', label: '7 ngày qua', days: 6 },
  { value: '30d', label: '30 ngày qua', days: 29 },
];

/** Nhóm đang có trong danh sách đã tải, cho ô chọn "Nhóm"; xếp theo tên tiếng Việt. */
export function notificationGroupOptions(items) {
  const labels = new Set((items || []).map((n) => notificationMeta(n.type, n.typeLabel).label));
  return [...labels].sort((a, b) => a.localeCompare(b, 'vi')).map((label) => ({ value: label, label }));
}

/**
 * Lọc hiển thị trên danh sách thông báo của chính người dùng đã tải về (không phải lọc quyền).
 * status: '' | 'unread' · group: nhãn nhóm · range: '' | 'today' | '7d' | '30d' · q: từ khóa tiêu đề/nội dung.
 */
export function filterNotifications(items, { status, group, range, q } = {}, now) {
  const maxDays = NOTIFICATION_RANGES.find((item) => item.value === range)?.days;
  const needle = normalizeText(q).trim();
  return (items || []).filter((n) => {
    if (status === 'unread' && n.read) return false;
    if (group && notificationMeta(n.type, n.typeLabel).label !== group) return false;
    if (maxDays != null && !(calendarDaysAgo(n.createdAt, now) <= maxDays)) return false;
    if (needle && !normalizeText(`${n.title || ''} ${n.message || ''}`).includes(needle)) return false;
    return true;
  });
}
