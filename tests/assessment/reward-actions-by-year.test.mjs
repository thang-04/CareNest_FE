import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { REWARD_STATUS as S } from '@/models/assessment/assessmentConstants';
import { rewardRowAction, rewardWaitsFor } from '@/utils/assessment/rewardActions';

const who = { teacher: { leader: false }, vp: { leader: true, vicePrincipal: true }, principal: { leader: true, principal: true } };
const statuses = [undefined, S.DRAFT, S.RETURNED, S.PENDING_VP, S.PENDING_PRINCIPAL, S.APPROVED];

// BE chỉ cho lập, xem xét, phê duyệt ở năm đang hoạt động: năm khác không được mời bấm thao tác
test('năm không hoạt động: mọi vai trò chỉ xem danh sách', () => {
  for (const role of Object.values(who))
    for (const status of statuses) {
      assert.deepEqual(rewardRowAction({ status }, { ...role, yearActive: false }), { primary: false, label: 'Xem danh sách' });
      assert.equal(rewardWaitsFor({ status }, { ...role, yearActive: false }), false);
    }
});

test('năm đang hoạt động: giữ đúng thao tác theo vai trò và trạng thái', () => {
  const label = (status, role) => rewardRowAction({ status }, { ...role, yearActive: true }).label;
  assert.equal(label(undefined, who.teacher), 'Lập danh sách');
  assert.equal(label(S.RETURNED, who.teacher), 'Tiếp tục lập');
  assert.equal(label(S.PENDING_VP, who.teacher), 'Xem danh sách');
  assert.equal(label(S.PENDING_VP, who.vp), 'Xem xét');
  assert.equal(label(S.PENDING_PRINCIPAL, who.vp), 'Xem danh sách');
  assert.equal(label(S.PENDING_VP, who.principal), 'Phê duyệt');
  assert.equal(label(S.PENDING_PRINCIPAL, who.principal), 'Phê duyệt');
  assert.equal(label(S.APPROVED, who.principal), 'Xem danh sách');
  assert.equal(rewardWaitsFor({ status: S.PENDING_VP }, { ...who.vp, yearActive: true }), true);
});

test('hai màn khen thưởng dùng cùng điều kiện theo năm đang hoạt động', async () => {
  for (const page of ['RewardListPage', 'RewardClassPage']) {
    const source = await readFile(new URL(`../../src/pages/assessment/${page}.jsx`, import.meta.url), 'utf8');
    assert.match(source, /useSchoolYear\(\)/);
    assert.match(source, /yearActive/);
  }
});
