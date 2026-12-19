import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = new EventTarget();

const {
  applyTemplateDay,
  dayBlockItemCount,
  dayCounts,
  dayItems,
  hasTemplateDays,
  itemsBySession,
  templateItemsForDate,
  toTemplateRequest,
  toStatisticsItems,
  weekTemplateItems,
} = await import('@/utils/menu-planning/menuTemplateGrid');
const { createMenuTemplateApi } = await import('@/services/menuTemplateApi');

const template = {
  block: 'KINDERGARTEN',
  items: [
    { session: 'LUNCH', dishId: 10, dishName: 'Cơm', dishType: 'CARB' },
    { session: 'AFTERNOON', dishId: 20, dishName: 'Sữa', dishType: 'SNACK' },
  ],
};

test('NUT-13: mẫu một ngày điền vào đúng ngày — thay món khối mẫu, giữ khối khác, ngày nghỉ không đổi', () => {
  const plan = {
    days: ['2026-11-16', '2026-11-17', '2026-11-18'].map((date, i) => ({
      date,
      off: i === 2,
      note: '',
      items: [
        { session: 'LUNCH', block: 'KINDERGARTEN', dishId: '99', dishName: 'Cũ', dishType: 'MAIN' },
        { session: 'LUNCH', block: 'NURSERY', dishId: '88', dishName: 'Cháo', dishType: 'CARB' },
      ],
    })),
  };
  assert.equal(dayBlockItemCount(plan, '2026-11-16', 'KINDERGARTEN'), 1);
  const out = applyTemplateDay(plan, '2026-11-16', template);
  assert.deepEqual(
    out.days[0].items.map((i) => `${i.block}:${i.dishId}`),
    ['NURSERY:88', 'KINDERGARTEN:10', 'KINDERGARTEN:20'],
  );
  assert.equal(out.days[1], plan.days[1], 'ngày khác giữ nguyên');
  assert.equal(applyTemplateDay(plan, '2026-11-18', template).days[2], plan.days[2], 'ngày nghỉ giữ nguyên');
});

test('mẫu ngày: gom theo bữa, body lưu và body thống kê chỉ mang bữa + món', () => {
  assert.deepEqual(Object.keys(itemsBySession(template.items)), ['LUNCH', 'AFTERNOON']);
  assert.deepEqual(toTemplateRequest({ name: ' Mẫu A ', seasonLabel: '', block: 'KINDERGARTEN', items: template.items }), {
    name: 'Mẫu A',
    seasonLabel: '',
    block: 'KINDERGARTEN',
    items: [
      { session: 'LUNCH', dishId: 10 },
      { session: 'AFTERNOON', dishId: 20 },
    ],
  });
  assert.deepEqual(toStatisticsItems(template.items)[1], { session: 'AFTERNOON', dishId: 20 });
});

test('bộ 4 tuần: lọc món theo ngày, body lưu giữ weekNo + weekday của từng món', () => {
  const items = [
    { weekNo: 1, weekday: 1, session: 'LUNCH', dishId: '10' },
    { weekNo: 1, weekday: 2, session: 'LUNCH', dishId: '11' },
    { weekNo: 2, weekday: 1, session: 'LUNCH', dishId: '12' },
  ];
  assert.equal(hasTemplateDays(items), true);
  assert.equal(hasTemplateDays(template.items), false);
  assert.deepEqual(
    dayItems(items, { weekNo: 1, weekday: 2 }).map((i) => i.dishId),
    ['11'],
  );
  assert.equal(dayItems(template.items, null).length, template.items.length, 'không chọn ngày thì giữ nguyên');
  assert.deepEqual(dayCounts(items), { '1-1': 1, '1-2': 1, '2-1': 1 });
  assert.deepEqual(toTemplateRequest({ name: 'Bộ', block: 'NURSERY', items }).items[1], {
    weekNo: 1,
    weekday: 2,
    session: 'LUNCH',
    dishId: '11',
  });
});

test('bộ 4 tuần: điền vào ngày kế hoạch lấy Tuần 1 cùng thứ, thứ chưa có món thì rỗng', () => {
  const bo = {
    block: 'KINDERGARTEN',
    items: [
      { weekNo: 1, weekday: 1, session: 'LUNCH', dishId: 10, dishName: 'A' },
      { weekNo: 1, weekday: 2, session: 'LUNCH', dishId: 11, dishName: 'B' },
      { weekNo: 2, weekday: 1, session: 'LUNCH', dishId: 12, dishName: 'C' },
    ],
  };
  // 2026-11-16 là Thứ Hai, 2026-11-17 Thứ Ba, 2026-11-18 Thứ Tư
  assert.deepEqual(
    templateItemsForDate(bo, '2026-11-16').map((i) => i.dishId),
    [10],
  );
  assert.deepEqual(
    templateItemsForDate(bo, '2026-11-17').map((i) => i.dishId),
    [11],
  );
  assert.deepEqual(templateItemsForDate(bo, '2026-11-18'), []);
  assert.equal(templateItemsForDate(template, '2026-11-16').length, template.items.length, 'mẫu một ngày giữ nguyên');
  const plan = { days: [{ date: '2026-11-17', off: false, items: [] }] };
  assert.deepEqual(
    applyTemplateDay(plan, '2026-11-17', bo).days[0].items.map((i) => i.dishId),
    ['11'],
  );
});

test('API bộ mẫu: tạo POST, sửa PUT, ngừng dùng PATCH status, lọc bỏ tham số trống', async () => {
  const calls = [];
  const client = Object.fromEntries(
    ['get', 'post', 'put', 'patch'].map((m) => [
      m,
      async (url, a) => {
        calls.push([m, url, a]);
        return m === 'get' && url === '/nutrition/menu-templates' ? [{ id: 1 }] : { id: 1, items: null };
      },
    ]),
  );
  const api = createMenuTemplateApi({ client });
  assert.deepEqual(await api.listTemplates({ block: 'NURSERY', status: '' }), [{ id: 1, sessions: [], items: [] }]);
  await api.saveTemplate(null, { name: 'A' });
  await api.saveTemplate(5, { name: 'A' });
  await api.setTemplateStatus(5, 'INACTIVE');
  assert.deepEqual(
    calls.map(([m, url, a]) => [m, url, a]),
    [
      ['get', '/nutrition/menu-templates', { params: { block: 'NURSERY' } }],
      ['post', '/nutrition/menu-templates', { name: 'A' }],
      ['put', '/nutrition/menu-templates/5', { name: 'A' }],
      ['patch', '/nutrition/menu-templates/5/status', { status: 'INACTIVE' }],
    ],
  );
});

test('loại mẫu suy từ các ngày có món; mẫu ngày điền được vào mọi thứ', async () => {
  const { templateKind, templateItemsForDate } = await import('../../src/utils/menu-planning/menuTemplateGrid.js');
  const item = (weekNo, weekday) => ({ weekNo, weekday, session: 'LUNCH', dishId: 1 });
  assert.equal(templateKind([item(1, 1)]), 'DAY');
  assert.equal(templateKind([item(1, 1), item(1, 2)]), 'WEEK');
  assert.equal(templateKind([item(1, 1), item(2, 1)]), 'MONTH');
  assert.equal(templateItemsForDate({ items: [item(1, 1)] }, '2026-11-11').length, 1);
  assert.equal(templateItemsForDate({ items: [item(1, 1), item(1, 2)] }, '2026-11-11').length, 0);
});

test('tên gợi ý của bản sao thêm hậu tố và cắt vừa 100 ký tự', async () => {
  const { copyTemplateName } = await import('../../src/utils/menu-planning/menuTemplateGrid.js');
  assert.equal(copyTemplateName('Mùa thu'), 'Mùa thu (bản sao)');
  const long = copyTemplateName('x'.repeat(100));
  assert.equal(long.length, 100);
  assert.ok(long.endsWith('(bản sao)'));
});

test('mẫu tuần/tháng điền cả tuần: đúng thứ của tuần chọn, bỏ ngày nghỉ, giữ ngày mẫu không có món và khối khác', async () => {
  const { applyTemplateWeek, templateWeekImpact, templateWeekNos } = await import('@/utils/menu-planning/menuTemplateGrid');
  const month = {
    block: 'KINDERGARTEN',
    items: [
      { weekNo: 1, weekday: 1, session: 'LUNCH', dishId: 1, dishName: 'A1' },
      { weekNo: 1, weekday: 2, session: 'LUNCH', dishId: 2, dishName: 'A2' },
      { weekNo: 2, weekday: 1, session: 'LUNCH', dishId: 3, dishName: 'B1' },
      { weekNo: 2, weekday: 3, session: 'LUNCH', dishId: 4, dishName: 'B3' },
    ],
  };
  assert.deepEqual(templateWeekNos(month), [1, 2]);
  const old = { session: 'LUNCH', block: 'KINDERGARTEN', dishId: '99', dishName: 'Cũ', dishType: '' };
  const other = { session: 'LUNCH', block: 'NURSERY', dishId: '88', dishName: 'Cháo', dishType: '' };
  // 2026-11-16 là Thứ Hai
  const plan = {
    days: ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19'].map((date, i) => ({
      date,
      off: i === 3,
      note: '',
      items: [old, other],
    })),
  };
  const out = applyTemplateWeek(plan, month, 2);
  assert.deepEqual(
    out.days[0].items.map((i) => i.dishName),
    ['Cháo', 'B1'],
  );
  assert.deepEqual(out.days[1].items, plan.days[1].items); // Thứ Ba: Tuần 2 không có món ⇒ giữ nguyên
  assert.deepEqual(
    out.days[2].items.map((i) => i.dishName),
    ['Cháo', 'B3'],
  );
  assert.deepEqual(out.days[3], plan.days[3]); // ngày nghỉ
  assert.deepEqual(templateWeekImpact(plan, month, 2, 'KINDERGARTEN'), {
    days: 2,
    replaced: 2,
    filled: [
      { date: '2026-11-16', count: 1 },
      { date: '2026-11-18', count: 1 },
    ],
  });
});

test('mẫu tuần giữ ngày người lập đã tự thêm món khi chọn chỉ điền ngày trống', async () => {
  const { applyTemplateWeek, templateWeekImpact } = await import('@/utils/menu-planning/menuTemplateGrid');
  const week = {
    block: 'KINDERGARTEN',
    items: [1, 2, 3].map((weekday) => ({ weekNo: 1, weekday, session: 'LUNCH', dishId: weekday, dishName: `M${weekday}` })),
  };
  const mine = { session: 'LUNCH', block: 'KINDERGARTEN', dishId: '77', dishName: 'Tự thêm', dishType: '' };
  const other = { session: 'LUNCH', block: 'NURSERY', dishId: '88', dishName: 'Cháo', dishType: '' };
  // Thứ Ba đã tự thêm món của khối; Thứ Hai chỉ có món khối khác ⇒ vẫn là ngày trống của khối
  const plan = {
    days: [
      { date: '2026-11-16', off: false, note: '', items: [other] },
      { date: '2026-11-17', off: false, note: '', items: [mine] },
      { date: '2026-11-18', off: false, note: '', items: [] },
    ],
  };
  const impact = templateWeekImpact(plan, week, 1, 'KINDERGARTEN');
  assert.deepEqual(impact.filled, [{ date: '2026-11-17', count: 1 }]);

  const kept = applyTemplateWeek(plan, week, 1, { keepFilled: true });
  assert.deepEqual(
    kept.days.map((d) => d.items.map((i) => i.dishName)),
    [['Cháo', 'M1'], ['Tự thêm'], ['M3']],
  );

  const replaced = applyTemplateWeek(plan, week, 1, { keepFilled: false });
  assert.deepEqual(
    replaced.days[1].items.map((i) => i.dishName),
    ['M2'],
  );
  // Mặc định (không truyền tuỳ chọn) giữ hành vi cũ: thay cả ngày đã có món
  assert.deepEqual(applyTemplateWeek(plan, week, 1), replaced);
});

test('groupTemplatesByBlock: Nhà trẻ trước Mẫu giáo, ẩn khối rỗng, khối lạ vào "Khác"', async () => {
  const { groupTemplatesByBlock } = await import('@/utils/menu-planning/menuTemplateGrid');
  const rows = [
    { id: 1, block: 'KINDERGARTEN' },
    { id: 2, block: 'NURSERY' },
    { id: 3, block: 'KINDERGARTEN' },
    { id: 4, block: 'OTHER_X' },
  ];
  assert.deepEqual(
    groupTemplatesByBlock(rows).map((g) => [g.key, g.label, g.items.map((t) => t.id)]),
    [
      ['NURSERY', 'Nhà trẻ', [2]],
      ['KINDERGARTEN', 'Mẫu giáo', [1, 3]],
      ['OTHER', 'Khác', [4]],
    ],
  );
  assert.deepEqual(
    groupTemplatesByBlock([{ id: 5, block: 'KINDERGARTEN' }]).map((g) => g.key),
    ['KINDERGARTEN'],
  );
  assert.deepEqual(groupTemplatesByBlock([]), []);
});

test('weekTemplateItems: chép món một khối Thứ Hai–Sáu thành mẫu Tuần 1, bỏ ngày nghỉ, cuối tuần, món ngừng dùng, bữa không phục vụ', () => {
  const item = (session, block, dishId) => ({ session, block, dishId: String(dishId), dishName: `Món ${dishId}`, dishType: 'MAIN' });
  // 2026-12-14 là Thứ Hai
  const week = {
    days: [
      { date: '2026-12-14', off: false, items: [item('LUNCH', 'KINDERGARTEN', 1), item('LUNCH', 'NURSERY', 2)] },
      { date: '2026-12-15', off: true, items: [item('LUNCH', 'KINDERGARTEN', 1)] },
      { date: '2026-12-16', off: false, items: [item('LUNCH', 'KINDERGARTEN', 9), item('BREAKFAST', 'KINDERGARTEN', 1)] },
      { date: '2026-12-18', off: false, items: [item('AFTERNOON', 'KINDERGARTEN', 3)] },
      { date: '2026-12-19', off: false, items: [item('LUNCH', 'KINDERGARTEN', 1)] },
    ],
  };
  const { items, skipped } = weekTemplateItems(week, 'KINDERGARTEN', {
    sessions: ['LUNCH', 'AFTERNOON'],
    activeDishIds: [1, 2, 3],
  });
  assert.deepEqual(
    items.map(({ weekNo, weekday, session, dishId }) => [weekNo, weekday, session, dishId]),
    [
      [1, 1, 'LUNCH', '1'],
      [1, 5, 'AFTERNOON', '3'],
    ],
  );
  assert.equal(items[0].dishName, 'Món 1');
  // món 9 ngừng dùng + bữa sáng khối không phục vụ; ngày nghỉ và Thứ Bảy không tính
  assert.equal(skipped, 2);
  assert.deepEqual(toTemplateRequest({ name: 'Tuần', block: 'KINDERGARTEN', items }).items[0], {
    weekNo: 1,
    weekday: 1,
    session: 'LUNCH',
    dishId: '1',
  });
});
