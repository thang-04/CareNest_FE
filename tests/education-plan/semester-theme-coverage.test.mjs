import assert from 'node:assert/strict';
import { test } from 'node:test';

const { semesterWeekCounts, themeGapIssue, themeScheduleIssue } = await import('@/models/education-plan/goalTable');
const { submissionRequirementsIssue } = await import('@/models/education-plan/submitRequirements.mjs');

// BE:EDU-122. 07/09/2026 và 18/01/2027 là Thứ 2; 15/01/2027 và 28/05/2027 là Thứ 6
const year = { semester1Start: '2026-09-07', semester1End: '2027-01-15', semester2Start: '2027-01-18', semester2End: '2027-05-28' };

test('năm có học kỳ: trống đầu HK1 hoặc cuối HK2 bị báo', () => {
  assert.match(themeGapIssue([{ start: '2026-09-14', end: '2027-05-28' }], [], year), /từ 07\/09\/2026 đến 11\/09\/2026/);
  assert.match(themeGapIssue([{ start: '2026-09-07', end: '2027-05-21' }], [], year), /từ 24\/05\/2027 đến 28\/05\/2027/);
  assert.match(
    themeScheduleIssue([{ id: 't1', name: 'A', start: '2026-09-14', end: '2027-05-28' }], [], year),
    /Bị trống ngày chưa tạo chủ đề/,
  );
});

test('ngày giữa hai học kỳ và đợt nghỉ không tính là trống; năm chưa cấu hình giữ cách dò cũ', () => {
  const gapYear = { ...year, semester2Start: '2027-01-25' };
  const themes = [
    { start: '2026-09-07', end: '2027-01-15' },
    { start: '2027-01-25', end: '2027-05-28' },
  ];
  assert.equal(themeGapIssue(themes, [], gapYear), null);
  const breaks = [{ start: '2026-09-07', end: '2026-09-11' }];
  assert.equal(themeGapIssue([{ start: '2026-09-14', end: '2027-05-28' }], breaks, year), null);
  assert.equal(themeGapIssue([{ start: '2026-09-14', end: '2027-05-21' }], [], null), null);
  assert.equal(themeGapIssue([{ start: '2026-09-14', end: '2027-05-21' }], [], { semester1Start: '2026-09-07' }), null);
});

test('gửi duyệt kế hoạch năm dùng cùng kiểm tra khi có năm học', () => {
  const themes = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, name: `Chủ đề ${i}`, abbr: `CD${i}`, start: '', end: '' }));
  themes[0] = { ...themes[0], start: '2026-09-14', end: '2027-05-28' };
  const plan = { planLevel: 'SCHOOL_YEAR', themes: [themes[0]], domains: [] };
  assert.equal(submissionRequirementsIssue({ ...plan, themes }, year), `Chủ đề "Chủ đề 1" cần đủ ngày bắt đầu và kết thúc.`);
  const allDated = themes.map((t, i) => (i === 0 ? t : { ...t, start: '2026-09-14', end: '2026-09-18' }));
  assert.match(submissionRequirementsIssue({ ...plan, themes: allDated }, year), /từ 07\/09\/2026/);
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
