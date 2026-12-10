import assert from 'node:assert/strict';
import { test } from 'node:test';

const { forecastScopePath } = await import('@/utils/kitchen/forecastScope');
const parse = (scope, context) => new URL(forecastScopePath(scope, context), 'http://test');

test('direct list can select whole school with current date and week', () => {
  const url = parse('all', { today: '2026-12-02' });
  assert.equal(url.pathname, '/kitchen/forecast');
  assert.equal(url.searchParams.get('scope'), 'school');
  assert.equal(url.searchParams.get('campusId'), 'all');
  assert.equal(url.searchParams.get('week'), '2026-11-30');
  assert.equal(url.searchParams.get('date'), '2026-12-02');
});

test('switching between school and campus preserves selected date/week', () => {
  const context = { week: '2026-12-07', date: '2026-12-09', today: '2026-11-30' };
  for (const scope of ['all', '2']) {
    const url = parse(scope, context);
    assert.equal(url.searchParams.get('week'), context.week);
    assert.equal(url.searchParams.get('date'), context.date);
    assert.equal(url.searchParams.get('campusId'), scope);
    assert.equal(url.searchParams.get('scope'), scope === 'all' ? 'school' : null);
    assert.equal(url.searchParams.has('review'), false);
  }
});

test('selecting a different week uses a date inside that week', () => {
  const url = parse('all', { week: '2026-12-07', date: '2026-12-02', today: '2026-11-30' });
  assert.equal(url.searchParams.get('date'), '2026-12-07');
});

test('weekend direct entry uses upcoming school week, not an invalid weekend date', () => {
  const url = parse('all', { today: '2026-12-06' });
  assert.equal(url.searchParams.get('week'), '2026-12-07');
  assert.equal(url.searchParams.get('date'), '2026-12-07');
});

test('date-only context resolves its own week, invalid query dates fall back to today', () => {
  assert.equal(parse('all', { date: '2026-12-09', today: '2026-11-30' }).searchParams.get('week'), '2026-12-07');
  const url = parse('all', { date: 'bad', week: '2026-02-30', today: '2026-11-30' });
  assert.equal(url.searchParams.get('date'), '2026-11-30');
});

test('whole-school campus filter stays on the school workspace and keeps the period', () => {
  const context = { week: '2026-12-07', date: '2026-12-09', today: '2026-11-30', school: true };
  for (const scope of ['all', '1', '2']) {
    const url = parse(scope, context);
    assert.equal(url.searchParams.get('scope'), 'school');
    assert.equal(url.searchParams.get('campusId'), scope);
    assert.equal(url.searchParams.get('week'), context.week);
    assert.equal(url.searchParams.get('date'), context.date);
  }
});