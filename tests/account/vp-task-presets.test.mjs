import assert from 'node:assert/strict';
import { test } from 'node:test';

const { VP_TASK_AREAS, VP_TASK_PRESETS } = await import('@/models/account/vpTaskAreas');
const { applyVpPreset, vpAreasView, vpDraftOf, vpOverridesFromDraft, vpPresetsOf } = await import('@/utils/account/vpTasks');

test('Tiền 24/11/2026: mảng Kế hoạch giáo dục chỉ còn "Phụ trách chuyên môn" và cấu hình, không bật/tắt từng mã soạn/duyệt', () => {
  const education = VP_TASK_AREAS.find((a) => a.key === 'education');
  assert.equal(education.label, 'Kế hoạch giáo dục');
  assert.deepEqual(
    education.tasks.map((t) => t.code),
    ['EDU_ACADEMIC_DUTY', 'EDU_PLAN_CONFIG'],
  );
  assert.equal(education.note, undefined);
});

test('FR3.3: preset chuyên môn có mảng education; preset dinh dưỡng đưa education về chỉ xem', () => {
  const preset = (key) => VP_TASK_PRESETS.find((p) => p.key === key);
  assert.deepEqual(preset('academic').areas, ['children', 'education']);
  assert.ok(!preset('nutrition').areas.includes('education'));
  assert.deepEqual(preset('nutrition').offAreas, ['education']);
});

// Danh sách việc của một PHT như BE trả: 8 mã soạn/duyệt vẫn trong configurablePermissions nhưng không giao được theo người
const items = [
  { code: 'MENU_MANAGE', roleOn: false, on: false },
  { code: 'EDU_ACADEMIC_DUTY', roleOn: true, on: true },
  { code: 'EDU_PLAN_CONFIG', roleOn: false, on: false },
  { code: 'EDU_THEME_PLAN_APPROVE', roleOn: true, on: true },
];

test('PHT dinh dưỡng ⇒ REVOKE EDU_ACADEMIC_DUTY; 8 mã soạn/duyệt không hiện, không gửi (BE 1120)', () => {
  assert.ok(
    !vpAreasView(items)
      .flatMap((a) => a.tasks)
      .some((t) => t.code === 'EDU_THEME_PLAN_APPROVE'),
  );
  const draft = applyVpPreset(vpDraftOf(items), 'nutrition', items);
  assert.deepEqual(vpOverridesFromDraft(items, draft), [
    { permission: 'MENU_MANAGE', effect: 'GRANT' },
    { permission: 'EDU_ACADEMIC_DUTY', effect: 'REVOKE' },
  ]);
  assert.equal(vpPresetsOf(items, draft).find((p) => p.key === 'nutrition').applied, true);
});

test('PHT chuyên môn (mặc định) ⇒ không có ngoại lệ cho EDU_ACADEMIC_DUTY; bật lại sau dinh dưỡng thì bỏ REVOKE', () => {
  assert.deepEqual(vpOverridesFromDraft(items, vpDraftOf(items)), []);
  const nutrition = [{ ...items[1], on: false, effect: 'REVOKE' }];
  const back = applyVpPreset(vpDraftOf(nutrition), 'academic', nutrition);
  assert.deepEqual(vpOverridesFromDraft(nutrition, back), []);
});

const { accountDutyTags } = await import('@/utils/account/accountPermissions');
const { ROLES } = await import('@/models/User');

// Mã quyền hiệu lực BE trả ở /accounts/me: PHT mặc định có suất, kho, kiểm thực, hồ sơ trẻ ở cơ sở mình và EDU_ACADEMIC_DUTY
const VP_DEFAULT = [
  'MEAL_COUNT_CONFIRM',
  'STOCK_MANAGE',
  'FOOD_SAFETY_APPROVE',
  'CHILD_ENROLL',
  'CHILD_PROFILE_EDIT',
  'CHILD_PLACEMENT',
  'PARENT_ACCOUNT_MANAGE',
  'EDU_ACADEMIC_DUTY',
];
const dutyKeys = (codes) => accountDutyTags({ role: ROLES.VICE_PRINCIPAL, bePermissions: codes }).map((tag) => tag.key);

test('Tài khoản PHT hiện mảng phụ trách theo cùng quy tắc đủ bộ của màn Phân công PHT', () => {
  // Chưa giao: có lẻ NUTRITION_MANAGE, MENU_MANAGE và EDU_ACADEMIC_DUTY mặc định vẫn là chưa giao, như màn Hiệu trưởng
  assert.deepEqual(dutyKeys(VP_DEFAULT), []);
  assert.deepEqual(dutyKeys([...VP_DEFAULT, 'NUTRITION_MANAGE', 'MENU_MANAGE']), []);
  // Dinh dưỡng: đủ 5 việc bán trú và đã thu hồi chuyên môn
  const nutrition = [...VP_DEFAULT.filter((code) => code !== 'EDU_ACADEMIC_DUTY'), 'NUTRITION_MANAGE', 'MENU_MANAGE'];
  assert.deepEqual(dutyKeys(nutrition), ['nutrition']);
  // Chuyên môn: đủ hồ sơ trẻ, phụ trách chuyên môn và cấu hình kế hoạch giáo dục
  assert.deepEqual(dutyKeys([...VP_DEFAULT, 'EDU_PLAN_CONFIG']), ['academic']);
});

test('Nhãn ở tài khoản PHT khớp nhãn màn Hiệu trưởng suy từ cùng bộ việc', () => {
  const codes = [...VP_DEFAULT, 'EDU_PLAN_CONFIG'];
  const sameItems = VP_TASK_AREAS.flatMap((area) => area.tasks.map((task) => ({ code: task.code, on: codes.includes(task.code) })));
  const principalView = vpPresetsOf(sameItems)
    .filter((preset) => preset.applied)
    .map((preset) => preset.key);
  assert.deepEqual(dutyKeys(codes), principalView);
  assert.deepEqual(accountDutyTags({ role: ROLES.TEACHER, bePermissions: codes }), []);
});
