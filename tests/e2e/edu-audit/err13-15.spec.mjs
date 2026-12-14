// ERR13–ERR15 trên backend thật + bản sao database hủy được (xem README.md).
import { test, expect } from '@playwright/test';
import { login, spaGo, clickAction, pickYear } from '../support/ui.mjs';
import { api, USERS, sql, newSession, editHeaders, yearPlanBody } from '../support/realBe.mjs';

const { teacher1: t, principal: h, viceprincipal, vp = viceprincipal } = USERS;
const config = '/education-plans/config';
const goals = '/education-plans/goals';
const docs = '/education-plans/class-docs';

const raw = (user, method, path, body) => api(user, method, path, { body });
async function get(path, user) {
  const r = await raw(user, 'GET', path);
  expect(r.status, `${path} ${r.desc}`).toBe(200);
  return r.data;
}
const findDoc = async (id, user = t) =>
  Object.values(await get(docs, user))
    .filter(Array.isArray)
    .flat()
    .find((x) => x.id === id);
const settle = async (page) => {
  await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(500);
};
const go = async (page, path) => {
  await spaGo(page, path);
  await page.locator('main .ga-page').first().waitFor({ timeout: 15000 });
  await settle(page);
};
const setPrepDate = (date) => sql(`update school_years set prep_date='${date}' where id=3`);
const configBody = (cfg, labels) => ({
  domainLabels: { ...Object.fromEntries(cfg.domains.map((d) => [d.name, d.displayLabel || d.name])), ...labels },
  extraDomains: cfg.domains.filter((d) => !d.standard).map((d) => d.name),
  weekRows: cfg.weekRows,
  signers: cfg.signers,
});

test.beforeAll(() => {
  expect(process.env.E2E_PG_DB).toMatch(/^eduqa_err1315/);
  expect(sql('select current_database()')).toBe(process.env.E2E_PG_DB);
});
test.beforeEach(({ page }) => page.setDefaultTimeout(8000));

test('ERR13a ngoài thời gian chuẩn bị: khóa đổi tên trên web và API', async ({ page }) => {
  setPrepDate('2027-08-02');
  const cfg = await get(config, h);
  expect(cfg.canRenameDomains).toBe(false);
  const key = cfg.domains[0].name;
  const denied = await raw(h, 'PUT', config, configBody(cfg, { [key]: 'QA đổi ngoài hạn' }));
  expect([denied.status, denied.errorCode]).toEqual([409, expect.anything()]);
  expect(denied.desc).toContain('thời gian chuẩn bị năm học');

  await login(page, h);
  await go(page, '/education/settings');
  await clickAction(page, 'Chỉnh sửa');
  await expect(page.getByText('Chỉ đổi tên lĩnh vực được trong thời gian chuẩn bị năm học.')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Tên lĩnh vực I', exact: true })).toHaveCount(0);
});

test('ERR13b đang chuẩn bị: đổi được, hồ sơ đã ban hành giữ tên cũ khi xem và in', async ({ page }) => {
  const list = async () => (await get(`${goals}?schoolYearId=1&planLevel=SCHOOL_YEAR&size=100`, vp)).items;
  const published = (await list()).find((x) => x.status === 'APPROVED');
  expect(published, 'cần một kế hoạch năm đã ban hành').toBeTruthy();
  const cfg = await get(config, h);
  const key = cfg.domains[0].name;
  const before = cfg.domains[0].displayLabel || key;
  const marker = 'QA tên mới sau ban hành';
  setPrepDate('2026-12-01');
  try {
    await login(page, h);
    await go(page, '/education/settings');
    await clickAction(page, 'Chỉnh sửa');
    const name = page.getByRole('textbox', { name: 'Tên lĩnh vực I', exact: true });
    await name.fill(marker);
    await name.blur();
    const saved = page.waitForResponse((r) => r.url().includes('/education-plans/config') && r.request().method() === 'PUT');
    await page.keyboard.press('Control+s');
    expect((await saved).status()).toBe(200);
    expect((await get(config, h)).domains[0].displayLabel).toBe(marker);
    const plan = await get(`${goals}/${published.id}`, vp);
    expect(plan.review?.printSnapshot?.domainLabels, 'bản chụp giữ tên cũ').toBeTruthy();

    await page.context().clearCookies();
    await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
    await login(page, vp);
    await go(page, `/education/school-year-plans/${published.id}`);
    await expect(page.locator('main th').first()).toBeVisible();
    const view = (await page.locator('main').innerText()).toLowerCase();
    await clickAction(page, 'Xuất file');
    const body = page.getByRole('dialog').frameLocator('iframe').locator('body');
    await expect(body).toContainText(/mục tiêu/i);
    const print = (await body.innerText()).toLowerCase();
    for (const text of [view, print]) {
      expect(text).not.toContain(marker.toLowerCase());
      expect(text).toContain(before.toLowerCase());
    }
  } finally {
    const r = await raw(h, 'PUT', config, configBody(await get(config, h), { [key]: before }));
    setPrepDate('2027-08-02');
    expect(r.status, r.desc).toBe(200);
  }
});

test('ERR14 nhập Word khác năm: gợi ý chỉ dời năm', async ({ page }) => {
  setPrepDate('2026-12-01');
  const drafts = async () =>
    (await get(`${goals}?schoolYearId=3&planLevel=SCHOOL_YEAR&size=100`, vp)).items.filter((x) => x.status === 'DRAFT');
  if (!(await drafts()).length) {
    const body = await yearPlanBody('[E2E] ERR14');
    body.planLevel = 'SCHOOL_YEAR';
    body.domains[0].rows[0].contents[0].themeKeys = [];
    body.themes = [];
    const r = await api(vp, 'POST', goals, { body, headers: editHeaders(newSession(), 0) });
    expect(r.status, r.desc).toBeLessThan(300);
  }
  const draft = (await drafts())[0];
  const table = (rows) => `<table>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
  const age = draft.ageGroupId === 3 ? '4-5 tuổi' : draft.ageGroupId === 4 ? '5-6 tuổi' : '3-4 tuổi';
  const html = `<html><head><meta charset="utf-8"></head><body><p>KẾ HOẠCH GIÁO DỤC NĂM HỌC 2026-2027</p><p>Độ tuổi ${age}</p>${table([
    ['Lĩnh vực', 'Loại dòng', 'Mục tiêu', 'Nội dung', 'Chủ đề'],
    ['Phát triển thể chất', 'Mục tiêu', 'QA học', 'QA đi bộ', 'TM'],
  ])}${table([
    ['STT', 'Tên chủ đề', 'Viết tắt', 'Lễ hội', 'Từ ngày', 'Đến ngày', 'Ghi chú'],
    ['1', 'Trường mới', 'TM', 'Khai giảng', '07/09/2026', '18/09/2026', 'Ghi chú'],
  ])}</body></html>`;
  try {
    await login(page, vp);
    await pickYear(page, '2027-2028');
    await spaGo(page, `/education/school-year-plans/${draft.id}/edit`);
    await expect(page.locator('#desc')).toBeEditable({ timeout: 15000 });
    await page
      .getByRole('button', { name: /^Lấy và nhập nội dung/ })
      .first()
      .click();
    await page.getByRole('menuitem', { name: 'Nhập file', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.locator('input[type=file]').setInputFiles({ name: 'qa.doc', mimeType: 'application/msword', buffer: Buffer.from(html) });
    await dialog.getByRole('button', { name: /Áp dụng vào kế hoạch/ }).click();
    await settle(page);
    if (await page.getByRole('dialog').count()) await page.getByRole('dialog').getByRole('button').last().click();
    const row = page.getByLabel('Từ ngày chủ đề 1', { exact: true }).locator('xpath=ancestor::tr[1]');
    await expect(row).toContainText('07/09/2026');
    await row.getByRole('button', { name: 'Áp dụng', exact: true }).click();
    await expect(row).toContainText('07/09/2027');
    await expect(row).toContainText('18/09/2027');
  } finally {
    setPrepDate('2027-08-02');
  }
});

test('ERR15 đổi tên thẻ rồi mở lại: ô tuần dùng tên mới', async ({ page }) => {
  const theme = await findDoc('tp_6_11');
  const weekId = 'wp_6_2026-12-14';
  const before = await findDoc(weekId);
  const picked = Object.values(before.picks).flat();
  const card = theme.activities.find((a) => picked.some((p) => p.cardId === a.id));
  expect(card, 'cần một thẻ đang được xếp ở tuần 1').toBeTruthy();
  const renamed = `QA thẻ sửa ${Date.now() % 100000}`;

  await login(page, t);
  await go(page, '/education/class/6/themes/11');
  await clickAction(page, 'Chỉnh sửa');
  await page
    .getByRole('button', { name: new RegExp(`^Sửa hoạt động .*${card.name.slice(0, 20).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').first().fill(renamed);
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  const saved = page.waitForResponse((r) => r.url().includes('/class-docs/theme/') && r.request().method() === 'PUT');
  await page.keyboard.press('Control+s');
  expect((await saved).status()).toBe(200);

  const after = await findDoc(weekId);
  const picks = Object.values(after.picks)
    .flat()
    .filter((p) => p.cardId === card.id);
  expect(picks.length).toBeGreaterThan(0);
  for (const p of picks) expect(p.text).toContain(renamed);
  if (after.grid) expect(JSON.stringify(after.grid)).toContain(renamed);

  await page.getByRole('tab', { name: /^Tuần 1/ }).click();
  await settle(page);
  const values = await page
    .locator('main')
    .evaluate((main) =>
      [
        main.innerText,
        ...[...main.querySelectorAll('textarea,input')].map((e) => e.value),
        ...[...main.querySelectorAll('[title]')].map((e) => e.title),
      ].join('\n'),
    );
  expect(values).toContain(renamed);
  await page
    .locator('main table')
    .first()
    .screenshot({ path: test.info().outputPath('week.png') });
  await page.screenshot({ path: test.info().outputPath('week-full.png'), fullPage: true });
});

test('ERR15 ô tuần có chữ: xếp thẻ vào ô, đổi tên thẻ, chữ trong ô đổi theo, chữ gõ tay giữ nguyên', async ({ page }) => {
  const theme = await findDoc('tp_6_11');
  const card = theme.activities.find((a) => a.slot === 'hoc' && !a.legacy);
  const weekId = 'wp_6_2026-12-14';
  const week = await findDoc(weekId);
  const day = week.grid.hoc.days.findIndex((cell, i) => !cell.topic && !week.picks[`hoc.${i}`]?.length);
  expect(day, 'cần ô học trống trong tuần 1').toBeGreaterThanOrEqual(0);
  expect(card, 'cần thẻ học của chủ đề 11').toBeTruthy();
  const typed = `Cô tự gõ thêm ${Date.now()}`;
  const renamed = `QA ô tuần ${Date.now() % 100000}`;
  const save = async (kind) => {
    const saved = page.waitForResponse((r) => r.url().includes(`/class-docs/${kind}/`) && r.request().method() === 'PUT');
    await page.keyboard.press('Control+s');
    expect((await saved).status()).toBe(200);
    await settle(page);
  };

  await login(page, t);
  await go(page, '/education/class/6/themes/11');
  await clickAction(page, 'Chỉnh sửa');
  await page.getByRole('tab', { name: /^Tuần 1/ }).click();
  await settle(page);
  const row = page.locator('main tr').filter({ has: page.getByText('Hoạt động học', { exact: true }) }).first();
  const line = (n) => page.getByLabel(`Đề tài Thứ ${day + 2}, dòng ${n}`, { exact: true });
  const cell = row.locator('td').filter({ has: line(1) });
  await cell.locator('select').selectOption(String(card.id));
  const topic = line(1);
  await expect(topic).toHaveValue(card.name);
  await topic.click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type(typed);
  await expect(line(2)).toHaveValue(typed);
  await save('week');
  expect(JSON.stringify((await findDoc(weekId)).grid)).toContain(card.name.split(':').pop().trim().slice(0, 30));

  await page.getByRole('tab', { name: 'Kế hoạch chủ đề' }).click();
  await settle(page);
  await page
    .getByRole('button', { name: /^Sửa hoạt động / })
    .filter({ hasText: card.name.slice(0, 30) })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('textbox').first().fill(renamed);
  await dialog.getByRole('button', { name: 'Lưu', exact: true }).click();
  await save('theme');

  const savedWeek = await findDoc(weekId);
  expect(savedWeek.grid.hoc.days[day].topic.split('\n').slice(0, 2)).toEqual([renamed, typed]);
  expect(savedWeek.picks[`hoc.${day}`].some((p) => p.cardId === card.id)).toBe(true);
  await page.getByRole('tab', { name: /^Tuần 1/ }).click();
  await expect(topic).toHaveValue(renamed);
  await expect(line(2)).toHaveValue(typed);
  await row.screenshot({ path: test.info().outputPath('week-row.png') });
});
