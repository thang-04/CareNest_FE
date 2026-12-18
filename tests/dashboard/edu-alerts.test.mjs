import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classPlanTarget, eduAlertRows, planAlerts, progressText } from '@/models/education-plan/dashboardAlerts.mjs';

const name = (id) => ({ c1: 'Lớp A', c2: 'Lớp B' })[id];

test('bỏ bản đã ban hành, giữ Nháp và bản sắp/quá hạn, quá hạn lên đầu', () => {
  const rows = eduAlertRows(
    [
      { kind: 'semester', id: 1, classId: 'c1', semesterNo: 1, status: 'APPROVED' },
      { kind: 'semester', id: 2, classId: 'c1', semesterNo: 2, status: 'DRAFT' },
      { kind: 'dossier', id: 3, classId: 'c2', themeName: 'Bản thân', status: 'REVIEW', deadlineState: 'NEAR' },
      { kind: 'dossier', id: 4, classId: 'c2', themeName: 'Gia đình', status: 'DRAFT', deadlineState: 'OVERDUE' },
      { kind: 'dossier', id: 5, classId: 'c1', themeName: 'Tết', status: 'REVIEW', deadlineState: 'ON_TIME' },
    ],
    name,
  );
  assert.deepEqual(
    rows.map((r) => r.doc.id),
    [4, 3, 2],
  );
  assert.equal(rows[2].title, 'Học kỳ 2');
  assert.equal(rows[0].className, 'Lớp B');
});

test('deadlineOnly (ban giám hiệu): bỏ bản chỉ còn Nháp, giữ bản sắp/quá hạn', () => {
  const rows = eduAlertRows(
    [
      { kind: 'semester', id: 2, classId: 'c1', semesterNo: 2, status: 'DRAFT' },
      { kind: 'dossier', id: 3, classId: 'c2', themeName: 'Bản thân', status: 'REVIEW', deadlineState: 'NEAR' },
    ],
    name,
    { deadlineOnly: true },
  );
  assert.deepEqual(
    rows.map((r) => r.doc.id),
    [3],
  );
});

test('mở đúng lớp, kỳ, chủ đề và phiên bản khi duyệt', () => {
  const doc = { classId: '6', yearPlanId: '66', semesterNo: 2, themeId: '40' };
  assert.equal(classPlanTarget({ ...doc, kind: 'semester' }, true), '/education/theme-plans/6?hk=2&plan=66&review=1');
  assert.equal(classPlanTarget({ ...doc, kind: 'dossier' }), '/education/day-plans/6?theme=40&plan=66');
});

test('không nhắc soạn khung chưa ban hành hoặc bản chỉ xem', () => {
  const doc = { kind: 'semester', status: 'DRAFT', deadlineState: 'NEAR' };
  assert.deepEqual(eduAlertRows([{ ...doc, unreleased: true }, { ...doc, releasedView: true }]), []);
});

test('trang chủ ẩn cảnh báo MT chưa xếp, giữ mục thiếu khác và trạng thái hoàn tất', () => {
  assert.equal(progressText({ unplacedCount: 1, missing: [{}] }), 'Thiếu 1 mục');
  assert.equal(progressText({ unplacedCount: 5 }), '');
  assert.equal(progressText({ unplacedCount: 0 }), 'Đã xếp đủ MT chủ đề');
  assert.equal(progressText({}), '');
});

test('phân biệt kế hoạch năm và tổ, bỏ bản bị thay thế', () => {
  const p = { status: 'DRAFT', timeLock: { deadlineState: 'OVERDUE' } };
  const rows = planAlerts([{ ...p, id: 1, planLevel: 'SCHOOL_YEAR' }, { ...p, id: 2, planLevel: 'TEAM' }, { ...p, superseded: true }]);
  assert.deepEqual(rows.map((r) => r.to), ['/education/school-year-plans/1', '/education/goals/2']);
  assert.equal(rows[0].rank, 0);
});

test('HT, PHT, tổ trưởng đều tách bốn nhóm duyệt, giáo viên không có nhóm duyệt', async () => {
  const { APPROVAL_TYPES_BY_ROLE: roles } = await import('@/models/dashboard/dashboardConstants');
  for (const role of ['PRINCIPAL', 'VICE_PRINCIPAL', 'TEAM_LEADER']) {
    assert.deepEqual(roles[role].slice(0, 4), ['YEAR_PLAN', 'TEAM_PLAN', 'THEME_PLAN', 'LESSON_PLAN']);
  }
  assert.equal(roles.TEACHER, undefined);
});
