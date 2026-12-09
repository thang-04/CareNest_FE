import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatNotificationTime, notificationDayKey } from '../../src/utils/format.js';
import { groupNotificationsByDay } from '../../src/utils/notifications/groupNotificationsByDay.mjs';
import { notificationMeta, notificationTypeLabel } from '../../src/utils/notificationLabel.mjs';

// Mốc dựng bằng giờ địa phương để test không phụ thuộc múi giờ máy chạy
const at = (y, m, d, h = 0, mi = 0, s = 0) => new Date(y, m - 1, d, h, mi, s);
const iso = (...args) => at(...args).toISOString();
const NOW = at(2026, 12, 8, 21, 30); // thứ Ba 08/12/2026 21:30

test('thời gian trong hôm nay hiện tương đối theo phút/giờ', () => {
  assert.equal(formatNotificationTime(iso(2026, 12, 8, 21, 29, 40), NOW), 'Vừa xong');
  assert.equal(formatNotificationTime(iso(2026, 12, 8, 21, 25), NOW), '5 phút trước');
  assert.equal(formatNotificationTime(iso(2026, 12, 8, 9, 0), NOW), '12 giờ trước');
  assert.equal(formatNotificationTime(iso(2026, 12, 8, 0, 0), NOW), '21 giờ trước');
  assert.equal(formatNotificationTime(iso(2026, 12, 8, 22, 0), NOW), 'Vừa xong', 'giờ máy lệch về tương lai không hiện số âm');
});

test('ranh giới ngày theo lịch địa phương, không theo 24 giờ trượt', () => {
  const justAfterMidnight = at(2026, 12, 8, 0, 5);
  assert.equal(formatNotificationTime(iso(2026, 12, 7, 23, 59), justAfterMidnight), 'Hôm qua 23:59');
  assert.equal(notificationDayKey(iso(2026, 12, 7, 23, 59), justAfterMidnight), 'yesterday');
  assert.equal(notificationDayKey(iso(2026, 12, 8, 0, 0), justAfterMidnight), 'today');
});

test('2–6 ngày trước hiện thứ viết tắt, từ 7 ngày hiện ngày đầy đủ', () => {
  assert.equal(formatNotificationTime(iso(2026, 12, 7, 9, 0), NOW), 'Hôm qua 09:00');
  assert.equal(formatNotificationTime(iso(2026, 12, 6, 8, 15), NOW), 'CN 06/12 08:15');
  assert.equal(formatNotificationTime(iso(2026, 12, 2, 7, 30), NOW), 'T4 02/12 07:30');
  assert.equal(formatNotificationTime(iso(2026, 12, 1, 7, 30), NOW), '01/12/2026');
  assert.equal(formatNotificationTime(iso(2025, 12, 31, 7, 30), at(2026, 1, 2, 8)), 'T4 31/12 07:30', 'qua năm vẫn đếm theo ngày lịch');
  assert.equal(formatNotificationTime('không phải ngày', NOW), '—');
});

test('chia nhóm Hôm nay / Hôm qua / Trước đó, giữ thứ tự và bỏ nhóm rỗng', () => {
  const items = [
    { id: 1, createdAt: iso(2026, 12, 8, 9) },
    { id: 2, createdAt: iso(2026, 12, 8, 7) },
    { id: 3, createdAt: iso(2026, 12, 5, 9) },
    { id: 4, createdAt: iso(2026, 11, 20, 9) },
  ];
  const groups = groupNotificationsByDay(items, NOW);
  assert.deepEqual(
    groups.map((group) => [group.key, group.label, group.items.map((item) => item.id)]),
    [
      ['today', 'Hôm nay', [1, 2]],
      ['older', 'Trước đó', [3, 4]],
    ],
  );
  assert.deepEqual(groupNotificationsByDay([], NOW), []);
  assert.deepEqual(groupNotificationsByDay(undefined, NOW), []);
});

test('meta theo nhóm: nhãn BE thắng, icon/tông theo prefix, type lạ có mặc định', () => {
  assert.deepEqual(notificationMeta('LEADER_MEAL_UNCONFIRMED'), { label: 'Nhắc việc', icon: 'reminder', tone: 'warning' });
  assert.deepEqual(notificationMeta('CUTOFF_PASSED'), { label: 'Thời gian chốt', icon: 'cutoff', tone: 'warning' });
  assert.deepEqual(notificationMeta('DAILY_HEALTH_NOTED'), { label: 'Sức khỏe trong ngày', icon: 'health', tone: 'danger' });
  assert.deepEqual(notificationMeta('MENU_PUBLISHED'), { label: 'Thực đơn', icon: 'menu', tone: 'primary' });
  assert.deepEqual(notificationMeta('MENU_PUBLISHED', '  Thực đơn tuần  '), { label: 'Thực đơn tuần', icon: 'menu', tone: 'primary' });
  assert.deepEqual(notificationMeta('UNKNOWN_TYPE'), { label: 'Thông báo hệ thống', icon: 'default', tone: 'primary' });
  assert.deepEqual(notificationMeta(null, ''), { label: 'Thông báo hệ thống', icon: 'default', tone: 'primary' });
  assert.equal(notificationTypeLabel('CHILD_PICKED_UP'), 'Đón trẻ');
  assert.equal(notificationMeta('ATTENDANCE').icon, 'attendance', 'mock dùng ATTENDANCE không gạch dưới');
  assert.equal(notificationMeta('ATTENDANCE_REMINDER').label, 'Điểm danh');
});

test('lọc theo trạng thái, nhóm, khoảng ngày lịch và từ khóa không dấu', async () => {
  const { filterNotifications, notificationGroupOptions } = await import('../../src/utils/notifications/filterNotifications.mjs');
  const items = [
    { id: 1, type: 'LEADER_MEAL', title: 'Sổ báo ăn chưa xác nhận', message: 'Quá giờ chốt', read: false, createdAt: iso(2026, 12, 8, 9) },
    { id: 2, type: 'MENU_PUBLISHED', title: 'Thực đơn tuần', message: 'Đã công bố', read: true, createdAt: iso(2026, 12, 2, 9) },
    { id: 3, type: 'MENU_PUBLISHED', title: 'Thực đơn tháng', message: 'Đã công bố', read: false, createdAt: iso(2026, 11, 1, 9) },
  ];
  const ids = (filters) => filterNotifications(items, filters, NOW).map((n) => n.id);
  assert.deepEqual(ids({}), [1, 2, 3]);
  assert.deepEqual(ids({ status: 'unread' }), [1, 3]);
  assert.deepEqual(ids({ group: 'Thực đơn' }), [2, 3]);
  assert.deepEqual(ids({ range: 'today' }), [1]);
  assert.deepEqual(ids({ range: '7d' }), [1, 2], '02/12 là ngày thứ 7 tính cả hôm nay 08/12');
  assert.deepEqual(ids({ range: '30d' }), [1, 2]);
  assert.deepEqual(ids({ q: 'so bao an' }), [1], 'tìm không dấu');
  assert.deepEqual(ids({ q: 'CÔNG BỐ', status: 'unread' }), [3]);
  assert.deepEqual(
    notificationGroupOptions(items).map((o) => o.value),
    ['Nhắc việc', 'Thực đơn'],
  );
});

test('trang Thông báo xin tối đa 100 tin qua tham số limit; chuông giữ mặc định BE', async () => {
  const { createNotificationApi } = await import('../../src/services/notificationApi.mjs');
  const calls = [];
  const api = createNotificationApi({
    get: async (path, config) => {
      calls.push([path, config?.params?.limit]);
      return { items: [], unreadCount: 0 };
    },
  });
  await api.feed();
  await api.feed('u1', { limit: 100 });
  assert.deepEqual(calls, [
    ['/me/notifications', undefined],
    ['/me/notifications', 100],
  ]);
});
