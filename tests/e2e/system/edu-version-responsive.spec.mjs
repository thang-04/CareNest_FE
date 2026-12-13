import { test, expect } from '@playwright/test';
import { USERS } from '../support/realBe.mjs';
import { login, spaGo } from '../support/ui.mjs';

// EDU-112 (4), 10/12/2026. Kiểm tra cả yêu cầu tới BE và các hàng sau khi FE lọc.
const lists = ['school-year-plans', 'goals', 'theme-plans', 'day-plans'];
const screens = [...lists, 'school', 'branches', 'plan-reviews', 'overdue', 'curriculum-sources', 'resources'];

async function ready(page, path) {
  await page.waitForLoadState('networkidle');
  await expect(page).toHaveURL(new RegExp('/education/' + path + '(?:[?#].*)?$'));
  const main = page.locator('main.app-content');
  await expect(main).toBeVisible();
  await expect(main.locator('.state--loading, .skeleton')).toHaveCount(0);
  await expect(main).not.toContainText(/Đã xảy ra lỗi|Không tải được|Something went wrong/);
  await expect(main).toContainText(/\S{3}/);
  await expect(page.locator('.toast--error')).toHaveCount(0);
}

async function capture(page, info, name) {
  const body = await page.screenshot({
    animations: 'disabled',
    maskColor: '#eef2f7',
    mask: [page.locator('header .avatar, .user-menu, .sidebar__user, [data-testid="user-menu"]')],
  });
  await info.attach(name, { body, contentType: 'image/png' });
}

for (const role of ['principal', 'vp', 'teacher1']) {
  for (const path of lists) {
    test(`EDU-112 ${role} / ${path} lọc đúng phiên bản`, async ({ page }, info) => {
      await login(page, USERS[role]);
      const endpoint = lists.indexOf(path) < 2 ? '/education-plans/goals' : '/education-plans/class-docs/summary';
      const select = page.getByRole('combobox', { name: /Phiên bản/i });
      const old = /Đã được thay thế|Bản cũ/;
      const rows = page.locator('.ga-list-table tbody tr').filter({ has: page.locator('td:nth-child(2)') });
      for (const label of [null, 'Tất cả', 'Bản cũ', 'Hiện hành']) {
        const current = !label || label === 'Hiện hành';
        const response = page.waitForResponse(
          (res) => {
            const url = new URL(res.url());
            return (
              res.request().method() === 'GET' &&
              url.pathname.endsWith(endpoint) &&
              (url.searchParams.get('currentOnly') === 'true') === current
            );
          },
          { timeout: 20000 },
        );
        const [result] = await Promise.all([response, label ? select.selectOption({ label }) : spaGo(page, '/education/' + path)]);
        expect(result.status()).toBe(200);
        await ready(page, path);
        await expect(select.locator('option:checked')).toHaveText(label || 'Hiện hành');
        if (!label) {
          await expect(select.locator('option')).toHaveText(['Tất cả', 'Hiện hành', 'Bản cũ']);
          await expect(page.getByText(/Hiện phiên bản cũ|Xem cả bản cũ/)).toHaveCount(0);
        }
        if (current) await expect(rows.filter({ hasText: old })).toHaveCount(0);
        if (label === 'Bản cũ') {
          await expect(rows.filter({ hasNotText: old })).toHaveCount(0);
          info.annotations.push({ type: 'oldRows', description: String(await rows.count()) });
          await capture(page, info, path + '-old');
        }
      }
    });
  }
}

for (const path of screens) {
  test(`EDU-92 ${path} bố cục và ảnh ở năm kích thước`, async ({ page }, info) => {
    await login(page, path === 'resources' ? USERS.teacher1 : USERS.principal);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.name));
    page.on('response', (res) => {
      const url = new URL(res.url());
      if (url.pathname.includes('/education-plans/') && res.status() >= 400) errors.push(res.status() + ' ' + url.pathname);
    });
    await spaGo(page, '/education/' + path);
    await ready(page, path);
    await expect(page.locator('.toast--success')).toHaveCount(0);
    await page.evaluate(() => document.fonts.ready.then(() => true));
    for (const [width, height] of [
      [1920, 1080],
      [1536, 864],
      [1366, 768],
      [1280, 720],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await capture(page, info, path + '-' + width);
      const defects = await page.evaluate(() => {
        const problems = [];
        if (document.documentElement.scrollWidth > innerWidth + 1) problems.push('Tràn toàn trang');
        const controls = [...document.querySelectorAll('main .page__head button, main .field select')];
        for (const el of controls) {
          const rect = el.getBoundingClientRect();
          if (el.closest('details:not([open])')) continue;
          if (!rect.width || !rect.height || getComputedStyle(el).visibility === 'hidden') continue;
          if (rect.left < -1 || rect.right > innerWidth + 1) problems.push('Tràn ' + el.tagName);
          const x = rect.left + rect.width / 2,
            y = rect.top + rect.height / 2;
          if (y > 0 && y < innerHeight && !el.contains(document.elementFromPoint(x, y)) && !el.disabled)
            problems.push('Bị che ' + el.tagName);
        }
        return problems;
      });
      expect.soft(defects, path + ' ' + width).toEqual([]);
    }
    if (path === 'overdue') {
      await page.locator('main details.filter-more summary').click();
      for (const control of await page.locator('main details.filter-more select').all()) {
        await control.click({ trial: true });
      }
    }
    expect(errors).toEqual([]);
  });
}
