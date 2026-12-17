import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FORBIDDEN_HINT, toastContent, toastStatusText } from '../../src/utils/toastStatus.js';

test('toast luôn ghi rõ trạng thái theo loại', () => {
  assert.equal(toastStatusText('success'), 'Thành công');
  assert.equal(toastStatusText('error'), 'Thất bại');
  assert.equal(toastStatusText('warning'), 'Cảnh báo');
  assert.equal(toastStatusText('info'), 'Thông báo');
});

test('lỗi dữ liệu (400, 404, 409, 413, 415, 422) không ghi mã kỹ thuật', () => {
  [400, 404, 409, 413, 415, 422].forEach((code) => assert.equal(toastStatusText('error', code), 'Thất bại'));
});

test('lỗi quyền, máy chủ, mất kết nối ghi lý do bằng lời, không lộ mã', () => {
  assert.equal(toastStatusText('error', 403), 'Thất bại · Không có quyền');
  assert.equal(toastStatusText('error', 500), 'Thất bại · Lỗi máy chủ');
  assert.equal(toastStatusText('error', 0), 'Thất bại · Mất kết nối');
  assert.equal(toastStatusText('success', 200), 'Thành công');
});

test('nhận cả chuỗi lẫn lỗi đã chuẩn hoá { message, status }', () => {
  assert.deepEqual(toastContent('Đã lưu'), { text: 'Đã lưu', code: undefined });
  const err = Object.assign(new Error('Bạn không có quyền'), { status: 403 });
  assert.deepEqual(toastContent(err), { text: `Bạn không có quyền. ${FORBIDDEN_HINT}`, code: 403 });
  assert.deepEqual(toastContent(new Error('Lỗi kiểm tra dữ liệu')), { text: 'Lỗi kiểm tra dữ liệu', code: undefined });
});
