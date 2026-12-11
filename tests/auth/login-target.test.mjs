import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loginTarget, returnPath } from '../../src/routes/loginTarget.js';

const from = { pathname: '/menu/week', search: '?campus=2', hash: '#d3' };

test('same account after session end keeps the page with its filters and no switch flag', () => {
  assert.deepEqual(loginTarget({ from, fromUserId: 7 }, { id: '7' }), { to: '/menu/week?campus=2#d3', state: undefined });
});

test('different account keeps the page but flags the switch so RoleGuard can send it home', () => {
  assert.deepEqual(loginTarget({ from, fromUserId: 7 }, { id: 8 }), {
    to: '/menu/week?campus=2#d3',
    state: { accountSwitched: true },
  });
});

test('unknown previous account (shared link, reload after expiry) keeps the old behaviour', () => {
  assert.deepEqual(loginTarget({ from }, { id: 8 }), { to: '/menu/week?campus=2#d3', state: undefined });
  assert.deepEqual(loginTarget({ from, fromUserId: null }, { id: 8 }), { to: '/menu/week?campus=2#d3', state: undefined });
});

test('no stored page goes home', () => {
  assert.deepEqual(loginTarget(null, { id: 1 }), { to: '/', state: undefined });
  assert.equal(returnPath(undefined), '/');
});
