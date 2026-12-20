import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.window = new EventTarget();
const { createFreshGoodsApi } = await import('@/services/freshGoodsApi');
const request = { date: '2026-12-02', periodFrom: '2026-11-30', periodTo: '2026-12-04' };
const food = { id: '1', unit: 'g', purchaseUnit: 'kg', purchaseUnitSize: 1000 };

test('nutrition VP can create forecast at either campus while stock and checks stay read only', async () => {
  const { isVpReadOnlyPage } = await import('@/utils/account/vpReadOnlyPages');
  const permissions = await import('@/utils/kitchen/kitchenPermissions');
  const user = { role: 'VICE_PRINCIPAL', campusId: '1', bePermissions: ['MENU_MANAGE'] };
  assert.equal(isVpReadOnlyPage(user, '/kitchen/forecast'), false);
  assert.equal(isVpReadOnlyPage(user, '/kitchen/stock-receipts'), true);
  assert.equal(isVpReadOnlyPage(user, '/kitchen/fresh-receipts'), true);
  assert.equal(permissions.canManageForecastAt(user, '2'), true);
  assert.equal(permissions.canManageStockAt(user, '2'), false);
  assert.equal(permissions.canManageForecastAt({ ...user, role: 'TEACHER' }, '2'), false);
});

test('school forecast preserves BE totals and adapts both saved and preview campus quantities', async () => {
  const api = createFreshGoodsApi({
    client: {
      get: async (url, config) => {
        assert.equal(url, '/nutrition/fresh-forecasts/school');
        assert.deepEqual(config.params, request);
        return {
          ...request,
          lines: [{ food, totalQty: 3500, byDate: [] }],
          campuses: [
            { campusId: '1', saved: true, forecast: { id: '10', lines: [{ food, totalQty: 2000, byDate: [] }] } },
            { campusId: '2', saved: false, forecast: { id: null, lines: [{ food, totalQty: 1500, byDate: [] }] } },
          ],
        };
      },
    },
  });
  assert.equal(typeof api.getSchoolForecast, 'function');
  const result = await api.getSchoolForecast(request);
  assert.equal(result.lines[0].purchaseTotal, 3.5);
  assert.deepEqual(
    result.campuses.map((c) => [c.saved, c.forecast.lines[0].purchaseTotal]),
    [
      [true, 2],
      [false, 1.5],
    ],
  );
});

test('ensure sends date and period and adapts the existing-or-created forecast', async () => {
  const input = { ...request, campusId: '2' };
  const api = createFreshGoodsApi({
    client: {
      post: async (url, body) => {
        assert.equal(url, '/nutrition/fresh-forecasts/school/ensure');
        assert.deepEqual(body, input);
        return { id: '11', lines: [{ food, totalQty: 1500, byDate: [] }] };
      },
    },
  });
  assert.equal(typeof api.ensureSchoolForecast, 'function');
  assert.equal((await api.ensureSchoolForecast(input)).lines[0].purchaseTotal, 1.5);
});

test('batch preserves saved campuses and reports independent failure, then retries only missing campus', async () => {
  const { createMissingSchoolForecasts } = await import('@/utils/kitchen/schoolForecast');
  const calls = [];
  let fail = true;
  const api = {
    ensureSchoolForecast: async ({ campusId }) => {
      calls.push(campusId);
      if (campusId === '2' && fail) throw new Error('Mất kết nối');
      return { id: `f-${campusId}`, campusId };
    },
  };
  const campuses = [
    { campusId: '1', name: 'CS1', canCreate: true },
    { campusId: '2', name: 'CS2', canCreate: true },
  ];
  const first = await createMissingSchoolForecasts({ api, request, campuses });
  assert.deepEqual(
    first.map((r) => r.status),
    ['saved', 'error'],
  );
  assert.equal(first[1].message, 'Mất kết nối');
  fail = false;
  const second = await createMissingSchoolForecasts({
    api,
    request,
    campuses: [{ ...campuses[0], saved: true, forecast: first[0].forecast }, campuses[1]],
  });
  assert.deepEqual(
    second.map((r) => r.status),
    ['existing', 'saved'],
  );
  assert.deepEqual(calls, ['1', '2', '2']);
});

test('batch never posts a campus denied by BE', async () => {
  const { createMissingSchoolForecasts } = await import('@/utils/kitchen/schoolForecast');
  const result = await createMissingSchoolForecasts({
    request,
    campuses: [{ campusId: '1', canCreate: false, reason: 'Thiếu cân đối' }],
    api: { ensureSchoolForecast: () => assert.fail('must not write') },
  });
  assert.equal(result[0].status, 'blocked');
  assert.equal(result[0].message, 'Thiếu cân đối');
});

test('batch messages tell existing forecast apart from a newly saved draft', async () => {
  const { createMissingSchoolForecasts } = await import('@/utils/kitchen/schoolForecast');
  const result = await createMissingSchoolForecasts({
    request,
    campuses: [
      { campusId: '1', saved: true, forecast: { id: '1' } },
      { campusId: '2', canCreate: true },
    ],
    api: { ensureSchoolForecast: async () => ({ id: '2', status: 'DRAFT' }) },
  });
  assert.deepEqual(
    result.map((r) => r.message),
    ['Đã có bản dự trù.', 'Đã lưu bản dự trù nháp.'],
  );
});

test('school status column shows forecast status when saved, else Chưa lập', async () => {
  const { schoolCampusStatus } = await import('@/utils/kitchen/schoolForecast');
  assert.equal(schoolCampusStatus({ saved: true, forecast: { status: 'DRAFT' } }), 'DRAFT');
  assert.equal(schoolCampusStatus({ saved: true, forecast: { status: 'CONFIRMED' } }), 'CONFIRMED');
  assert.equal(schoolCampusStatus({ saved: false, forecast: { status: 'DRAFT' } }), null);
});

test('school order print groups each campus forecast by supplier then campus with per-day quantities', async () => {
  const { groupSchoolOrderBySupplier } = await import('@/utils/kitchen/schoolForecast');
  const line = (supplierId, supplierName, total, byDate) => ({
    food,
    supplierId,
    supplierName,
    purchaseTotal: total,
    byDate: byDate.map(([date, purchaseQuantity]) => ({ date, purchaseQuantity })),
  });
  const result = groupSchoolOrderBySupplier([
    {
      campusId: '1',
      name: 'Cơ sở 1',
      saved: true,
      forecast: { lines: [line(7, 'NCC A', 2, [['2026-12-21', 2]]), line(null, null, 1, [])] },
    },
    { campusId: '2', name: 'Cơ sở 2', saved: false, forecast: { lines: [line(7, 'NCC A', 1.5, [['2026-12-22', 1.5]])] } },
    { campusId: '3', name: 'Cơ sở 3', saved: false, forecast: null },
  ]);
  assert.deepEqual(
    result.map((s) => [s.name, s.campuses.map((c) => [c.name, c.preview, c.rows.length])]),
    [
      [
        'NCC A',
        [
          ['Cơ sở 1', false, 1],
          ['Cơ sở 2', true, 1],
        ],
      ],
      ['Chưa gán nhà cung cấp', [['Cơ sở 1', false, 1]]],
    ],
  );
  const cs2 = result[0].campuses[1].rows[0];
  assert.equal(cs2.qty, 1.5);
  assert.equal(cs2.days.get('2026-12-22'), 1.5);
});
