import { test, expect } from '@playwright/test';
import { USERS, api, classDocsOf } from '../support/realBe.mjs';
import { clickAction, login, spaGo } from '../support/ui.mjs';

// Dữ liệu dev thật sau khi ban hành HK2, mở hạn HK1 cho người phụ trách chính.
const teacher = USERS.teacher1;
let routes;
test.beforeAll(async () => {
  const me = await api(teacher, 'GET', '/accounts/me');
  const docs = await classDocsOf(teacher);
  expect(me.status).toBe(200);
  expect(docs.status).toBe(200);
  const cls = docs.data.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId));
  test.skip(!cls, 'Cần lớp phụ trách chính');
  const mine = (key) => docs.data[key].filter((d) => String(d.classId) === String(cls.id));
  const theme = mine('classThemePlans').find((d) => d.permissions?.canEdit);
  const approved = mine('semesterPackages')
    .filter((d) => d.status === 'APPROVED')
    .flatMap((d) => d.themeIds.map(String));
  const week = mine('weekPlans').find(
    (w) =>
      approved.includes(String(w.themeId)) &&
      mine('themeDossiers').some(
        (d) => String(d.themeId) === String(w.themeId) && d.status === 'DRAFT' && !d.dayComposeBlocked && d.permissions?.canSubmit,
      ),
  );
  routes = {
    branch: '/education/branches/' + cls.id,
    theme: theme && `/education/class/${cls.id}/themes/${theme.themeId}`,
    week: week && `/education/day-plans/${cls.id}?week=${week.weekStart}`,
  };
});

async function openEditor(page, kind) {
  test.skip(!routes[kind], 'Cần hồ sơ cho phép soạn ' + kind);
  await login(page, teacher);
  await spaGo(page, routes[kind]);
  await clickAction(page, /^(Chỉnh sửa|Soạn)$/);
  await expect(page.locator('.toast--success')).toHaveCount(0);
}

async function revealSave(page) {
  const toolbar = page.locator('.ga-sticky-head .responsive-toolbar');
  const trigger = toolbar.locator('.responsive-toolbar__trigger[aria-expanded=false]');
  if (await trigger.isVisible()) await trigger.click();
  const save = page.getByRole('button', { name: 'Lưu', exact: true });
  await expect(save).toBeVisible();
  await expect(save).toBeInViewport();
  return save;
}

for (const width of [1440, 1024, 375]) {
  for (const kind of ['branch', 'theme', 'week']) {
    test(`EDU-92 ${kind} giữ thao tác lưu sau khi cuộn ở ${width}px`, async ({ page }, info) => {
      await page.setViewportSize({ width, height: 900 });
      await openEditor(page, kind);
      await page.mouse.move(width - 50, 650);
      await page.mouse.wheel(0, 750);
      const save = await revealSave(page);
      const hits = await save.evaluate((el) => {
        const a = el.getBoundingClientRect();
        return [...document.querySelectorAll('.breadcrumb a, .breadcrumb span')].some((label) => {
          const b = label.getBoundingClientRect();
          return b.width && b.height && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
        });
      });
      await info.attach(kind + '-' + width, {
        body: await page.screenshot({ animations: 'disabled', mask: [page.locator('.sidebar__user')], maskColor: '#eef2f7' }),
        contentType: 'image/png',
      });
      expect(hits).toBe(false);
    });
  }
}
for (const kind of ['theme', 'week']) {
  test(`EDU-92 ${kind} chỉ nhấn mạnh Lưu khi đang soạn`, async ({ page }) => {
    await openEditor(page, kind);
    await revealSave(page);
    await expect(page.locator('.responsive-toolbar .btn--primary:visible')).toHaveText(['Lưu']);
  });
}
test('EDU-79 chuyển sáu tab bằng bàn phím ở 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await openEditor(page, 'week');
  const tabs = page.getByRole('tablist', { name: 'Kế hoạch tuần và ngày' }).getByRole('tab');
  await expect(tabs).toHaveCount(6);
  await tabs.first().focus();
  for (const [key, index] of [
    ['ArrowRight', 1],
    ['End', 5],
    ['Home', 0],
  ]) {
    await page.keyboard.press(key);
    await expect(tabs.nth(index)).toBeFocused();
    await expect(tabs.nth(index)).toBeInViewport();
    await expect(tabs.nth(index)).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', await tabs.nth(index).getAttribute('id'));
  }
});
test('EDU-22 đổi tab giữ bản soạn, Ctrl+S lưu, mở lại đúng dữ liệu', async ({ page }) => {
  test.skip(!process.env.E2E_PG_DB?.startsWith('eduqa_'), 'Chỉ ghi trên bản sao eduqa_');
  await openEditor(page, 'week');
  const tabs = page.getByRole('tablist', { name: 'Kế hoạch tuần và ngày' }).getByRole('tab');
  await tabs.nth(1).click();
  const input = page.getByLabel('1. Hoạt động học – hoạt động của cô dòng 1', { exact: true });
  const value = '[E2E] Cùng trẻ đọc thơ ' + Date.now();
  await input.fill(value);
  await tabs.first().click();
  await tabs.nth(1).click();
  await expect(input).toHaveValue(value);
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/class-docs/day/'));
  await page.keyboard.press('Control+s');
  expect((await saved).status()).toBe(200);
  await page.reload();
  await clickAction(page, /^(Chỉnh sửa|Soạn)$/);
  await tabs.nth(1).click();
  await expect(input).toHaveValue(value);
});
for (const width of [375, 1024, 1280, 1366, 1440, 1536, 1920]) {
  test('UI-DAY-01 tiêu đề cột không đè nhau ở ' + width, async ({ page }, info) => {
    await page.setViewportSize({ width, height: 900 });
    const errors = [];
    page.on('console', (msg) => {
      if (/validateDOMNesting|cannot be a child of <tbody>/i.test(msg.text())) errors.push(msg.text());
    });
    await openEditor(page, 'week');
    await page.getByRole('tab', { name: /Thứ 2/ }).click();
    const heads = page.locator('.ga-day-activity-tables th').filter({ hasText: 'Hoạt động của cô' });
    await expect(heads.first()).toBeAttached();
    await heads.first().scrollIntoViewIfNeeded();
    const tables = page.locator('.ga-day-activity-tables');
    if (width >= 768) {
      expect(await tables.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await expect(tables.locator('thead th').first()).toHaveCSS('position', 'sticky');
    } else {
      await expect(tables).toHaveCSS('overflow-x', 'auto');
    }
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const metrics = await heads.evaluateAll((nodes) =>
      nodes.map((th) => {
        const other = th.nextElementSibling;
        const measure = (el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return [...range.getClientRects()].map((r) => ({ left: r.left, right: r.right, top: r.top, bottom: r.bottom }));
        };
        const overlap = measure(th).some((a) =>
          measure(other).some((b) => a.right > b.left + 1 && b.right > a.left + 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1),
        );
        return { width: th.clientWidth, other: other.clientWidth, overlap };
      }),
    );
    info.annotations.push({ type: 'metrics', description: JSON.stringify(metrics) });
    await info.attach('columns-' + width, { body: await page.screenshot({ animations: 'disabled' }), contentType: 'image/png' });
    expect(metrics).toHaveLength(4);
    expect(metrics.filter((m) => m.overlap || Math.min(m.width, m.other) < 120)).toEqual([]);
    await expect(page.locator('.ga-day-activity-tables tbody > div')).toHaveCount(0);
    expect(errors).toEqual([]);
    await checkYear(page);
  });
}

async function checkYear(page) {
  const select = page.locator('.header__year-select');
  const label = page.locator('.header__year-label');
  const year = (await select.locator('option:checked').innerText()).split(' · ')[0];
  await expect(label).toContainText(year);
  await expect(label).toBeInViewport({ ratio: 1 });
  const icon = page.locator('.header__year > svg').last();
  await expect(icon).toBeInViewport({ ratio: 1 });
  const box = await label.boundingBox();
  expect(box.x + box.width).toBeLessThanOrEqual((await icon.boundingBox()).x);
}

test('UI-02 chuyển năm học ở 375px', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 900 });
  await login(page, teacher);
  const select = page.locator('.header__year-select');
  await expect(select.locator('option').nth(1)).toBeAttached();
  await expect(select).not.toHaveValue('');
  const current = await select.inputValue();
  const next = await select.locator('option:not(:checked)').first().getAttribute('value');
  for (const value of [next, current]) {
    await select.selectOption(value);
    await expect(select).toHaveValue(value);
    await checkYear(page);
  }
});

test('FE-01 nhấc và hủy kéo hàng bằng bàn phím trong bảng ngày', async ({ page }) => {
  await openEditor(page, 'week');
  await page.getByRole('tab', { name: /Thứ 2/ }).click();
  const handle = page.locator('.ga-day-activity-tables .drag-handle').first();
  await expect(handle).toBeVisible();
  const id = await handle.getAttribute('aria-describedby');
  await expect(page.locator('body > [id="' + id + '"]')).toContainText('Nhấn Space');
  await handle.press('Space');
  await expect(page.locator('.sortable-overlay')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('.sortable-overlay')).toHaveCount(0);
});
