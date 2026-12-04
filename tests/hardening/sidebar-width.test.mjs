import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIDEBAR_DEFAULT_WIDTH,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  SIDEBAR_WIDTH_KEY,
  SIDEBAR_WIDTH_STEP,
  clampSidebarWidth,
  readSidebarWidth,
  widthFromDrag,
  widthFromKey,
  writeSidebarWidth,
} from '../../src/layouts/sidebarWidth.js';

const memoryStorage = () => {
  const values = new Map();
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
  };
};

test('sidebar width is clamped to the min/max and falls back to the default on bad input', () => {
  assert.equal(clampSidebarWidth(SIDEBAR_MIN_WIDTH - 100), SIDEBAR_MIN_WIDTH);
  assert.equal(clampSidebarWidth(SIDEBAR_MAX_WIDTH + 100), SIDEBAR_MAX_WIDTH);
  assert.equal(clampSidebarWidth(300.4), 300);
  assert.equal(clampSidebarWidth('250'), 250);
  assert.equal(clampSidebarWidth('abc'), SIDEBAR_DEFAULT_WIDTH);
  assert.equal(clampSidebarWidth(undefined), SIDEBAR_DEFAULT_WIDTH);
  assert.ok(SIDEBAR_MIN_WIDTH < SIDEBAR_DEFAULT_WIDTH && SIDEBAR_DEFAULT_WIDTH < SIDEBAR_MAX_WIDTH);
});

test('dragging the right edge widens to the right, narrows to the left and stops at the limits', () => {
  assert.equal(widthFromDrag(284, 300, 340), 324);
  assert.equal(widthFromDrag(284, 300, 260), 244);
  assert.equal(widthFromDrag(284, 300, -500), SIDEBAR_MIN_WIDTH);
  assert.equal(widthFromDrag(284, 300, 2000), SIDEBAR_MAX_WIDTH);
});

test('arrow keys step the width, Home/End jump to the limits, other keys are ignored', () => {
  assert.equal(widthFromKey(284, 'ArrowLeft'), 284 - SIDEBAR_WIDTH_STEP);
  assert.equal(widthFromKey(284, 'ArrowRight'), 284 + SIDEBAR_WIDTH_STEP);
  assert.equal(widthFromKey(SIDEBAR_MIN_WIDTH, 'ArrowLeft'), SIDEBAR_MIN_WIDTH);
  assert.equal(widthFromKey(SIDEBAR_MAX_WIDTH, 'ArrowRight'), SIDEBAR_MAX_WIDTH);
  assert.equal(widthFromKey(300, 'Home'), SIDEBAR_MIN_WIDTH);
  assert.equal(widthFromKey(300, 'End'), SIDEBAR_MAX_WIDTH);
  assert.equal(widthFromKey(300, 'Enter'), null);
});

test('chosen width is persisted under the sidebar key and read back clamped', () => {
  const storage = memoryStorage();
  assert.equal(readSidebarWidth(storage), SIDEBAR_DEFAULT_WIDTH);
  writeSidebarWidth(250, storage);
  assert.equal(storage.values.get(SIDEBAR_WIDTH_KEY), '250');
  assert.equal(readSidebarWidth(storage), 250);
  storage.setItem(SIDEBAR_WIDTH_KEY, '9999');
  assert.equal(readSidebarWidth(storage), SIDEBAR_MAX_WIDTH);
  storage.setItem(SIDEBAR_WIDTH_KEY, 'broken');
  assert.equal(readSidebarWidth(storage), SIDEBAR_DEFAULT_WIDTH);
});

test('blocked storage keeps the default instead of throwing', () => {
  const blocked = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('blocked');
    },
  };
  assert.equal(readSidebarWidth(blocked), SIDEBAR_DEFAULT_WIDTH);
  assert.doesNotThrow(() => writeSidebarWidth(300, blocked));
});
