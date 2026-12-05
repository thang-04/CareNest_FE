import test from 'node:test';
import assert from 'node:assert/strict';
import { focusNextOnEnter } from '@/utils/focusNextOnEnter';

// Trang Dự kiến chủ đề - chủ đề nhánh: Enter ở ô tên chuyển xuống ô tên tuần kế tiếp (Tiền 06/12/2026)
const setup = () => {
  const focused = [];
  const cells = [0, 1, 2].map((i) => ({ i, focus: () => focused.push(i) }));
  const table = { querySelectorAll: () => cells };
  cells.forEach((c) => (c.closest = () => table));
  return { cells, focused };
};
const key = (target, extra = {}) => {
  let prevented = false;
  return {
    target,
    key: 'Enter',
    preventDefault: () => (prevented = true),
    nativeEvent: {},
    ...extra,
    get prevented() {
      return prevented;
    },
  };
};

test('Enter moves focus to the next name cell and blocks the newline', () => {
  const { cells, focused } = setup();
  const e = key(cells[0]);
  focusNextOnEnter('textarea')(e);
  assert.deepEqual(focused, [1]);
  assert.equal(e.prevented, true);
});

test('Enter in the last cell stays put; Shift+Enter, IME and other keys do nothing', () => {
  const { cells, focused } = setup();
  focusNextOnEnter('textarea')(key(cells[2]));
  for (const extra of [{ shiftKey: true }, { nativeEvent: { isComposing: true } }, { key: 'a' }]) {
    const e = key(cells[0], extra);
    focusNextOnEnter('textarea')(e);
    assert.equal(e.prevented, false);
  }
  assert.deepEqual(focused, []);
});

test('branch page wires Enter on the branch name cell', async () => {
  const { readFile } = await import('node:fs/promises');
  const page = await readFile(new URL('../../src/pages/education-plan/BranchPlanPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /placeholder="Nhập tên chủ đề nhánh"[\s\S]{0,120}onKeyDown=\{nextNameOnEnter\}/);
});
