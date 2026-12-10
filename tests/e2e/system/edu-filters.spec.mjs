import { test, expect } from '@playwright/test';
import { USERS, beReachable } from '../support/realBe.mjs';
import { login, spaGo } from '../support/ui.mjs';

// Quét mọi ô lọc của các trang danh sách kế hoạch giáo dục: chọn lần lượt từng giá trị, thử ô tìm kiếm;
// mỗi bước không được có lỗi JS, API 4xx/5xx (trừ 401/403 hợp lệ theo quyền) hay thông báo lỗi.
test.setTimeout(600_000);

const PAGES = [
  '/education/school-year-plans',
  '/education/school',
  '/education/goals',
  '/education/class',
  '/education/theme-plans',
  '/education/day-plans',
  '/education/branches',
  '/education/resources',
  '/education/plan-reviews',
  '/education/overdue',
  '/education/curriculum-sources',
];
// Mọi ô chọn trong vùng nội dung (không gồm ô Năm học ở header, không gồm hộp thoại)
const FILTERS = 'main.app-content select:not([disabled]):not(.modal select) >> visible=true';
const LOADING = '.state--loading, .skeleton, .spinner:not(.spinner--deferred)';

async function settle(page) {
  await page.waitForTimeout(300);
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await expect(page.locator(LOADING)).toHaveCount(0, { timeout: 30_000 });
}

function watch(page, errors, where) {
  page.on('pageerror', (e) => errors.push(`${where()} · JS: ${e.message}`));
  page.on('response', (r) => {
    const url = r.url();
    if (!url.includes('/api/') || [401, 403].includes(r.status()) || r.status() < 400) return;
    errors.push(`${where()} · API ${r.status()} ${r.request().method()} ${url.replace(/^.*\/api/, '')}`);
  });
}

async function checkUi(page, errors, where) {
  const toast = page.locator('.toast--error');
  if (await toast.count()) errors.push(`${where} · thông báo lỗi: ${(await toast.first().innerText()).replace(/\s+/g, ' ')}`);
  if (await page.getByText(/Đã xảy ra lỗi|Không tải được|Something went wrong/).count()) errors.push(`${where} · trang hiện lỗi tải`);
}

async function sweepPage(page, errors, path, step) {
  await spaGo(page, path);
  await settle(page);
  step.now = path;
  await checkUi(page, errors, path);
  const more = page.locator('details.filter-more');
  if (await more.count()) await more.first().evaluate((d) => (d.open = true));
  // Đổi lựa chọn có thể đổi trang/ô lọc (vd. chọn lớp) ⇒ lấy lại danh sách ô theo chỉ số mỗi lần
  for (let i = 0; i < (await page.locator(FILTERS).count()); i++) {
    const select = () => page.locator(FILTERS).nth(i);
    const label = (await select().evaluate((s) => s.labels?.[0]?.innerText || s.getAttribute('aria-label') || s.id)) || `ô ${i + 1}`;
    const values = await select()
      .locator('option')
      .evaluateAll((os) => os.filter((o) => !o.disabled).map((o) => [o.value, o.textContent.trim()]));
    const start = await select().inputValue();
    for (const [value, text] of values) {
      if (i >= (await page.locator(FILTERS).count())) break;
      step.now = `${path} › ${label} = ${text}`;
      step.log.push(step.now);
      await select().selectOption(value, { timeout: 15_000 });
      await settle(page);
      await checkUi(page, errors, step.now);
      if (await more.count()) await more.first().evaluate((d) => (d.open = true));
    }
    if (i < (await page.locator(FILTERS).count())) {
      await select()
        .selectOption(start)
        .catch(() => {});
      await settle(page);
    }
  }
  const search = page.locator('form[role="search"] input');
  if (await search.count()) {
    for (const word of ['a', 'zzz-không-có', '']) {
      step.now = `${path} › tìm "${word}"`;
      step.log.push(step.now);
      await search.first().fill(word);
      await search.first().press('Enter');
      await settle(page);
      await checkUi(page, errors, step.now);
    }
  }
}

for (const [role, user] of [
  ['Hiệu trưởng', USERS.principal],
  ['Phó hiệu trưởng', USERS.vp],
  ['Giáo viên', USERS.teacher1],
]) {
  test(`${role}: mọi ô lọc trang kế hoạch giáo dục không lỗi`, async ({ page }) => {
    expect(await beReachable(), 'Cần BE thật và Keycloak').toBe(true);
    const errors = [];
    const step = { now: 'đăng nhập', log: [] };
    watch(page, errors, () => step.now);
    await login(page, user);
    for (const path of PAGES) await sweepPage(page, errors, path, step);
    await test.info().attach('buoc-da-chon', { body: step.log.join('\n'), contentType: 'text/plain' });
    expect(step.log.length, 'Phải chọn được ít nhất một ô lọc').toBeGreaterThan(0);
    expect(errors, errors.join('\n')).toEqual([]);
  });
}
