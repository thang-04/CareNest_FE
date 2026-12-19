import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beforePlanReview, placementSources, unplacedFromErrorDetails } from '@/models/education-plan/semesterPlacement.mjs';

test('lỗi 7396 của gói học kỳ: gom MT chưa được xếp theo từng chủ đề, giữ thứ tự', () => {
  const groups = unplacedFromErrorDetails([
    { themeId: 10, themeName: 'Gia đình', goalId: 1, goalNo: 1, label: 'MT1' },
    { themeId: 10, themeName: 'Gia đình', goalId: 2, goalNo: 2, label: 'MT2' },
    { themeId: 20, themeName: 'Nghề nghiệp', goalId: 5, goalNo: 5, label: 'MT5' },
  ]);
  assert.deepEqual(groups, [
    { themeId: '10', name: 'Gia đình', labels: ['MT1', 'MT2'] },
    { themeId: '20', name: 'Nghề nghiệp', labels: ['MT5'] },
  ]);
});

test('chi tiết không có chủ đề hoặc MT (lỗi thiếu phần của gói) không bị coi là MT chưa được xếp', () => {
  assert.deepEqual(unplacedFromErrorDetails([{ kind: 'week', themeId: 10, weekStart: '2026-12-14' }]), []);
  assert.deepEqual(unplacedFromErrorDetails(undefined), []);
  assert.deepEqual(unplacedFromErrorDetails([{ themeId: 3, goalId: 9, goalNo: 9 }]), [{ themeId: '3', name: '', labels: ['MT9'] }]);
});

test('kiểm bản tuần đang sửa, giữ tuần khác và MT chủ đề đã lưu', () => {
  const draft = { picks: {} };
  const source = placementSources({
    themeId: 10, weekStart: '2026-12-14', draft, docOfWeek: () => 'tuần đã lưu', docOfTheme: () => 'chủ đề đã lưu',
  });
  assert.equal(source.week('2026-12-14'), draft);
  assert.equal(source.week('2026-12-21'), 'tuần đã lưu');
  assert.equal(source.theme(10), 'chủ đề đã lưu');
});

test('kiểm tùy chỉnh MT chưa lưu đúng chủ đề, kể cả khi ID trên URL là chuỗi', () => {
  const draft = { customTicks: {} };
  const source = placementSources({
    themeId: '10', draft, docOfTheme: () => 'chủ đề đã lưu', docOfWeek: () => 'tuần đã lưu',
  });
  assert.equal(source.theme(10), draft);
  assert.equal(source.theme(20), 'chủ đề đã lưu');
  assert.equal(source.week('2026-12-14'), 'tuần đã lưu');
});

test('Gửi ngày và học kỳ chặn trước modal theo thứ tự nội dung, MT chủ đề, MT năm', () => {
  const calls = [];
  const args = { missing: { date: '2026-12-28', section: 'goc' }, unplaced: ['MT1'],
    checkYear: () => ['MT2'], report: (kind, value) => calls.push([kind, value]) };
  assert.equal(beforePlanReview('approve', false, args), true);
  assert.equal(beforePlanReview('reject', true, args), true);
  assert.equal(beforePlanReview('submit', false, args), false);
  assert.equal(beforePlanReview('approve', true, { ...args, missing: null }), false);
  assert.equal(beforePlanReview('submit', false, { ...args, missing: null, unplaced: [] }), false);
  assert.equal(beforePlanReview('submit', false, { ...args, missing: null, unplaced: [], checkYear: () => [] }), true);
  assert.deepEqual(calls, [['missing', args.missing], ['theme', ['MT1']], ['year', ['MT2']]]);
});
