import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
const { validatePickupResult } = await import('@/utils/pickup/pickupValidation');

test('handover requires no client-entered time', () => {
  assert.deepEqual(validatePickupResult({verification:'PHONE_CONFIRMED',note:'Mẹ đồng ý'}), {});
  assert.deepEqual(validatePickupResult({verification:'PHOTO_MATCH',pickupPersonName:'Mẹ',pickupPersonRelation:'MOTHER'}), {});
});
test('photo and call flows send no editable handover time', () => {
  const source = readFileSync('src/components/pickup/PickupVerifyFlow.jsx', 'utf8');
  assert.doesNotMatch(source, /handoverTime|type="time"|Giờ trả trẻ/);
  const api = readFileSync('src/services/pickup/api/pickupApi.js', 'utf8');
  assert.doesNotMatch(api, /handoverTime/);
});

test('PCK-04: a saved handover time cannot be corrected', () => {
  const page = readFileSync('src/pages/pickup/PickupListPage.jsx', 'utf8');
  assert.doesNotMatch(page, /Sửa giờ|PickupTimeCorrection/);
  for (const file of ['api/pickupApi.js', 'mock/pickupMockRepository.js', 'pickupService.js'])
    assert.doesNotMatch(readFileSync(`src/services/pickup/${file}`, 'utf8'), /correctHandoverTime|handover-time/);
});

test('both handover flows warn about the afternoon attendance cutoff from configuration', () => {
  const source = readFileSync('src/components/pickup/PickupVerifyFlow.jsx', 'utf8');
  assert.equal(source.match(/Trả trước \{fullDayPickupFrom\}: trẻ được tính vắng buổi chiều \(nửa ngày\)\./g)?.length, 2);
  const page = readFileSync('src/pages/pickup/PickupListPage.jsx', 'utf8');
  assert.match(page, /useCutoffSetting\(schoolYear\)/);
  assert.match(page, /setting\?\.fullDayPickupFrom \|\| '15:00'/);
  assert.equal(page.match(/fullDayPickupFrom=\{fullDayPickupFrom\}/g)?.length, 2);
});

test('PCK-03: photo match is offered only for a guardian with a photo', () => {
  const source = readFileSync('src/components/pickup/PickupVerifyFlow.jsx', 'utf8');
  assert.match(source, /\{g\.photoUrl \? \(\s*<button[^>]*onClick=\{\(\) => setGuardian\(g\)\}/);
  assert.match(source, /Chưa có ảnh để đối chiếu/);
});
