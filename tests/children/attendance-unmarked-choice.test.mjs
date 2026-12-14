import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// Trẻ chưa điểm danh không được tô sẵn "Vắng": radio đã chọn thì bấm vào không phát onChange,
// cô không ghi được Vắng.
test('điểm danh: trẻ chưa điểm danh không chọn sẵn Có mặt hay Vắng', () => {
  const page = readFileSync('src/pages/attendance/AttendancePage.jsx', 'utf8');
  assert.match(page, /value=\{entry\.status \? \(entry\.status === 'PRESENT' \? 'PRESENT' : 'ABSENT'\) : ''\}/);
});
