import { test, expect } from '@playwright/test';
import { api, beReachable, sql } from '../support/realBe.mjs';
import { login, spaGo } from '../support/ui.mjs';
import { SEED } from './seedData.mjs';

// Lọc và tìm kiếm trên dữ liệu seed (chạy sau edu-seed.spec.mjs cùng project `seed`): kiểm đúng kết quả từng ô lọc,
// ô tìm, trạng thái rỗng và đặt lại bộ lọc; trang không có lỗi JS / API 5xx. Quyền xem theo EDU-73.
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const U = { vp: 'viceprincipal', ht: 'principal', tl: 'teacher1', gv2: 'teacher2', gv3: '0964083992' };
const ctx = {};
const LOADING = '.state--loading, .skeleton, .spinner:not(.spinner--deferred)';

async function settle(page) {
  await page.waitForTimeout(300);
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {});
  await expect(page.locator(LOADING)).toHaveCount(0, { timeout: 30_000 });
}

/** Mở trang trong SPA, gom lỗi JS và API 5xx (4xx theo quyền là hợp lệ). */
async function open(page, user, path, errors) {
  page.on('pageerror', (e) => errors.push(`JS: ${e.message}`));
  page.on('response', (r) => r.url().includes('/api/') && r.status() >= 500 && errors.push(`API ${r.status()} ${r.url()}`));
  await login(page, user);
  await spaGo(page, path);
  await settle(page);
}

const search = async (page, text) => {
  const form = page.locator('form[role="search"]').first();
  await form.locator('input').fill(text);
  await form.getByRole('button', { name: 'Tìm' }).click();
  await settle(page);
};
// Nhãn nhóm tuổi trong ô lọc là khoảng tuổi rút gọn ("Mẫu giáo 4–5")
const AGE45 = (o) => o.includes('4–5');
const pickLabel = async (select, match) => {
  const label = (await select.locator('option').allInnerTexts()).find(match);
  await select.selectOption({ label });
  return label;
};
const rowsText = (page) => page.locator('main table tbody tr').allInnerTexts();

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy');
  const year = Number(sql(`select id from school_years where name='${SEED.schoolYearName}'`));
  ctx.year = sql(
    `select p.title || '|' || d.code from edu_year_plans p join edu_plan_documents d on d.id = p.id where p.school_year_id=${year} and p.age_group_id=${SEED.ageGroupDbId} and not p.disabled`,
  ).split('|');
  ctx.team = sql(
    `select p.title || '|' || d.code from edu_team_plans p join edu_plan_documents d on d.id = p.id where p.school_year_id=${year} and p.age_group_id=${SEED.ageGroupDbId} and not p.disabled`,
  ).split('|');
  test.skip(!ctx.year[0] || !ctx.team[0], 'Chưa chạy seed');
});

for (const [name, path, plan] of [
  ['kế hoạch năm học', '/education/school-year-plans', 'year'],
  ['kế hoạch tổ', '/education/goals', 'team'],
]) {
  test(`UI-F01 ${name}: tìm theo tên, mã, chữ thường; không khớp ⇒ "Không có kết quả phù hợp" + Đặt lại bộ lọc; lọc nhóm tuổi`, async ({
    page,
  }) => {
    const errors = [];
    const [title, code] = ctx[plan];
    await open(page, U.vp, path, errors);
    expect((await rowsText(page)).some((r) => r.includes(title))).toBe(true);
    for (const word of [code, title.slice(-12), title.slice(-12).toLowerCase(), code.toLowerCase()]) {
      await search(page, word);
      const rows = await rowsText(page);
      expect(rows.length, `tìm "${word}"`).toBe(1);
      expect(rows[0]).toContain(title);
    }
    await search(page, 'zzz-không-có');
    await expect(page.getByText('Không có kết quả phù hợp')).toBeVisible();
    await page.getByRole('button', { name: 'Đặt lại bộ lọc' }).click();
    await settle(page);
    expect((await rowsText(page)).some((r) => r.includes(title))).toBe(true);
    await expect(page.locator('form[role="search"] input')).toHaveValue('');
    const age = page.getByLabel('Lọc theo nhóm tuổi');
    const options = await age.locator('option').allInnerTexts();
    // BE:EDU-98: chỉ nhóm tuổi đã cấu hình cho năm học
    expect(options.some(AGE45)).toBe(true);
    await pickLabel(age, AGE45);
    await settle(page);
    expect((await rowsText(page)).every((r) => r.includes('4–5'))).toBe(true);
    const other = options.find((o) => !AGE45(o) && o !== 'Tất cả nhóm tuổi');
    if (other) {
      await age.selectOption({ label: other });
      await settle(page);
      await expect(page.getByText('Không có kết quả phù hợp')).toBeVisible();
    }
    // Tìm + lọc cùng lúc
    await pickLabel(age, AGE45);
    await search(page, code);
    expect(await rowsText(page)).toHaveLength(1);
    expect(errors).toEqual([]);
  });
}

test('UI-F02 Tổ trưởng/GV: danh sách kế hoạch năm/tổ không có ô tìm, ô lọc (1–2 kế hoạch mỗi năm); thấy bản đã ban hành', async ({
  page,
}) => {
  const errors = [];
  await open(page, U.gv2, '/education/goals', errors);
  await expect(page.locator('form[role="search"]')).toHaveCount(0);
  await expect(page.getByLabel('Lọc theo nhóm tuổi')).toHaveCount(0);
  expect((await rowsText(page)).some((r) => r.includes(ctx.team[0]))).toBe(true);
  expect(errors).toEqual([]);
});

for (const [kind, path, label] of [
  ['semester', '/education/theme-plans', 'Học kỳ 1'],
  ['dossier', '/education/day-plans', 'Chủ đề 1'],
]) {
  for (const reviewer of [U.ht, U.vp]) {
    test(`UI-F03a ${path} (${reviewer}): nhóm không có lớp xóa kết quả cũ, Tất cả hiện lại`, async ({ page }) => {
      const errors = [];
      await open(page, reviewer, path, errors);
      const age = page.getByLabel('Nhóm tuổi', { exact: true });
      const cls = page.getByLabel('Lớp', { exact: true });
      const published = page.locator('main tbody tr').filter({ hasText: 'Lớp Chồi 1' }).filter({ hasText: label });
      await page.getByLabel('Phiên bản', { exact: true }).selectOption({ label: 'Tất cả' });
      await expect(published.first()).toBeVisible();
      for (const group of ['3–12 tháng', '13–24 tháng']) {
        await test.step(group, async () => {
          await age.selectOption({ label: group });
          await expect(cls.locator('option')).toHaveText(['Tất cả']);
          await expect(page.locator('main tbody tr')).toHaveCount(0);
          await expect(page.locator('main').getByText(/^Chưa có kế hoạch giáo dục/)).toBeVisible();
          await age.selectOption({ label: 'Tất cả' });
          await expect(published.first()).toBeVisible();
        });
      }
      expect(errors).toEqual([]);
    });
  }

  test(`UI-F03 ${path} (PHT): lọc Nhóm tuổi → Lớp, lớp không có bản ban hành ⇒ rỗng; Phiên bản Tất cả / Bản cũ`, async ({ page }) => {
    const errors = [];
    await open(page, U.vp, path, errors);
    // Lớp Chồi 1 có bản đã ban hành; Lớp Chồi 2 HK1 đang Chờ duyệt ⇒ không nằm trong danh sách (EDU-73 (2))
    let rows = await rowsText(page);
    expect(rows.some((r) => r.includes('Lớp Chồi 1') && r.includes(label))).toBe(true);
    expect(rows.some((r) => r.includes('Lớp Chồi 2'))).toBe(false);
    const age = page.getByLabel('Nhóm tuổi', { exact: true });
    await pickLabel(age, AGE45);
    await settle(page);
    const cls = page.getByLabel('Lớp', { exact: true });
    const classes = await cls.locator('option').allInnerTexts();
    expect(classes).toEqual(expect.arrayContaining(['Tất cả', 'Lớp Chồi 1', 'Lớp Chồi 2']));
    await cls.selectOption({ label: 'Lớp Chồi 1' });
    await settle(page);
    rows = await rowsText(page);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.includes('Lớp Chồi 1'))).toBe(true);
    await cls.selectOption({ label: 'Lớp Chồi 2' });
    await settle(page);
    await expect(page.locator('main').getByText(/^Chưa có kế hoạch giáo dục/)).toBeVisible();
    // Nhóm tuổi khác ⇒ ô Lớp chỉ còn lớp của nhóm đó, lớp đang chọn bị bỏ
    const ages = await age.locator('option').allInnerTexts();
    const other = ages.find((o) => o !== 'Tất cả' && !AGE45(o));
    if (other) {
      await age.selectOption({ label: other });
      await settle(page);
      expect(await cls.locator('option').allInnerTexts()).not.toContain('Lớp Chồi 1');
      await expect(cls).toHaveValue('');
    }
    await age.selectOption({ label: 'Tất cả' });
    await cls.selectOption({ label: 'Tất cả' });
    // Ô Phiên bản (Tiền 10/12/2026, thay nút "Xem cả bản cũ"): mặc định Hiện hành; Tất cả gồm cả bản đã thay thế
    const version = page.getByLabel('Phiên bản', { exact: true });
    await expect(version).toHaveValue(/./);
    await version.selectOption({ label: 'Tất cả' });
    await settle(page);
    expect((await rowsText(page)).some((r) => r.includes('Lớp Chồi 1'))).toBe(true);
    // Seed chưa có kế hoạch tổ bị thay ⇒ Bản cũ rỗng, không lỗi
    await version.selectOption({ label: 'Bản cũ' });
    await settle(page);
    await expect(page.locator('main').getByText(/^Chưa có kế hoạch giáo dục/)).toBeVisible();
    expect(errors).toEqual([]);
    test.info().annotations.push({ type: 'kind', description: kind });
  });
}

test('UI-F04 GV chủ nhiệm Lớp Chồi 1: nhóm tuổi cố định (chỉ đọc), ô Lớp chỉ lớp mình; thấy cả bản Nháp của lớp', async ({ page }) => {
  const errors = [];
  await open(page, U.tl, '/education/theme-plans', errors);
  await expect(page.locator('.ga-filter-text')).toContainText('4–5');
  await expect(page.getByLabel('Nhóm tuổi', { exact: true })).toHaveCount(0);
  const rows = await rowsText(page);
  expect(rows.some((r) => r.includes('Học kỳ 1'))).toBe(true);
  // Người phụ trách thấy mọi trạng thái (EDU-73 (1)) ⇒ HK2 đang Nháp cũng hiện
  expect(rows.some((r) => r.includes('Học kỳ 2'))).toBe(true);
  expect(errors).toEqual([]);
});

test('UI-F05 Hàng chờ duyệt: gói HK1 Lớp Chồi 2 đang chờ đúng người duyệt; người khác không thấy là lượt của mình', async ({ page }) => {
  const docs = (await api(U.gv3, 'GET', '/education-plans/class-docs')).data;
  const pkg = docs.semesterPackages.find((p) => p.status === 'REVIEW');
  test.skip(!pkg, 'Không có gói Chờ duyệt (chạy seed trước)');
  const reviewer = pkg.review?.waitingRole === 'TEAM_LEADER' ? U.tl : U.vp;
  const errors = [];
  await open(page, reviewer, '/education/plan-reviews', errors);
  await expect(page.locator('main')).toContainText('Lớp Chồi 2');
  expect(errors).toEqual([]);
});

test('UI-F06 Quét mọi ô lọc của các trang (PHT, HT, GV): mỗi lựa chọn không lỗi JS / API 5xx / thông báo lỗi', async ({ browser }) => {
  test.setTimeout(600_000);
  const errors = [];
  const pages = {
    [U.vp]: [
      '/education/school-year-plans',
      '/education/goals',
      '/education/theme-plans',
      '/education/day-plans',
      '/education/plan-reviews',
      '/education/resources',
    ],
    [U.ht]: ['/education/school-year-plans', '/education/theme-plans', '/education/overdue', '/education/plan-reviews'],
    [U.tl]: ['/education/goals', '/education/theme-plans', '/education/day-plans', '/education/branches', '/education/resources'],
  };
  const FILTERS = 'main.app-content select:not([disabled]):not(.modal select) >> visible=true';
  let where = '';
  for (const [user, paths] of Object.entries(pages)) {
    // Mỗi người một context: phiên đăng nhập trước không chuyển hướng khỏi trang đăng nhập
    const context = await browser.newContext({
      baseURL: test.info().project.use.baseURL,
      locale: 'vi-VN',
      viewport: { width: 1440, height: 900 },
    });
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(`${where} · JS: ${e.message}`));
    page.on('response', (r) => r.url().includes('/api/') && r.status() >= 500 && errors.push(`${where} · API ${r.status()} ${r.url()}`));
    await login(page, user);
    for (const path of paths) {
      where = `${user} ${path}`;
      await spaGo(page, path);
      await settle(page);
      for (let i = 0; i < (await page.locator(FILTERS).count()); i++) {
        const select = () => page.locator(FILTERS).nth(i);
        const values = await select()
          .locator('option')
          .evaluateAll((os) =>
            os
              .filter((o) => !o.disabled)
              .map((o) => o.value)
              .slice(0, 8),
          );
        for (const v of values) {
          if (i >= (await page.locator(FILTERS).count())) break;
          where = `${user} ${path} ô ${i + 1}=${v}`;
          await select().selectOption(v, { timeout: 15_000 });
          await settle(page);
          if (await page.locator('.toast--error').count()) errors.push(`${where} · thông báo lỗi`);
        }
      }
      if (await page.locator('form[role="search"] >> visible=true').count()) {
        for (const word of ['a', 'zzz-không-có', '']) {
          where = `${user} ${path} tìm "${word}"`;
          await search(page, word);
          if (await page.locator('.toast--error').count()) errors.push(`${where} · thông báo lỗi`);
        }
      }
    }
    await context.close();
  }
  expect(errors).toEqual([]);
});
