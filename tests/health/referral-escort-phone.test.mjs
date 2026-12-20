import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const { validateDailyHealth } = await import('@/utils/dailyHealthValidation');

const check = (referral) =>
  validateDailyHealth({
    temperature: '38.2',
    observation: 'NOTED',
    symptoms: ['FEVER'],
    actions: ['REFERRAL'],
    referral: { place: 'Trạm y tế', time: '10:15', ...referral },
  });

test('người đi cùng phải kèm số điện thoại di động hợp lệ', () => {
  assert.match(check({ escort: 'Cô đi cùng' }).referralPhone, /số điện thoại người đi cùng/);
  assert.match(check({ escort: 'Cô đi cùng', escortPhone: '12345' }).referralPhone, /10 số/);
  assert.equal(check({ escort: 'Cô đi cùng', escortPhone: '0912 000 111' }).referralPhone, undefined);
  assert.equal(check({ escort: 'Cô đi cùng', escortPhone: '+84912000111' }).referralPhone, undefined);
});

test('không ghi người đi cùng thì không đòi số điện thoại', () => {
  assert.equal(check({ escort: '' }).referralPhone, undefined);
});

test('lỗi số điện thoại không đổ sang ô nơi chuyển đến', () => {
  const errors = check({ place: 'principal', escort: 'a', escortPhone: 'aa' });
  assert.equal(errors.referral, undefined);
  assert.equal(errors.referralTime, undefined);
  assert.match(errors.referralPhone, /10 số/);
});

test('thiếu giờ báo lỗi ở ô giờ, thiếu nơi chuyển báo ở ô nơi chuyển', () => {
  assert.match(check({ time: '' }).referralTime, /hh:mm/);
  assert.equal(check({ time: '' }).referral, undefined);
  assert.match(check({ place: ' ' }).referral, /nơi chuyển/);
});

test('form có ô số điện thoại và lịch sử hiện số đó', () => {
  const panel = readFileSync(new URL('../../src/components/DailyHealthPanel.jsx', import.meta.url), 'utf8');
  assert.match(panel, /label="Số điện thoại"/);
  assert.match(panel, /entry\.referral\.escortPhone/);
});
