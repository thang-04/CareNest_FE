import { test, expect } from '@playwright/test';
import { beReachable } from '../support/realBe.mjs';
import { login, spaGo } from '../support/ui.mjs';

// Trang chủ (BE thật): khối kế hoạch giáo dục theo vai trò tải được dữ liệu, không rơi vào trạng thái lỗi.
const CASES = [
  { who: 'teacher1', title: 'Kế hoạch giáo dục cần hoàn thiện' },
  { who: 'principal', title: 'Kế hoạch giáo dục gần đến hạn, quá hạn' },
  { who: 'viceprincipal', title: 'Kế hoạch giáo dục gần đến hạn, quá hạn' },
];

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy');
});

for (const { who, title } of CASES) {
  test(`ST-HOME-${who}: trang chủ có khối "${title}" và tải xong không lỗi`, async ({ page }) => {
    await login(page, who);
    await spaGo(page, '/');
    const widget = page.getByRole('region', { name: title });
    await expect(widget).toBeVisible({ timeout: 30_000 });
    await expect(widget.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 30_000 });
    // Có dòng dữ liệu hoặc trạng thái trống có chủ đích; không phải ErrorState
    await expect(widget.locator('.state--error')).toHaveCount(0);
    await expect(widget.locator('.db-list__item, .state').first()).toBeVisible();
  });
}
