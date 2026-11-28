import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

// "Hôm nay" lấy bằng toISOString() là ngày UTC: ở VN (UTC+7) từ 0h tới 7h sáng ra ngày hôm qua. Dùng todayInput() (utils/format.js).
const UTC_TODAY = /(devNow\(\)|new Date\(\))\.toISOString\(\)\.slice\(0,\s*10\)/;

const filesOf = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesOf(path) : /\.(js|jsx|mjs)$/.test(name) ? [path] : [];
  });

test('không lấy ngày hôm nay theo UTC bằng toISOString()', () => {
  const hits = filesOf('src').flatMap((file) =>
    readFileSync(file, 'utf8')
      .split('\n')
      .map((line, index) => (UTC_TODAY.test(line) ? `${file}:${index + 1}` : null))
      .filter(Boolean),
  );
  assert.deepEqual(hits, []);
});
