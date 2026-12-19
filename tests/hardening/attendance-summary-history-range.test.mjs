import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

/*
 * GV hết phân công xem tổng hợp điểm danh lớp cũ: BE chỉ cho đọc trong khoảng đã dạy (G94-180),
 * nên khoảng mặc định 14 ngày tới hôm nay bị 403. Màn đưa khoảng về ngày cuối còn quyền đọc (lastReadableDate).
 */
const page = readFileSync('src/pages/attendance/AttendanceSummaryPage.jsx', 'utf8');

test('lớp chỉ xem lịch sử: khoảng mặc định về ngày cuối còn quyền đọc', () => {
  assert.match(page, /selectedClass\?\.historicalReadOnly \? selectedClass\.lastReadableDate : null/);
  assert.match(page, /if \(!lastReadable \|\| range\.to <= lastReadable\) return;/);
  assert.match(page, /setRange\(\{ from: lastReadable, to: lastReadable \}\)/);
});

test('lớp chỉ xem lịch sử: "Đến ngày" không chọn quá ngày cuối còn quyền đọc', () => {
  assert.match(page, /max=\{lastReadable \|\| today\}/);
});

const { summaryRangeInYear } = await import('@/utils/attendance/attendanceValidation');
const year = { startDate: '2026-09-01', endDate: '2027-05-31' };

test('báo cáo chỉ lấy phần giao với năm học ở cả hai đầu', () => {
  const range = { from: '2026-08-01', to: '2026-12-14' };
  assert.deepEqual(summaryRangeInYear(range, year), { from: year.startDate, to: range.to });
  assert.deepEqual(summaryRangeInYear({ from: year.startDate, to: '2027-06-10' }, year), { from: year.startDate, to: year.endDate });
  assert.deepEqual(summaryRangeInYear(range, null), range);
});

test('không truy vấn khoảng ngoài năm học, giữ ngày sát biên', () => {
  assert.equal(summaryRangeInYear({ from: '2026-08-01', to: '2026-08-31' }, year), null);
  assert.equal(summaryRangeInYear({ from: '2027-06-01', to: '2027-06-02' }, year), null);
  const day = { from: year.startDate, to: year.startDate };
  assert.deepEqual(summaryRangeInYear(day, year), day);
});
