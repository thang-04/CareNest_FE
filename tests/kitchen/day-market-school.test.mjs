import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = new EventTarget();

const { createFreshGoodsApi } = await import('@/services/freshGoodsApi');
const { ALL_CAMPUSES } = await import('@/models/kitchen/kitchenConstants');
const { dayMarketCsvRows } = await import('@/utils/kitchen/kitchenExport');

// Shape theo BE DayMarketResponse khi bỏ campusId (DayMarketMerger): campusId null, kèm campuses[]
const beSchool = {
  campusId: null,
  date: '2026-11-30',
  status: 'READY',
  basis: 'FORECAST',
  groups: [{ ageGroupId: '2', name: 'Mẫu giáo', servings: 5, mealPrice: 30000, serviceFee: 5000, revenue: 150000, foodBudget: 125000 }],
  lines: [],
  totals: { servings: 5, revenue: 150000, foodBudget: 125000, cost: 17750, freshCost: 10250, dryCost: 7500, balance: 107250, groups: [] },
  menu: [],
  campuses: [
    {
      campusId: '1',
      name: 'Cơ sở M',
      basis: 'CONFIRMED',
      servings: 2,
      foodBudget: 50000,
      cost: 7100,
      freshCost: 4100,
      dryCost: 3000,
      balance: 42900,
    },
    {
      campusId: '2',
      name: 'Cơ sở N',
      basis: 'FORECAST',
      servings: 3,
      foodBudget: 75000,
      cost: 10650,
      freshCost: 6150,
      dryCost: 4500,
      balance: 64350,
    },
  ],
};

const fakeClient = (body) => {
  const calls = [];
  return { calls, get: async (url, config) => (calls.push({ url, params: config?.params }), body) };
};

test('cả trường: không gửi campusId, giữ phần từng điểm trường do BE tính', async () => {
  const client = fakeClient(beSchool);
  const view = await createFreshGoodsApi({ client }).getDayMarket({ campusId: ALL_CAMPUSES, date: '2026-11-30' });
  assert.deepEqual(client.calls[0], { url: '/nutrition/day-market', params: { date: '2026-11-30' } });
  assert.deepEqual(
    view.campuses.map((c) => [c.campusId, c.basis, c.servings, c.marketCost, c.stockCost, c.cost, c.balance]),
    [
      ['1', 'CONFIRMED', 2, 4100, 3000, 7100, 42900],
      ['2', 'FORECAST', 3, 6150, 4500, 10650, 64350],
    ],
  );
});

test('một điểm trường: gửi campusId, không có phần theo điểm trường', async () => {
  const client = fakeClient({ ...beSchool, campusId: '1', campuses: undefined });
  const view = await createFreshGoodsApi({ client }).getDayMarket({ campusId: '1', date: '2026-11-30' });
  assert.deepEqual(client.calls[0].params, { campusId: '1', date: '2026-11-30' });
  assert.deepEqual(view.campuses, []);
});

test('Excel cả trường có mục Theo điểm trường chép đúng số BE', async () => {
  const view = await createFreshGoodsApi({ client: fakeClient(beSchool) }).getDayMarket({ campusId: ALL_CAMPUSES });
  const rows = dayMarketCsvRows({ ...view, campusName: 'Cả trường' });
  assert.match(rows[0][0], /Cả trường/);
  const at = rows.findIndex((r) => r[0] === 'Theo điểm trường');
  assert.ok(at > 0);
  assert.deepEqual(rows[at + 2], ['Cơ sở M', 'Đã chốt', 2, 50000, 4100, 3000, 7100, 42900]);
  assert.deepEqual(rows[at + 3][1], 'Sĩ số đang học');
});
