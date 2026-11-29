import assert from 'node:assert/strict';
import { test } from 'node:test';

const { firstTeachingMonday, weekCount } = await import('@/models/education-plan/goalTable');
const { yearWeeks } = await import('@/models/education-plan/classPlan');

test('chủ đề bắt đầu Thứ 7 / Chủ nhật: tuần học đầu là Thứ Hai kế tiếp', () => {
  assert.equal(firstTeachingMonday('2098-09-07'), '2098-09-08'); // Chủ nhật
  assert.equal(firstTeachingMonday('2098-09-06'), '2098-09-08'); // Thứ 7
  assert.equal(firstTeachingMonday('2098-09-10'), '2098-09-08'); // Thứ 4 vẫn thuộc tuần đó
  // 07/09 (CN) → 25/09 (T5): 3 tuần học, không tính tuần 01/09
  assert.equal(weekCount({ start: '2098-09-07', end: '2098-09-25' }), 3);
});

test('lịch tuần cả năm dùng cùng cách tính với số tuần của chủ đề', () => {
  const plan = { themes: [{ id: 't1', name: 'Trường mầm non', start: '2098-09-07', end: '2098-09-25' }], breaks: [] };
  const weeks = yearWeeks(plan).filter((w) => w.type === 'week');
  assert.deepEqual(
    weeks.map((w) => w.start),
    ['2098-09-08', '2098-09-15', '2098-09-22'],
  );
});

const { themeScheduleIssue, isWholeWeekTheme } = await import('@/models/education-plan/goalTable');

// Tháng 9/2098: Thứ 2 là 08, 15, 22, 29; Thứ 6 là 12, 19, 26
const theme = { id: 't1', name: 'Trường mầm non', start: '2098-09-08', end: '2098-09-26' };

test('EDU-41: nghỉ một ngày thì tuần vẫn là tuần học, ghi ngày nghỉ; nghỉ trọn Thứ 2 → Thứ 6 mới bỏ tuần', () => {
  const oneDay = { themes: [theme], breaks: [{ label: 'Trung thu', start: '2098-09-17', end: '' }] };
  const weeks = yearWeeks(oneDay).filter((w) => w.type === 'week');
  assert.equal(weeks.length, 3);
  assert.deepEqual(weeks[1].offDays, [null, null, 'Trung thu', null, null]); // 17/09 là Thứ 4
  assert.equal(weekCount(theme, oneDay.breaks), 3);

  const wholeWeek = [{ label: 'Nghỉ', start: '2098-09-15', end: '2098-09-19' }];
  assert.equal(weekCount(theme, wholeWeek), 2);
  const rows = yearWeeks({ themes: [theme], breaks: wholeWeek });
  assert.deepEqual(
    rows.map((r) => `${r.type}:${r.no ?? r.label}`),
    ['week:1', 'break:Nghỉ', 'week:2'],
  );
});

test('EDU-39/40: chủ đề phải trọn tuần Thứ 2 → Thứ 6 và không trùng thời gian', () => {
  assert.equal(isWholeWeekTheme(theme), true);
  assert.equal(isWholeWeekTheme({ ...theme, start: '2098-09-07' }), false); // Chủ nhật
  assert.equal(themeScheduleIssue([theme, { id: 't2', name: 'Bản thân', start: '2098-09-29', end: '2098-10-17' }]), null);
  assert.match(themeScheduleIssue([{ ...theme, end: '2098-09-25' }]), /Thứ 2 và kết thúc vào Thứ 6/);
  assert.match(themeScheduleIssue([theme, { id: 't2', name: 'Bản thân', start: '2098-09-22', end: '2098-10-03' }]), /trùng thời gian/);
  // Ngày còn trống (nháp) không báo lỗi lịch
  assert.equal(themeScheduleIssue([{ id: 't3', name: 'Gia đình', start: '', end: '' }]), null);
});

test('ngày nghỉ liền nhau cùng lý do gộp thành "Thứ 2, 3 (…)" (Tiền 05/11)', async () => {
  const { offDaysText } = await import('@/models/education-plan/classPlan');
  assert.equal(offDaysText(['GPMN', 'GPMN', null, null, 'Lễ']), 'Thứ 2, 3 (GPMN), Thứ 6 (Lễ)');
  assert.equal(offDaysText(['A', null, 'A', null, null]), 'Thứ 2 (A), Thứ 4 (A)');
  assert.equal(offDaysText(['A', 'B', 'B', 'B', null]), 'Thứ 2 (A), Thứ 3, 4, 5 (B)');
  assert.equal(offDaysText([]), '');
});

test('nextThemeDates chains a new theme after the previous one, skips whole-week breaks and stays in the school year', async () => {
  const { nextThemeDates } = await import('../../src/models/education-plan/goalTable.js');
  const year = { start: '2026-09-01', end: '2027-05-31' };
  // Năm học bắt đầu Thứ 3 ⇒ chủ đề đầu từ Thứ 2 tuần sau
  assert.deepEqual(nextThemeDates([], [], year, 2), { start: '2026-09-07', end: '2026-09-18' });
  assert.deepEqual(nextThemeDates([{ start: '2026-09-07', end: '2026-10-02' }], [], year, 3), { start: '2026-10-05', end: '2026-10-23' });
  const tet = [{ start: '2027-02-01', end: '2027-02-12' }];
  assert.deepEqual(nextThemeDates([{ start: '2027-01-11', end: '2027-01-29' }], tet, year, 2), { start: '2027-02-15', end: '2027-02-26' });
  assert.deepEqual(nextThemeDates([{ start: '2027-01-18', end: '2027-01-22' }], tet, year, 2), { start: '2027-01-25', end: '2027-02-19' });
  assert.equal(nextThemeDates([{ start: '2027-05-17', end: '2027-05-21' }], [], year, 2), null);
  assert.equal(nextThemeDates([{ start: '2026-09-07', end: '' }], [], year, 2), null);
});

test('new annual themes suggest four teaching weeks from the next eligible Monday', async () => {
  const { nextThemeDates } = await import('@/models/education-plan/goalTable');
  const year = { start: '2026-09-01', end: '2027-05-31' };
  const breaks = [{ start: '2026-11-30', end: '2026-12-04' }, { start: '2026-12-10' }];
  assert.deepEqual(nextThemeDates([], breaks, year, undefined, '2026-11-24'), { start: '2026-12-07', end: '2027-01-01' });
});

test('one-day breaks overlap on shared endpoints and saved historical starts can remain', async () => {
  const { overlappingBreaks, hasNewPastThemeStart } = await import('@/models/education-plan/goalTable');
  const span = { id: 'a', start: '2026-12-07', end: '2026-12-09' };
  const sameDay = { id: 'b', start: '2026-12-09' };
  const nextDay = { id: 'c', start: '2026-12-10' };
  assert.deepEqual(overlappingBreaks(span, [span, sameDay, nextDay]), [sameDay]);
  assert.deepEqual(overlappingBreaks(sameDay, [span, sameDay, nextDay]), [span]);
  assert.equal(hasNewPastThemeStart(span, [span], '2026-12-10'), false);
  assert.equal(hasNewPastThemeStart({ ...span, start: '2026-12-06' }, [span], '2026-12-10'), true);
  assert.equal(hasNewPastThemeStart(nextDay, [], '2026-12-10'), false);
});
