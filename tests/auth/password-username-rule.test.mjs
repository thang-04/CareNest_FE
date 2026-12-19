import assert from 'node:assert/strict';
import { test } from 'node:test';

const { loginUsernameOf, passwordRules } = await import('../../src/utils/account/accountValidation.js');

const notUsername = (password, username) => passwordRules(password, username).find((r) => r.key === 'notUsername').ok;

test('first-login by phone: the username rule passes once the password differs from the phone', () => {
  const username = loginUsernameOf(' 0399 900.181 ');
  assert.equal(username, '0399900181');
  assert.equal(notUsername('Hoasen2026', username), true);
  assert.equal(notUsername('0399900181', username), false);
});

test('sign-in by email or no identifier gives no username, so the rule stays informational', () => {
  assert.equal(loginUsernameOf('gv@thuonghong.carenest.edu.vn'), null);
  assert.equal(loginUsernameOf(''), null);
  assert.equal(notUsername('Hoasen2026', null), false);
});
