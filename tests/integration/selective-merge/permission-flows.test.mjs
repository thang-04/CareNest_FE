import assert from 'node:assert/strict';
import { test } from 'node:test';

const { groupByFlow, flowCheckState, flowCount, toggleFlow, permissionTableRows } = await import('@/utils/account/permissionMatrix');
const { accountDutyTags } = await import('@/utils/account/accountPermissions');

// Mẫu catalog: bán trú 3 mã độc lập + nhân sự có quan hệ cần-có
const catalog = [
  { code: 'NUTRITION_MANAGE', module: 'meals', action: 'MANAGE', requires: [] },
  { code: 'STOCK_MANAGE', module: 'meals', action: 'MANAGE', requires: [] },
  { code: 'MENU_MANAGE', module: 'meals', action: 'MANAGE', requires: [] },
  { code: 'STAFF_ACCOUNT_VIEW', module: 'account', feature: 'staff', action: 'VIEW', requires: [] },
  { code: 'ACCOUNT_MANAGE', module: 'account', feature: 'staff', action: 'MANAGE', requires: ['STAFF_ACCOUNT_VIEW'] },
].map((permission) => ({
  ...permission,
  feature:
    permission.feature || { NUTRITION_MANAGE: 'meal-catalog', STOCK_MANAGE: 'meal-stock', MENU_MANAGE: 'meal-menu' }[permission.code],
}));
const all = () => true;

test('groupByFlow gom các nhóm bán trú vào một luồng lớn, giữ thứ tự', () => {
  const flows = groupByFlow(permissionTableRows(catalog));
  assert.deepEqual(
    flows.map((flow) => flow.key),
    ['meals', 'staff'],
  );
  const meals = flows[0];
  assert.equal(meals.label, 'Bán trú');
  assert.equal(meals.groups.length, 3);
  assert.deepEqual(meals.codes, ['NUTRITION_MANAGE', 'STOCK_MANAGE', 'MENU_MANAGE']);
});

test('flowCount đếm việc đang có trên tổng việc của luồng', () => {
  const codes = ['NUTRITION_MANAGE', 'STOCK_MANAGE', 'MENU_MANAGE'];
  assert.deepEqual(flowCount(codes, ['STOCK_MANAGE', 'ACCOUNT_MANAGE']), { on: 1, total: 3 });
  assert.deepEqual(flowCount(codes, []), { on: 0, total: 3 });
  assert.deepEqual(flowCount(codes, codes), { on: 3, total: 3 });
});

test('flowCheckState: đủ, một phần, không, và null khi không chỉnh được mã nào', () => {
  const codes = ['NUTRITION_MANAGE', 'STOCK_MANAGE', 'MENU_MANAGE'];
  assert.equal(flowCheckState(codes, codes, all), 'all');
  assert.equal(flowCheckState(codes, ['STOCK_MANAGE'], all), 'some');
  assert.equal(flowCheckState(codes, [], all), 'none');
  assert.equal(
    flowCheckState(codes, codes, () => false),
    null,
  );
  // Chỉ đếm mã chỉnh được: mã cố định không làm ô tổng "một phần"
  assert.equal(
    flowCheckState(codes, ['STOCK_MANAGE'], (code) => code === 'STOCK_MANAGE'),
    'all',
  );
});

test('toggleFlow tick cả luồng thì mọi việc nhỏ ăn theo; bỏ tick thì bỏ hết', () => {
  const codes = ['NUTRITION_MANAGE', 'STOCK_MANAGE', 'MENU_MANAGE'];
  const on = toggleFlow(catalog, [], codes, true, all);
  assert.deepEqual(on.codes, ['MENU_MANAGE', 'NUTRITION_MANAGE', 'STOCK_MANAGE']);
  assert.equal(on.added.length, 3);
  const off = toggleFlow(catalog, on.codes, codes, false, all);
  assert.deepEqual(off.codes, []);
  assert.equal(off.removed.length, 3);
});

test('toggleFlow chỉ đổi mã chỉnh được và giữ quan hệ cần-có của catalog', () => {
  const staffCodes = ['STAFF_ACCOUNT_VIEW', 'ACCOUNT_MANAGE'];
  const on = toggleFlow(catalog, [], staffCodes, true, all);
  assert.deepEqual(on.codes, ['ACCOUNT_MANAGE', 'STAFF_ACCOUNT_VIEW']);
  const onlyManage = toggleFlow(catalog, ['NUTRITION_MANAGE'], staffCodes, true, (code) => code !== 'ACCOUNT_MANAGE');
  assert.ok(onlyManage.codes.includes('STAFF_ACCOUNT_VIEW'));
  assert.ok(!onlyManage.codes.includes('ACCOUNT_MANAGE'));
  assert.ok(onlyManage.codes.includes('NUTRITION_MANAGE'), 'mã ngoài luồng giữ nguyên');
});

// Nhãn ở tài khoản PHT theo cùng quy tắc đủ bộ của màn Phân công PHT (vpPresetsOf); có lẻ vài mã chưa là được giao
const VP_MEALS = ['MENU_MANAGE', 'NUTRITION_MANAGE', 'MEAL_COUNT_CONFIRM', 'STOCK_MANAGE', 'FOOD_SAFETY_APPROVE'];
const VP_CHILDREN = ['CHILD_ENROLL', 'CHILD_PROFILE_EDIT', 'CHILD_PLACEMENT', 'PARENT_ACCOUNT_MANAGE'];

test('accountDutyTags: tag dinh dưỡng chỉ khi PHT được giao đủ 5 việc bán trú và đã thu hồi chuyên môn', () => {
  assert.deepEqual(accountDutyTags({ role: 'VICE_PRINCIPAL', bePermissions: VP_MEALS }), [
    { key: 'nutrition', label: 'Phụ trách dinh dưỡng', short: 'Dinh dưỡng' },
  ]);
  assert.deepEqual(accountDutyTags({ role: 'VICE_PRINCIPAL', bePermissions: ['NUTRITION_MANAGE'] }), []);
  assert.deepEqual(accountDutyTags({ role: 'VICE_PRINCIPAL', bePermissions: [...VP_MEALS, 'EDU_ACADEMIC_DUTY'] }), []);
  assert.deepEqual(accountDutyTags({ role: 'PRINCIPAL', bePermissions: VP_MEALS }), []);
  assert.deepEqual(accountDutyTags({ role: 'VICE_PRINCIPAL' }), [], 'mock không có bePermissions');
  assert.deepEqual(accountDutyTags(null), []);
});

test('accountDutyTags: EDU_ACADEMIC_DUTY mặc định (EDU-108) chưa là được giao chuyên môn; đủ bộ mới mang nhãn', () => {
  assert.deepEqual(accountDutyTags({ role: 'VICE_PRINCIPAL', bePermissions: ['EDU_ACADEMIC_DUTY', 'STOCK_MANAGE'] }), []);
  assert.deepEqual(
    accountDutyTags({ role: 'VICE_PRINCIPAL', bePermissions: [...VP_CHILDREN, 'EDU_ACADEMIC_DUTY', 'EDU_PLAN_CONFIG'] }).map(
      (t) => t.short,
    ),
    ['Chuyên môn'],
  );
});
