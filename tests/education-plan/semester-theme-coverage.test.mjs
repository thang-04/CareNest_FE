import assert from 'node:assert/strict';
import { test } from 'node:test';

const { semesterEdgeGaps, semesterWeekCounts, themeScheduleIssue } = await import('@/models/education-plan/goalTable');

// BE:EDU-122 phương án A. 07/09/2026 và 18/01/2027 là Thứ 2; 15/01/2027 và 28/05/2027 là Thứ 6
const year = { semester1Start: '2026-09-07', semester1End: '2027-01-15', semester2Start: '2027-01-18', semester2End: '2027-05-28' };

test('ngày học trước chủ đề đầu / sau chủ đề cuối được cảnh báo', () => {
  assert.deepEqual(semesterEdgeGaps([{ start: '2026-09-14', end: '2027-05-21' }], [], year), [
    { start: '2026-09-07', end: '2026-09-11' },
    { start: '2027-05-24', end: '2027-05-28' },
  ]);
  assert.deepEqual(semesterEdgeGaps([{ start: '2026-09-07', end: '2027-05-28' }], [], year), []);
});

test('đợt nghỉ, ngày giữa hai học kỳ và năm chưa cấu hình không cảnh báo', () => {
  const breaks = [{ start: '2026-09-07', end: '2026-09-11' }];
  assert.deepEqual(semesterEdgeGaps([{ start: '2026-09-14', end: '2027-05-28' }], breaks, year), []);
  const gapYear = { ...year, semester1End: '2027-05-14', semester2Start: '2027-05-24' };
  assert.deepEqual(
    semesterEdgeGaps(
      [
        { start: '2026-09-07', end: '2027-05-14' },
        { start: '2027-05-24', end: '2027-05-28' },
      ],
      [],
      gapYear,
    ),
    [],
  );
  assert.deepEqual(semesterEdgeGaps([{ start: '2026-09-14', end: '2027-05-21' }], [], null), []);
  assert.deepEqual(semesterEdgeGaps([], [], year), []);
});

test('trống đầu/cuối học kỳ không chặn gửi', () => {
  assert.equal(themeScheduleIssue([{ id: 't1', name: 'A', start: '2026-09-14', end: '2027-05-21' }], []), null);
});

test('tổng tuần học theo học kỳ: tuần nghỉ trọn tuần không tính, nghỉ một ngày vẫn tính', () => {
  assert.equal(semesterWeekCounts([], null), null);
  assert.deepEqual(semesterWeekCounts([], year), { s1: 19, s2: 19 });
  const breaks = [
    { label: 'Tết', start: '2027-02-08', end: '2027-02-12' },
    { label: 'Giỗ Tổ', start: '2027-04-16', end: '' },
  ];
  assert.deepEqual(semesterWeekCounts(breaks, year), { s1: 19, s2: 18 });
});
