import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// CHD-12: header chọn năm sắp diễn ra chưa tới ngày mở chuẩn bị ⇒ màn trẻ, sức khỏe, đón trẻ chỉ xem.
const read = (f) => readFileSync(f, 'utf8');

// Tiếp nhận và nhập Excel chọn năm học riêng, không khóa theo header (G94-180/CHD-14, user chốt 2026-11-22)
const CHILD_PAGES = ['ChildrenListPage', 'ChildProfilePage', 'EditChildPage', 'ClassPlacementPage', 'ParentActivationPage'];

test('màn trẻ: có yearLocked và banner YearLockedNotice', () => {
  for (const name of CHILD_PAGES) {
    const src = read(`src/pages/children/${name}.jsx`);
    assert.match(src, /yearLocked/, `${name} thiếu yearLocked`);
    if (name === 'ClassPlacementPage') continue; // dùng khối yearReadOnly || yearLocked
    assert.match(src, /YearLockedNotice/, `${name} thiếu YearLockedNotice`);
  }
});

test('xếp lớp: khối chỉ xem gộp yearReadOnly || yearLocked kèm banner', () => {
  for (const name of ['ClassPlacementPage']) {
    const src = read(`src/pages/children/${name}.jsx`);
    assert.match(src, /yearReadOnly \|\| yearLocked/, `${name} thiếu yearReadOnly || yearLocked`);
    assert.match(src, /YearLockedNotice/, `${name} thiếu YearLockedNotice`);
  }
});

test('G94-180/CHD-14: tiếp nhận, nhập Excel không khóa theo năm ở header; chọn năm và ngày bắt đầu đi học riêng', () => {
  for (const file of [
    'src/pages/children/EnrollChildPage.jsx',
    'src/components/children/ImportChildrenModal.jsx',
    'src/pages/children/ImportChildrenPage.jsx',
  ]) {
    assert.doesNotMatch(read(file), /yearReadOnly \|\| yearLocked/, file);
  }
  for (const file of ['src/pages/children/EnrollChildPage.jsx', 'src/components/children/ImportChildrenModal.jsx']) {
    assert.match(read(file), /<IntakeStartFields/, file);
  }
});

const HEALTH_PAGES = [
  'ChildHealthRecordPage',
  'HealthDeclarationPage',
  'HealthCheckListPage',
  'HealthCheckDetailPage',
  'HealthCheckFormPage',
  'HealthExamFormPage',
  'HealthMeasurementFormPage',
  'HealthTrendPage',
];

test('màn sức khỏe: có yearLocked và banner YearLockedNotice', () => {
  for (const name of HEALTH_PAGES) {
    const src = read(`src/pages/children/${name}.jsx`);
    assert.match(src, /yearLocked/, `${name} thiếu yearLocked`);
    assert.match(src, /YearLockedNotice/, `${name} thiếu YearLockedNotice`);
  }
});

test('danh sách nhập số đo, kết quả khám theo lớp: có yearLocked', () => {
  for (const name of ['HealthCheckClassRoster', 'MeasurementRoundRoster']) {
    assert.match(read(`src/components/children/${name}.jsx`), /yearLocked/, `${name} thiếu yearLocked`);
  }
});

test('đón trẻ: chỉ xem khi năm bị khóa, dùng lockedYearMessage và không phụ thuộc module children', () => {
  const src = read('src/pages/pickup/PickupListPage.jsx');
  assert.match(src, /yearLocked/);
  assert.match(src, /lockedYearMessage\(lockedYear\)/);
  assert.match(src, /Chuyển sang năm học \{activeYear\.label\}/);
  assert.doesNotMatch(src, /@\/components\/children/);
});

// Kiểm tra biểu thức chặn thật sự, không chỉ có mặt từ khóa (comment/import cũng khớp từ khóa)
test('hồ sơ trẻ: mọi nút ghi (xếp lớp, sửa, kích hoạt PH, nhập số đo) chặn bằng !yearLocked &&', () => {
  const src = read('src/pages/children/ChildProfilePage.jsx');
  for (const guard of [
    'canPlaceChild(child, user)',
    // Nút Sửa hồ sơ / Đề xuất sửa hồ sơ (BE:CHD-11, G94-378) — gộp dev 19/11
    'canOpenChildEdit(child, user)',
    'canActivateParent(child, user)',
    'canRecordMeasurement(child, user, cls)',
  ]) {
    assert.ok(
      src.includes(`!yearLocked && ${guard}`) || src.includes(`!yearLocked && !child.plannedAdmission && ${guard}`),
      `thiếu chặn yearLocked cho ${guard}`,
    );
  }
});

test('danh sách trẻ: nhập Excel và thao tác ghi chặn bằng !yearLocked; năm chưa mở chuẩn bị chỉ còn Hủy nhập học', () => {
  const src = read('src/pages/children/ChildrenListPage.jsx');
  assert.match(src, /const canImport = canEnrollChild\(user\) && !yearLocked;/);
  // user chốt 2026-12-18: cột thao tác giữ ở năm sắp diễn ra chưa mở chuẩn bị, chỉ cho Hủy nhập học
  assert.match(src, /const showActions = !isTeacherRole\(user\) && \(!yearLocked \|\| !!prepLocked\);/);
  assert.match(src, /!yearLocked && canEditChild\(c, user\)/);
  assert.match(src, /!yearLocked &&\s*!canCancelAdmission\(c, user\) &&\s*canWithdrawChild\(c, user\)/);
  assert.match(src, /\{!yearLocked && remindsPlacement &&/);
});

test('sổ sức khỏe và danh sách nhập theo lớp: canRecord/canEdit gồm !yearLocked', () => {
  const record = read('src/pages/children/ChildHealthRecordPage.jsx');
  assert.match(record, /const canRecord = !yearLocked && canRecordMeasurement\(/);
  assert.match(record, /const canEdit = !yearLocked && canEditMeasurement\(/);
  const examRoster = read('src/components/children/HealthCheckClassRoster.jsx');
  for (const result of ['NOT_RECORDED', 'IN_PROGRESS']) {
    assert.ok(
      examRoster.includes(`r.canEdit && !yearLocked && r.result === CHILD_RESULT_STATUS.${result}`),
      `thiếu khóa năm cho ${result}`,
    );
  }
  const measurementRoster = read('src/components/children/MeasurementRoundRoster.jsx');
  assert.match(measurementRoster, /const canRecord = !!roster\?\.canRecord && !yearLocked;/);
  assert.match(measurementRoster, /canRecord && r\.canEdit !== false && r\.result === CHILD_RESULT_STATUS\.NOT_RECORDED/);
  assert.match(measurementRoster, /canRecord && r\.canEdit !== false && recorded/);
});

test('danh sách đợt khám: canCreate gồm !yearLocked và gợi ý rỗng dựa trên canCreate', () => {
  const src = read('src/pages/children/HealthCheckListPage.jsx');
  assert.match(src, /const canCreate = manage && !yearLocked;/);
  assert.match(src, /canCreate\s*\?\s*'Tạo đợt khám/);
});

test('G94-180/CHD-14: tiếp nhận trẻ không return sớm theo năm ở header', () => {
  assert.doesNotMatch(read('src/pages/children/EnrollChildPage.jsx'), /if \(yearReadOnly \|\| yearLocked\)/);
});

test('đón trẻ: nút trả/gọi và hai modal đều chặn bằng !yearLocked', () => {
  const src = read('src/pages/pickup/PickupListPage.jsx');
  assert.match(src, /\{!yearLocked && isToday && r\.status === PICKUP_STATUS\.WAITING/);
  assert.match(src, /open=\{!!verifyId && !yearLocked\}/);
  assert.match(src, /open=\{!!callId && !yearLocked\}/);
  assert.match(src, /\{verifyId && !yearLocked &&\s*\(?\s*<PickupPhotoFlow/);
  assert.match(src, /\{callId && !yearLocked &&\s*\(?\s*<PickupCallFlow/);
});
