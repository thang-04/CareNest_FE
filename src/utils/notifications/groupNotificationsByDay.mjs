import { notificationDayKey } from '../format.js';

const DAY_GROUPS = [
  { key: 'today', label: 'Hôm nay' },
  { key: 'yesterday', label: 'Hôm qua' },
  { key: 'older', label: 'Trước đó' },
];

/** Chia danh sách (giữ thứ tự BE trả) thành Hôm nay / Hôm qua / Trước đó; bỏ nhóm rỗng. */
export function groupNotificationsByDay(items, now) {
  const buckets = Object.fromEntries(DAY_GROUPS.map((group) => [group.key, []]));
  for (const item of items || []) buckets[notificationDayKey(item.createdAt, now)].push(item);
  return DAY_GROUPS.filter((group) => buckets[group.key].length).map((group) => ({ ...group, items: buckets[group.key] }));
}
