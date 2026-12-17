import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fieldMessage, translateBeError } from '../../src/services/http/beErrorMessages.js';

test('lỗi validation theo ô nói rõ thiếu hay sai gì', () => {
  assert.equal(fieldMessage('must not be null'), 'Bắt buộc nhập.');
  assert.equal(fieldMessage('must not be blank'), 'Bắt buộc nhập.');
  assert.equal(fieldMessage('must be greater than or equal to 0'), 'Nhập số từ 0 trở lên.');
  assert.equal(fieldMessage('size must be between 0 and 150'), 'Tối đa 150 ký tự.');
  assert.equal(fieldMessage('Họ tên không hợp lệ'), 'Họ tên không hợp lệ');
  assert.equal(fieldMessage('something else'), 'Giá trị không hợp lệ');
});

test('BE thiếu béo, bột đường ⇒ hai ô báo Bắt buộc nhập', () => {
  const out = translateBeError('Validation failed', [
    { field: 'lipid', message: 'must not be null' },
    { field: 'glucid', message: 'must not be null' },
  ]);
  assert.deepEqual(out.details, { lipid: 'Bắt buộc nhập.', glucid: 'Bắt buộc nhập.' });
});
