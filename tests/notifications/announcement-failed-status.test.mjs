import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// BE AnnouncementStatus.FAILED (G94-592): tới giờ gửi không còn người nhận thì không được hiện "Đã gửi".
test('trạng thái FAILED có nhãn, tông đỏ và lý do ở trang chi tiết', () => {
  const ui = readFileSync('src/components/announcement/announcementUi.jsx', 'utf8');
  assert.match(ui, /FAILED: 'Không gửi được'/);
  assert.match(ui, /FAILED: \['red', AlertTriangle\]/);
  const detail = readFileSync('src/pages/announcement/AnnouncementDetailPage.jsx', 'utf8');
  assert.match(detail, /data\.status === 'FAILED'/);
});
