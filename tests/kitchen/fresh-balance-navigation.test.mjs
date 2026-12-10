import assert from 'node:assert/strict';
import { test } from 'node:test';

const { roundTwoBalanceTarget } = await import('@/utils/kitchen/freshBalanceNavigation');
const user = { role: 'VICE_PRINCIPAL', bePermissions: ['MENU_MANAGE'] };
const missing = { round: 2, available: false, unavailableReason: 'Chưa cân đối khẩu phần lần 2' };

test('missing balance opens the inspected date, its week and round two', () => {
  const url = new URL(roundTwoBalanceTarget(missing, '2026-12-02', user), 'http://test');
  assert.equal(url.pathname, '/menu/nutrition');
  assert.equal(url.searchParams.get('date'), '2026-12-02');
  assert.equal(url.searchParams.get('week'), '2026-11-30');
  assert.equal(url.searchParams.get('round'), '2');
});

test('stale balance also offers recalculation, including a previously recorded receipt', () => {
  assert.ok(
    roundTwoBalanceTarget(
      { ...missing, recorded: true, unavailableReason: 'Suất ăn hoặc thực đơn đã đổi, cân đối lại lần 2' },
      '2026-11-30',
      user,
    ),
  );
});

test('does not offer balance for round one, available round or unrelated blockers', () => {
  for (const round of [
    { ...missing, round: 1 },
    { ...missing, available: true },
    { ...missing, unavailableReason: 'Chờ số suất ăn được xác nhận' },
    { ...missing, unavailableReason: 'Chưa ghi nhận kiểm nhận lần 1' },
  ])
    assert.equal(roundTwoBalanceTarget(round, '2026-12-02', user), null);
});

test('stock permission alone cannot offer a balance edit action; invalid date is rejected', () => {
  assert.equal(roundTwoBalanceTarget(missing, '2026-12-02', { ...user, bePermissions: ['STOCK_MANAGE'] }), null);
  assert.equal(roundTwoBalanceTarget(missing, '2026-12-02', { ...user, role: 'TEACHER' }), null);
  assert.equal(roundTwoBalanceTarget(missing, '2026-02-30', user), null);
  assert.equal(roundTwoBalanceTarget(null, '2026-12-02', user), null);
});

test('round one blocked by a draft forecast links to that forecast for confirming', async () => {
  const { roundOneForecastTarget } = await import('@/utils/kitchen/freshBalanceNavigation');
  const draft = { round: 1, available: false, forecastId: '9' };
  assert.equal(roundOneForecastTarget(draft, '2'), '/kitchen/forecast/9?campusId=2');
  assert.equal(roundOneForecastTarget({ ...draft, available: true }, '2'), null);
  assert.equal(roundOneForecastTarget({ ...draft, round: 2 }, '2'), null);
  assert.equal(roundOneForecastTarget({ ...draft, forecastId: null }, '2'), null);
  assert.equal(roundOneForecastTarget(null, '2'), null);
});
