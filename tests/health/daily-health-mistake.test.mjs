import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { createDailyHealthBeApi } = await import('@/services/daily-health/api/dailyHealthApi');

const entry = (id, mistake) => ({
  id,
  temperature: mistake ? 39.5 : 36.8,
  observation: mistake ? 'NOTED' : 'NO_CONCERN',
  symptoms: mistake ? ['FEVER'] : [],
  note: '',
  actions: [],
  recordedAt: `2026-10-21T0${id}:00:00Z`,
  mistake,
});
const mistake = { markedByName: 'Cô A', markedAt: '2026-10-21T03:00:00Z', reason: 'Ghi nhầm trẻ' };
const day = { canRecord: true, canMarkMistake: true, contacts: [], entries: [entry(2, mistake), entry(1, null)] };

test('dòng ghi nhầm vẫn nằm trong lịch sử nhưng không tính vào tóm tắt sức khỏe', async () => {
  const api = createDailyHealthBeApi({ get: async () => day });
  const result = await api.getDailyHealth({ classId: 1, childId: 2, date: '2026-10-21' });

  assert.equal(result.canMarkMistake, true);
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].mistake.reason, 'Ghi nhầm trẻ');
  assert.equal(result.healthSummary.entryCount, 1);
  assert.equal(result.healthSummary.latest.temperature, 36.8);
});

test('đánh dấu ghi nhầm gửi lý do đã cắt khoảng trắng', async () => {
  const calls = [];
  const api = createDailyHealthBeApi({
    post: async (url, body) => {
      calls.push([url, body]);
      return entry(2, mistake);
    },
  });

  await api.markDailyHealthMistake(2, '  Ghi nhầm trẻ  ');

  assert.deepEqual(calls, [['/daily-health-entries/2/mistake', { reason: 'Ghi nhầm trẻ' }]]);
});

test('màn ghi nhận và lịch sử hiện nút và nhãn ghi nhầm', () => {
  const read = (path) => readFileSync(new URL(`../../src/${path}`, import.meta.url), 'utf8');
  const panel = read('components/DailyHealthPanel.jsx');
  assert.match(panel, /Đánh dấu ghi nhầm/);
  assert.match(panel, /data\?\.canMarkMistake/);
  assert.match(read('components/attendance/DailyHealthHistoryModal.jsx'), /Ghi nhầm/);
  assert.match(read('pages/attendance/AttendancePage.jsx'), /onHealthChanged=/);
});

test('tải lại sau khi lưu dùng reload của lần vẽ mới nhất, khung không kẹt đang tải', () => {
  const panel = readFileSync(new URL('../../src/components/DailyHealthPanel.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(panel, /await reload\(/);
  assert.match(panel, /await reloadRef\.current\(\{ silent: true \}\)/);
});

test('lịch sử không báo "chưa thông báo" khi BE không trả trạng thái thông báo', () => {
  const modal = readFileSync(new URL('../../src/components/attendance/DailyHealthHistoryModal.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(modal, /Chưa có thông báo phụ huynh/);
});
