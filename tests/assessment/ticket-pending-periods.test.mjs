import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { pendingPeriods, periodNote } = await import('@/utils/assessment/ticketPeriods');

const periods = [{ start: '2026-11-23' }, { start: '2026-11-16' }, { start: '2026-11-09' }];
const statuses = [
  { start: '2026-11-23', eligible: 4, pending: 0 },
  { start: '2026-11-16', eligible: 3, pending: 1 },
  { start: '2026-11-09', eligible: 5, pending: 3 },
];

test('liệt kê kỳ chưa phát đủ, kỳ cũ trước', () => {
  assert.deepEqual(
    pendingPeriods(periods, statuses).map((p) => [p.start, p.pending]),
    [
      ['2026-11-09', 3],
      ['2026-11-16', 1],
    ],
  );
  assert.deepEqual(pendingPeriods(periods, undefined), []);
});

test('nhãn từng kỳ trong ô chọn', () => {
  assert.equal(periodNote(statuses[0]), 'đã phát đủ');
  assert.equal(periodNote(statuses[1]), 'còn 1 trẻ chưa phát');
  assert.equal(periodNote({ eligible: 0, pending: 0 }), 'chưa trẻ nào đủ điều kiện');
  assert.equal(periodNote(undefined), '');
});

test('màn phát phiếu hiện dòng nhắc', () => {
  const page = readFileSync(new URL('../../src/pages/assessment/GoodBehaviourTicketsPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /chưa phát đủ:/);
  assert.match(page, /periodNote\(statusOf\(p\.start\)\)/);
});
