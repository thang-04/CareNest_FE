import assert from 'node:assert/strict';
import { beforeEach, test } from 'node:test';

// Mock DB đọc/ghi localStorage và phát sự kiện trên window: dựng bản giả trước khi nạp module
const values = new Map();
globalThis.localStorage = {
  getItem: (k) => values.get(k) ?? null,
  setItem: (k, v) => values.set(k, String(v)),
  removeItem: (k) => values.delete(k),
  clear: () => values.clear(),
};
globalThis.window = new EventTarget();

const { validateNutritionSetup } = await import('@/utils/menu-planning/menuPlanningValidation');
const { menuPlanningMockRepository: repo } = await import('@/services/menu-planning/mock/menuPlanningMockRepository');
const { addDays } = await import('@/models/menu-planning/menuPlanningConstants');
const { todayInput } = await import('@/utils/format');
const { changedSetupGroups, setupErrorSummary, toSetupForm, toSetupPayload } = await import('@/utils/menu-planning/nutritionSetup');

const VP = { id: 'u_lan', role: 'VICE_PRINCIPAL' };
const HT = { id: 'u_hung', role: 'PRINCIPAL' };
const TODAY = todayInput();
const group = (over = {}) => ({
  ageGroupId: 'ag-4',
  enabled: true,
  price: '30000',
  meals: [
    { code: 'LUNCH', name: 'Bữa trưa', countAs: 'LUNCH' },
    { code: 'AFTERNOON', name: 'Bữa chiều', countAs: 'AFTERNOON' },
  ],
  norms: { kcal: ['615', '726'], protein: ['13', '20'], lipid: ['25', '35'], glucid: ['52', '60'] },
  ...over,
});

beforeEach(() => values.clear());

test('kiểm tra nhập: khoảng ngược, ngày đã qua, giá ngày, tên trống, bỏ bữa gốc, bữa thêm thiếu bữa tính suất', () => {
  const e = validateNutritionSetup(
    {
      effectiveFrom: addDays(TODAY, -1),
      groups: [
        group({ dailyKcal: ['800', '700'] }),
        group({
          ageGroupId: 'ag-3',
          price: '0',
          meals: [
            { code: 'LUNCH', name: '', countAs: 'LUNCH' },
            { code: '', name: 'Phụ', countAs: 'X' },
          ],
        }),
      ],
    },
    TODAY,
  );
  assert.match(e.effectiveFrom, /hôm nay/);
  assert.ok(e['ag-4.dailyKcal'], 'nhu cầu cả ngày: tối thiểu lớn hơn tối đa');
  assert.ok(!('ag-4.norms.kcal' in e), 'năng lượng khuyến nghị do BE đặt nên không kiểm ở FE');
  assert.ok(e['ag-3.meals'], 'thiếu bữa chiều gốc');
  assert.ok(e['ag-3.meals.0.name']);
  assert.ok(e['ag-3.price'], 'giá ngày phải lớn hơn 0');
  assert.ok(e['ag-3.meals.1.countAs']);
});

test('dữ liệu hợp lệ không có lỗi', () => {
  assert.deepEqual(validateNutritionSetup({ effectiveFrom: TODAY, groups: [group()] }, TODAY), {});
});

test('nhóm đang tắt chưa có giá không chặn lưu các nhóm khác', () => {
  const off = group({ ageGroupId: 'ag-1', enabled: false, price: '', meals: [], norms: {} });
  assert.deepEqual(validateNutritionSetup({ effectiveFrom: TODAY, groups: [off, group()] }, TODAY), {});
  // Bật lại thì phải nhập giá như thường
  const on = validateNutritionSetup({ effectiveFrom: TODAY, groups: [{ ...off, enabled: true }] }, TODAY);
  assert.ok(on['ag-1.price']);
});

test('căn cứ: chưa sửa ô chung thì mỗi nhóm giữ căn cứ riêng; sửa thì áp cho mọi nhóm', () => {
  const form = {
    effectiveFrom: TODAY,
    reason: '',
    basis: 'Nhà trẻ 600–770 kcal',
    groups: [group({ ageGroupId: 'ag-1', basis: 'Nhà trẻ 600–770 kcal' }), group({ ageGroupId: 'ag-4', basis: 'Mẫu giáo 615–726 kcal' })],
  };
  const kept = toSetupPayload(form, 'Nhà trẻ 600–770 kcal');
  assert.deepEqual(
    kept.groups.map((g) => g.basis),
    ['Nhà trẻ 600–770 kcal', 'Mẫu giáo 615–726 kcal'],
  );
  const edited = toSetupPayload({ ...form, basis: ' TT 28/2016 ' }, 'Nhà trẻ 600–770 kcal');
  assert.deepEqual(
    edited.groups.map((g) => g.basis),
    ['TT 28/2016', 'TT 28/2016'],
  );
});

test('nhu cầu năng lượng cả ngày: đủ hai đầu, tối thiểu ≤ tối đa, chỉ báo tại ô dailyKcal', () => {
  const check = (dailyKcal) => validateNutritionSetup({ effectiveFrom: TODAY, groups: [group({ dailyKcal })] }, TODAY);

  assert.equal(check(['1300', '1200'])['ag-4.dailyKcal'], 'Số đầu phải nhỏ hơn hoặc bằng số sau.');
  assert.equal(check(['1200', ''])['ag-4.dailyKcal'], 'Nhập đủ tối thiểu và tối đa.');
  assert.deepEqual(check(['1200', '1300']), {});
  assert.deepEqual(check(['', '']), {});
});

test('đổi giá từ ngày mai: tạo mức giá mới, đóng mức cũ hôm nay, định mức áp dụng ngay', async () => {
  const setups = await repo.listNutritionSetups(VP);
  const form = toSetupForm(setups, TODAY);
  const tomorrow = addDays(TODAY, 1);
  const ag4 = form.groups.find((g) => g.ageGroupId === 'ag-4');
  ag4.price = '35000';
  ag4.meals.push({ code: '', name: 'Bữa phụ chiều', countAs: 'AFTERNOON' });
  ag4.norms.kcal = ['620', '730'];
  await repo.saveNutritionSetups(toSetupPayload({ ...form, effectiveFrom: tomorrow }), VP);

  const after = (await repo.listNutritionSetups(VP)).find((s) => s.ageGroupId === 'ag-4');
  const [next, prev] = after.prices;
  assert.equal(next.price, 35000);
  assert.equal(next.effectiveFrom, tomorrow);
  assert.equal(prev.effectiveTo, TODAY);
  assert.equal(after.meals.length, 3);
  assert.ok(after.meals[2].code, 'bữa thêm có mã');
  assert.equal(after.meals[2].countAs, 'AFTERNOON');
  const catalog = await repo.getCatalog(VP);
  assert.deepEqual(catalog.norms['ag-4'].kcal, [620, 730]);
  // Nhóm không đổi giá thì không sinh mức giá mới
  assert.equal(catalog.mealPrices.filter((p) => p.ageGroupId === 'ag-3').length, 2);
});

test('sửa lại giá đã áp dụng từ hôm nay phải có lý do', async () => {
  const form = toSetupForm(await repo.listNutritionSetups(VP), TODAY);
  form.groups[0].price = '33000';
  await repo.saveNutritionSetups(toSetupPayload(form), VP);
  form.groups[0].price = '33500';
  await assert.rejects(repo.saveNutritionSetups(toSetupPayload(form), VP), (e) => e.status === 422 && !!e.details.reason);
  await repo.saveNutritionSetups(toSetupPayload({ ...form, reason: 'Giá chợ tăng' }), VP);
  const ag = (await repo.listNutritionSetups(VP)).find((s) => s.ageGroupId === form.groups[0].ageGroupId);
  assert.equal(ag.prices[0].price, 33500);
});

test('HT xem và lưu được thiết lập nhóm tuổi; giáo viên không lưu được', async () => {
  const setups = await repo.listNutritionSetups(HT);
  assert.equal(setups.length, 4);
  // Số trẻ đang học của từng nhóm (để hiển thị), là số không âm
  assert.ok(setups.every((x) => Number.isInteger(x.childCount) && x.childCount >= 0));
  const payload = toSetupPayload(toSetupForm(setups, TODAY));
  await assert.doesNotReject(repo.saveNutritionSetups(payload, HT));
  await assert.rejects(repo.saveNutritionSetups(payload, { id: 'u_teacher', role: 'TEACHER' }), (e) => e.status === 403);
});

test('bảng Tổng quan đánh dấu đúng nhóm có thay đổi chưa lưu, kể cả chỉ đổi trạng thái áp dụng', async () => {
  const setups = await repo.listNutritionSetups(VP);
  const baseline = toSetupForm(setups, TODAY);
  const form = structuredClone(baseline);
  assert.equal(changedSetupGroups(form, baseline).size, 0);
  form.groups[0].dailyKcal = ['600', '651'];
  form.groups[1].enabled = !form.groups[1].enabled;
  assert.deepEqual([...changedSetupGroups(form, baseline)], [form.groups[0].ageGroupId, form.groups[1].ageGroupId]);
});

test('thông báo chặn lưu nêu tên nhóm và ô thiếu, bỏ lỗi không thuộc nhóm', () => {
  const groups = [{ ageGroupId: 'ag-1' }, { ageGroupId: 'ag-2' }, { ageGroupId: 'ag-3' }];
  const names = { 'ag-1': '3–12 tháng', 'ag-2': '13–24 tháng', 'ag-3': 'MG 3–4' };
  const keys = ['ag-1.price', 'ag-2.price', 'ag-2.norms.kcal', 'ag-2.meals.0.name', 'effectiveFrom'];
  assert.equal(
    setupErrorSummary(keys, groups, (id) => names[id]),
    '3–12 tháng: giá suất ăn; 13–24 tháng: giá suất ăn, khoảng định mức, bữa ăn',
  );
  assert.equal(
    setupErrorSummary(['reason'], groups, (id) => names[id]),
    '',
  );
});

test('thông báo chặn lưu nêu lý do cơ cấu P:L:G sai, không gọi là còn thiếu', () => {
  const groups = [{ ageGroupId: 'ag-1' }];
  const errors = { 'ag-1.applied': 'Tổng là 140%, cần đúng 100%.', 'ag-1.price': 'Nhập giá suất ăn.' };
  assert.equal(
    setupErrorSummary(Object.keys(errors), groups, () => 'Nhà trẻ', errors),
    'Nhà trẻ: cơ cấu P:L:G (tổng là 140%, cần đúng 100%), giá suất ăn',
  );
});
