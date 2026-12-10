import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VERSION_VIEW,
  VERSION_VIEW,
  VERSION_VIEW_OPTIONS,
  currentOnlyOf,
  pageSlice,
} from '../../src/models/education-plan/versionView.mjs';

test('mặc định Hiện hành, đủ ba lựa chọn Tất cả / Hiện hành / Bản cũ', () => {
  assert.equal(DEFAULT_VERSION_VIEW, VERSION_VIEW.CURRENT);
  assert.deepEqual(
    VERSION_VIEW_OPTIONS.map((o) => o.label),
    ['Tất cả', 'Hiện hành', 'Bản cũ'],
  );
});

test('chỉ Hiện hành nhờ BE ẩn bản đã thay thế', () => {
  assert.equal(currentOnlyOf(VERSION_VIEW.CURRENT), true);
  assert.equal(currentOnlyOf(VERSION_VIEW.ALL), false);
  assert.equal(currentOnlyOf(VERSION_VIEW.OLD), false);
});

test('pageSlice cắt trang tính từ 1', () => {
  const items = [1, 2, 3, 4, 5, 6, 7];
  assert.deepEqual(pageSlice(items, 1, 3), [1, 2, 3]);
  assert.deepEqual(pageSlice(items, 3, 3), [7]);
  assert.deepEqual(pageSlice(items, 4, 3), []);
});

test('số phiên bản dòng hồ sơ lớp: ban hành n thì điều chỉnh/nháp là n+1', async () => {
  const { workingVersionOf } = await import('../../src/models/education-plan/versionView.mjs');
  const rel = [{ version: 1 }, { version: 2 }];
  assert.equal(workingVersionOf(rel, true), 2);
  assert.equal(workingVersionOf(rel, false), 3);
  assert.equal(workingVersionOf([], false), 1);
  assert.equal(workingVersionOf([], true), 1);
});
