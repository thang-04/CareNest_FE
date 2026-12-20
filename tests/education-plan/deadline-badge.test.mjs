import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BLOCKED_TEXT,
  canEditDossierWeek,
  dayKeyOf,
  deadlineLabel,
  dossierKey,
  hasOpenDossierExtension,
  isOverdueDoc,
  semesterKey,
} from '../../src/models/education-plan/deadline.mjs';

// BE spec 003 FR-006: nhãn hạn hiển thị đúng trạng thái BE tính (không tự tính ở FE)
test('nhãn theo deadlineState', () => {
  const base = { deadline: '2026-11-16', daysLeft: 5 };
  assert.deepEqual(deadlineLabel({ ...base, deadlineState: 'NEAR' }), { tone: 'orange', label: 'Hạn: 16/11 · Còn 5 ngày' });
  assert.equal(deadlineLabel({ ...base, deadlineState: 'OVERDUE' }).tone, 'red');
  assert.equal(deadlineLabel({ ...base, deadlineState: 'ON_TIME' }).label, 'Hạn: Đúng hạn');
  assert.equal(deadlineLabel({ ...base, deadlineState: 'NORMAL' }).label, 'Hạn: 16/11');
});

// EDU-109: ban hành sau hạn không hiện nhãn hạn (bỏ "Ban hành trễ")
test('ban hành sau hạn: không nhãn', () => {
  const base = { deadline: '2026-11-16' };
  assert.equal(deadlineLabel({ ...base, deadlineState: 'LATE' }), null);
  assert.equal(deadlineLabel({ ...base, deadlineState: 'ISSUED' }), null);
});

test('mở hạn: nhãn dùng hạn mới', () => {
  assert.equal(
    deadlineLabel({ deadline: '2026-11-16', extendedTo: '2026-11-20', daysLeft: 2, deadlineState: 'NEAR' }).label,
    'Hạn: 20/11 · Còn 2 ngày',
  );
});

test('năm chưa cấu hình học kỳ: không có nhãn hạn', () => {
  assert.equal(deadlineLabel({ deadline: null, deadlineState: 'NORMAL' }), null);
  assert.equal(deadlineLabel(null), null);
});

test('khóa gốc và giáo án ngày khớp BE', () => {
  assert.equal(semesterKey('22', '353', 1), 'sp_22_353_1');
  assert.equal(dossierKey('22', '730'), 'ds_22_730');
  assert.equal(dayKeyOf('wp_22_2026-09-07_356'), 'dd_22_2026-09-07_356');
  // Spec 005 FR-021: chỉ Hiệu trưởng mở hạn
  assert.equal(BLOCKED_TEXT.DEADLINE_PASSED, 'Kế hoạch đã quá hạn. Cần Hiệu trưởng mở hạn để gửi duyệt.');
});

// EDU-109: khóa đúng ngày hạn, không còn ngày ân hạn (graceTo bị bỏ qua)
test('nhãn cũ chuyển Quá hạn đúng ngày hạn', () => {
  const saved = { deadline: '2026-11-19', deadlineState: 'NEAR', daysLeft: 1 };
  assert.equal(deadlineLabel(saved, '2026-11-19').label, 'Hạn: Quá hạn (19/11)');
  assert.equal(deadlineLabel({ ...saved, graceTo: '2026-11-22' }, '2026-11-20').label, 'Hạn: Quá hạn (19/11)');
  assert.equal(deadlineLabel({ ...saved, deadlineState: 'ON_TIME' }, '2026-11-20').label, 'Hạn: Đúng hạn');
});

test('isOverdueDoc: chưa ban hành và quá hạn, kể cả Chờ duyệt', () => {
  assert.equal(isOverdueDoc({ status: 'DRAFT', deadlineState: 'OVERDUE' }), true);
  assert.equal(isOverdueDoc({ status: 'REVIEW', deadlineState: 'OVERDUE' }), true);
  assert.equal(isOverdueDoc({ status: 'PENDING_VP', timeLock: { deadlineState: 'OVERDUE' } }), true);
  assert.equal(isOverdueDoc({ status: 'REVIEW', reviewDeadline: { locked: true } }), true);
  assert.equal(isOverdueDoc({ status: 'APPROVED', deadlineState: 'OVERDUE' }), false);
  assert.equal(isOverdueDoc({ status: 'REVIEW', deadlineState: 'NEAR' }), false);
  assert.equal(isOverdueDoc(undefined), false);
});

test('mọi trang dùng nhãn ngắn với hạn mở gần nhất, kể cả khi thiếu số ngày', () => {
  const doc = { deadline: '2026-09-01', extendedTo: '2026-12-21', deadlineState: 'NEAR', daysLeft: 2 };
  assert.deepEqual(deadlineLabel(doc, '2026-12-19'), { tone: 'orange', label: 'Hạn: 21/12 · Còn 2 ngày' });
  assert.equal(deadlineLabel({ ...doc, daysLeft: null }, '2026-12-19').label, 'Hạn: 21/12 · Gần đến hạn');
  assert.equal(deadlineLabel(doc, '2026-12-21').tone, 'red');
});

test('EDU-79/111: tuần và nhánh đã bắt đầu chỉ mở lại trước hạn mới của hồ sơ ngày', () => {
  const start = '2026-12-14';
  const today = '2026-12-20';
  const draft = { status: 'DRAFT', deadline: start };
  const opened = { ...draft, extendedTo: '2026-12-21' };
  assert.equal(canEditDossierWeek(draft, start, '2026-12-13'), true);
  assert.equal(canEditDossierWeek(draft, start, start), false);
  assert.equal(hasOpenDossierExtension(draft, today), false);
  for (const status of ['DRAFT', 'REJECTED']) {
    const dossier = { ...opened, status };
    assert.equal(canEditDossierWeek(dossier, start, today), true);
    assert.equal(hasOpenDossierExtension(dossier, start), true);
    assert.equal(canEditDossierWeek(dossier, start, opened.extendedTo), false);
    assert.equal(hasOpenDossierExtension(dossier, opened.extendedTo), false);
  }
  for (const status of ['REVIEW', 'APPROVED']) {
    assert.equal(canEditDossierWeek({ ...draft, status }, start, '2026-12-13'), false);
    assert.equal(canEditDossierWeek({ ...opened, status }, start, today), false);
    assert.equal(hasOpenDossierExtension({ ...opened, status }, today), false);
  }
  assert.equal(canEditDossierWeek({ ...opened, blockedReason: 'SEMESTER_NOT_RELEASED' }, start, today), false);
  assert.equal(canEditDossierWeek(null, start, today), false);
});
