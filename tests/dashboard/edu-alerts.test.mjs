import assert from 'node:assert/strict';
import { test } from 'node:test';
import { eduAlertRows } from '@/models/education-plan/dashboardAlerts.mjs';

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
