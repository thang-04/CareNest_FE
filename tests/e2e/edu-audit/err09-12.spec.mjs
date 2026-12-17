// Bản sao local mới, dữ liệu lớp 6 và năm 3. Chạy một worker theo thứ tự S08 → S10 → S22 → S35 → S36.
import JSZip from 'jszip';
import { test, expect } from '@playwright/test';
import { login, spaGo, clickAction, pickYear } from '../support/ui.mjs';
import { api, USERS, sql, editHeaders, newSession, yearPlanBody, ids, teamLeaderOf, addTeamLeader } from '../support/realBe.mjs';
const { teacher1: t, teacher2: t2, principal: h, vp: v } = USERS,
  d = '/education-plans/class-docs',
  g = '/education-plans/goals';
const day = (s) => '/education/day-plans/6?week=' + s;
test.beforeEach(async ({ page }) => {
  page.setDefaultTimeout(7000);
});
test.beforeAll(() => {
  expect(process.env.E2E_PG_DB).toMatch(/^eduqa_all132_/);
  expect(sql('select current_database()')).toBe(process.env.E2E_PG_DB);
  expect(+sql("select count(*) from pg_stat_activity where datname=current_database() and application_name like '%JDBC%'")).toBeGreaterThan(
    0,
  );
});
const raw = (u, m, path, b, headers) => api(u, m, path, { body: b, headers });
async function call(m, path, b, u = t, headers) {
  let r = await raw(u, m, path, b, headers);
  expect(r.status, [m, path, r.status, r.errorCode, r.desc].join(' ')).toBeGreaterThanOrEqual(200);
  expect(r.status, [m, path, r.status, r.errorCode, r.desc].join(' ')).toBeLessThan(300);
  return r.data;
}
const get = (path, u) => call('GET', path, undefined, u),
  read = (u = t, query = '') => get(d + query, u);
const denied = (r) => expect([400, 403, 404, 409, 422], r.desc).toContain(r.status);
const proof = (x) => test.info().annotations.push({ type: 'actual', description: JSON.stringify(x) });
const findDoc = async (id, user = t, query = '') =>
  Object.values(await read(user, query))
    .filter(Array.isArray)
    .flat()
    .find((x) => x.id === id);
const ok = (r) => {
  expect(r.status, r.errorCode + ' ' + r.desc).toBeGreaterThanOrEqual(200);
  expect(r.status, r.errorCode + ' ' + r.desc).toBeLessThan(300);
  return r.data;
};
const goals = '/education-plans/goals';
const vp = USERS.vp;
const annual = async () => {
  const b = await yearPlanBody('[E2E] Kiểm chứng năm');
  b.planLevel = 'SCHOOL_YEAR';
  b.domains[0].rows[0].contents[0].themeKeys = [];
  b.domains[0].rows.unshift({ kind: 'group', text: 'Tự phục vụ', contents: [] });
  const iso = (d) => new Date(Date.UTC(2027, 8, d)).toISOString().slice(0, 10);
  b.themes = Array.from({ length: 9 }, (_, j) => ({
    key: 't' + j,
    name: 'Chủ đề ' + j,
    abbr: 'CT' + j,
    startDate: iso(6 + 14 * j),
    endDate: iso(17 + 14 * j),
    festivals: '',
    note: '',
  }));
  return b;
};
const create = (body, session = newSession()) => api(vp, 'POST', goals, { body, headers: editHeaders(session, 0) });
const action = (user, p, a, session = newSession(), note = '') =>
  api(user, 'POST', goals + '/' + p.id + '/' + a, { body: { note }, headers: editHeaders(session, p.revision) });
const fetchPlan = async (id, user = vp) => call('GET', goals + '/' + id, undefined, user);
const toRequest = (p) => ({
  planLevel: p.planLevel,
  planType: p.planLevel,
  schoolYearId: p.schoolYearId,
  ageGroupId: p.ageGroupId,
  title: p.title,
  description: p.description || '',
  curriculumSourcePlanId: p.curriculumSourcePlanId,
  domains: p.domains.map(({ domainId, rows }) => ({
    domainId,
    rows: rows.map(({ id, kind, text, contents, displayLabel }) => ({
      id,
      kind,
      text,
      displayLabel,
      contents: contents.map((c) => ({ id: c.id, text: c.text, themeKeys: c.themeIds.map(String) })),
    })),
  })),
  themes: p.themes.map((t) => ({ ...t, key: String(t.id) })),
  breaks: [],
  branchTemplates: [],
});
const updatePlan = async (u, p, change) => {
  const session = newSession();
  const lease = await action(u, p, 'start-editing', session);
  expect(lease.status, lease.desc).toBe(200);
  const fresh = await fetchPlan(p.id, u),
    body = toRequest(fresh);
  change(body);
  const result = await api(u, 'PUT', goals + '/' + p.id, { body, headers: editHeaders(session, fresh.revision) });
  expect(result.status, result.desc).toBe(200);
  const saved = await fetchPlan(p.id, u);
  await action(u, saved, 'finish-editing', session);
  return saved;
};
const goal = (p) => p.domains.flatMap((d) => d.rows).find((x) => x.kind === 'goal');

const init = () => {
  const { year, ageGroup } = ids();
  expect(year).toBe(3);
  sql(
    "update school_years set prep_date='2026-12-14',semester1_start='2027-09-06',semester1_end='2027-12-31',semester2_start='2028-01-03',semester2_end='2028-04-28' where id=3",
  );
  if (!teamLeaderOf(ageGroup, year)) addTeamLeader(t);
};
const delPlan = async (u, x, s = newSession()) => raw(u, 'DELETE', g + '/' + x.id, undefined, editHeaders(s, x.revision));
const list = async (level, u) => (await get(g + '?schoolYearId=3&planLevel=' + level + '&size=100', u)).items;
test('S08 QT-01 QT-02 QT-07 QT-09 NH-17 TO-01 TO-02 TO-16 gửi lặp và ban hành một lần', async () => {
  init();
  const b = await annual(),
    s = newSession(),
    x = ok(await create(b, s));
  const teams = async () => (await list('TEAM', t)).filter((y) => y.ageGroupId === 3);
  expect(await teams()).toHaveLength(0);
  for (const u of [t, t2, h]) {
    denied(await raw(u, 'GET', g + '/' + x.id));
    expect((await list('SCHOOL_YEAR', u)).some((y) => y.id === x.id)).toBe(false);
  }
  const hs = editHeaders(s, x.revision);
  const send = () => raw(v, 'POST', g + '/' + x.id + '/submit', { note: 'QA132' }, hs);
  ok(await send());
  const repeated = await send();
  let review = await fetchPlan(x.id);
  proof([repeated.status, review.history.map((y) => y.action)]);
  expect(review.history.filter((y) => y.action.toLowerCase().includes('submit'))).toHaveLength(1);
  denied(await raw(v, 'PUT', g + '/' + x.id, b, editHeaders(s, x.revision)));
  denied(await delPlan(v, review, s));
  denied(await action(v, review, 'issue'));
  denied(await action(h, review, 'return', newSession(), '  '));
  ok(await action(h, review, 'return', newSession(), 'Cần sửa'));
  const draft = await fetchPlan(x.id);
  expect(draft.lastReturnNote).toBe('Cần sửa');
  ok(await action(v, draft, 'start-editing', s));
  ok(await action(v, await fetchPlan(x.id), 'submit', s));
  review = await fetchPlan(x.id, h);
  const hdr = editHeaders(newSession(), review.revision);
  const issue = () => raw(h, 'POST', g + '/' + x.id + '/issue', { note: 'OK' }, hdr);
  ok(await issue());
  await issue();
  const team = await teams();
  expect(team).toHaveLength(1);
  expect(team[0].curriculumSourcePlanId).toBe(x.id);
  expect(team[0].status).toBe('DRAFT');
  denied(await delPlan(v, await fetchPlan(x.id)));
  const draftTeam = await fetchPlan(team[0].id, t);
  expect(goal(draftTeam).text).toBe(goal(review).text);
  expect(draftTeam.themes.map((y) => y.name)).toEqual(review.themes.map((y) => y.name));
  for (const u of [h, v, t2]) denied(await raw(u, 'GET', g + '/' + team[0].id));
});

const saveDoc = async (x, over = {}, u = t) => {
  const { version, dossierVersion, review, permissions, ...body } = x;
  if (x.kind === 'day')
    for (const k of Object.keys(body))
      if (!['classId', 'yearPlanId', 'themeId', 'weekStart', 'days', 'dayGoals', 'week'].includes(k)) delete body[k];
  const hdr = { 'X-Class-Doc-Version': String(version) };
  if (dossierVersion != null) hdr['X-Dossier-Version'] = String(dossierVersion);
  return raw(u, 'PUT', d + '/' + x.kind + '/' + x.id, { ...body, ...over }, hdr);
};
const dd = 'dd_6_2027-01-18',
  wp = 'wp_6_2027-01-18';
test('S10 TO-03 TO-04 TO-05 TO-16 QT-08 một dấu và quyền trong khi duyệt', async () => {
  const team = (await list('TEAM', t)).find((x) => x.ageGroupId === 3),
    s = newSession();
  const x = await fetchPlan(team.id, t);
  expect(x.status).toBe('DRAFT');
  const withTicks = await updatePlan(t, x, (b) => {
    const c = goal(b).contents;
    c[0].themeKeys = b.themes.slice(0, 2).map((y) => y.key);
    if (c.length === 1) c.push({ text: 'Dòng riêng', themeKeys: [] });
    else c[1].themeKeys = [];
  });
  const single = await updatePlan(t, withTicks, (b) => {
    goal(b).contents[0].themeKeys = b.themes.slice(0, 1).map((y) => y.key);
  });
  expect(goal(single).contents.map((c) => c.themeIds.length)).toEqual([1, 0]);
  ok(await action(t, single, 'start-editing', s));
  const incomplete = await action(t, await fetchPlan(team.id, t), 'submit', s);
  expect(incomplete.status).toBe(400);
  await action(t, await fetchPlan(team.id, t), 'finish-editing', s);
  const filled = await updatePlan(t, await fetchPlan(team.id, t), (b) => {
    const c = goal(b).contents;
    c[1].themeKeys = b.themes.slice(1).map((y) => y.key);
    c.push({ text: 'Chưa tích', themeKeys: [] });
  });
  ok(await action(t, filled, 'start-editing', s));
  const r = await action(t, await fetchPlan(team.id, t), 'submit', s);
  proof([r.status, r.errorCode, r.desc]);
  ok(r);
  const review = await fetchPlan(team.id, t);
  expect(review.status).toBe('REVIEW');
  for (const u of [h, t, v]) denied(await delPlan(u, review));
  denied(await action(t, review, 'issue'));
  denied(await action(h, review, 'issue'));
  ok(await action(v, await fetchPlan(team.id, v), 'issue'));
  const final = await fetchPlan(team.id, t);
  expect(final.status).toBe('APPROVED');
  for (const u of [h, t, v]) denied(await delPlan(u, final));
});
const by = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' }).first();
const go = async (page, url) => {
  await spaGo(page, url);
  await page.locator('main .ga-page').first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
};
const lessonPage = async (page, u) => {
  await login(page, u);
  await go(page, day('2027-01-18'));
  await page.getByRole('tab', { name: /Thứ 2/ }).click();
};
test('S22 TO-06 TO-13 PH-02 bản tổ đang dùng giữ nguyên khi nhận năm thay thế', async () => {
  const find = async (level, u) => (await list(level, u)).find((x) => x.ageGroupId === 3 && x.status === 'APPROVED' && x.current !== false);
  const source = await fetchPlan((await find('SCHOOL_YEAR', v)).id, v),
    team = await fetchPlan((await find('TEAM', t)).id, t);
  const ver = ok(await action(v, source, 'versions'));
  denied(await action(v, source, 'versions'));
  const saved = await updatePlan(v, await fetchPlan(ver.id), (body) => {
    goal(body).contents[0].text = 'Năm thay thế QA132';
  });
  expect((await fetchPlan(team.id, t)).curriculumSourcePlanId).toBe(source.id);
  const s = newSession();
  ok(await action(v, saved, 'start-editing', s));
  ok(await action(v, await fetchPlan(saved.id), 'submit', s));
  ok(await action(h, await fetchPlan(saved.id, h), 'issue'));
  const old = await fetchPlan(team.id, t),
    newTeam = (await list('TEAM', t)).find((y) => y.curriculumSourcePlanId === ver.id);
  proof({ old: old.status, new: newTeam?.status, oldSource: old.curriculumSourcePlanId });
  expect(old.status).toBe('APPROVED');
  expect(old.curriculumSourcePlanId).toBe(source.id);
  expect(newTeam.status).toBe('DRAFT');
  const pending = await fetchPlan(newTeam.id, t);
  expect(pending.permissions.canDelete).toBe(false);
  expect(goal(pending).contents.some((c) => c.text === 'Dòng riêng')).toBe(true);
  denied(await delPlan(t, pending));
});

const settle = async (page) => {
  await page.waitForTimeout(400);
  await expect(page.locator('main .state--loading,main .skeleton').first()).not.toBeVisible();
  await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {});
};
test('S26 QT-03 QT-05 QT-06 UI-02 lưu bằng bàn phím và kiểm tra phiên khác', async ({ page }) => {
  await login(page, t);
  await go(page, '/education/branches/6');
  await clickAction(page, 'Chỉnh sửa');
  const field = page.getByRole('textbox', { name: /^Ghi chú chủ đề nhánh/ }).last();
  const old = await field.inputValue(),
    marker = 'QA132 Ctrl S ' + Date.now();
  await field.fill(marker);
  const snapshot = async () => JSON.stringify(await findDoc('bp_6_2'));
  expect(await snapshot()).not.toContain(marker);
  const saved = page.waitForResponse((r) => r.url().endsWith('/branch/bp_6_2') && r.request().method() === 'PUT', { timeout: 6000 });
  await field.press('Control+s');
  expect((await saved).status()).toBe(200);
  expect(await snapshot()).toContain(marker);
  await expect(by(page, 'Lưu')).toBeDisabled();
  await expect(page.getByText(/Đã lưu lúc/).first()).toBeVisible();
  await page.reload();
  await clickAction(page, 'Chỉnh sửa');
  await expect(field).toHaveValue(marker);
  await field.fill(old);
  await clickAction(page, 'Lưu');
  await expect.poll(snapshot).not.toContain(marker);
});

test('S28 QT-05 QT-06 UI-02 mở lại bản chưa lưu, không tự ghi lên máy chủ', async ({ page }) => {
  await login(page, t);
  await go(page, '/education/branches/6');
  await clickAction(page, 'Chỉnh sửa');
  const marker = 'QA132 bản chưa lưu',
    field = page.getByRole('textbox', { name: /Ghi chú chủ đề nhánh/ }).last();
  const original = await field.inputValue();
  await field.fill(marker);
  await field.blur();
  await page.waitForTimeout(1800);
  let prompt = false;
  page.on('dialog', async (d) => {
    prompt = true;
    await d.accept();
  });
  await page.reload();
  await page.waitForTimeout(800);

  const dialog = page.getByRole('dialog', { name: /Khôi phục thay đổi/ });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await expect(field).toHaveValue(marker);
  const snapshot = async () => JSON.stringify(await findDoc('bp_6_2'));
  expect(await snapshot()).not.toContain(marker);
  await field.fill(marker + ' 2');
  await field.blur();
  await page.waitForTimeout(1500);
  await page.reload();
  await dialog.getByRole('button', { name: 'Bỏ', exact: true }).click();
  await page.reload();
  await clickAction(page, 'Chỉnh sửa');
  await expect(dialog).toHaveCount(0);
  await expect(field).toHaveValue(original);
  expect(await snapshot()).not.toContain(marker);
  proof({ prompt, restored: true, discarded: true });
});
const currentSource = async () =>
  fetchPlan((await list('SCHOOL_YEAR', v)).find((x) => x.ageGroupId === 3 && x.current && x.status === 'APPROVED').id);
test('S35 TO-07 TO-11 TO-12 kiểm dòng đổi nguồn ở chế độ xem và sửa', async ({ page }) => {
  const x = (await list('TEAM', t)).find((a) => a.ageGroupId === 3 && a.status === 'DRAFT');
  await login(page, t);
  await pickYear(page, '2027-2028');
  const path = '/education/goals/' + x.id;
  await spaGo(page, path);
  await settle(page);
  const keep = by(page, /Giữ dấu tích hiện tại/);
  await expect(keep).toHaveCount(0);
  proof((await page.locator('main').innerText()).slice(0, 270));
  await spaGo(page, path + '/edit');
  const cell = page.locator('.ga-source-review-cell').first();
  await expect(cell).toBeVisible();
  proof(await cell.evaluate((e) => [getComputedStyle(e).backgroundColor, e.innerText]));
  await keep.first().click();
  await expect(cell).not.toBeVisible();
  await page.reload();
  await settle(page);
  expect((await fetchPlan(x.id, t)).reviewItems.filter((y) => !y.resolved)).toEqual([]);
});

test('S36 TO-15 CN-01 QT-11 lớp đổi nguồn khi duyệt xong bản tổ', async () => {
  const x = (await list('TEAM', t)).find((a) => a.ageGroupId === 3 && a.status === 'DRAFT');
  const classes = async () => (await read(t, '?schoolYearId=3')).branchPlans.map((y) => y.id);
  const before = await classes();
  expect(before).not.toContain('bp_22_' + x.id);
  const s = newSession();
  ok(await action(t, await fetchPlan(x.id, t), 'start-editing', s));
  const first = await action(t, await fetchPlan(x.id, t), 'submit', s);
  proof([first.status, first.errorCode, first.desc]);
  ok(first);
  const privateRow = goal(await fetchPlan(x.id, t)).contents.find((c) => c.text === 'Dòng riêng');
  expect(privateRow.themeIds).toHaveLength(8);
  expect(goal(await currentSource()).contents.some((c) => c.text === 'Dòng riêng')).toBe(false);
  expect(await classes()).toEqual(before);
  const review = await fetchPlan(x.id, v);
  expect(review.permissions.canIssue).toBeTruthy();
  ok(await action(v, review, 'issue'));
  const after = await classes();
  proof([before, after]);
  expect(after).toContain('bp_22_' + x.id);
  expect((await fetchPlan(x.id, v)).permissions.canIssue).toBe(false);
});

const annualPage = async (page) => {
  const x =
    (await list('SCHOOL_YEAR', v)).find((a) => a.ageGroupId === 3 && a.status === 'DRAFT') ||
    ok(await action(v, await currentSource(), 'versions'));
  await login(page, v);
  await pickYear(page, '2027-2028');
  await spaGo(page, '/education/school-year-plans/' + x.id + '/edit');
  await expect(page.locator('#desc')).toBeEditable({ timeout: 13000 });
  return fetchPlan(x.id);
};
test('S39 NH-14 NH-15 NH-16 nhập Excel, CSV, giới hạn và hủy', async ({ page }) => {
  const src = await annualPage(page);
  const rows = [
    ['Lĩnh vực', 'Loại dòng', 'Mục tiêu', 'Nội dung', 'Chủ đề'],
    ['Phát triển thể chất', 'Mục tiêu', 'QA132 đọc bảng', 'Hoạt động QA132', 'CT0'],
  ];
  const z = new JSZip(),
    base = 'http://schemas.openxmlformats.org/',
    rel = base + 'officeDocument/2006/relationships',
    ss = base + 'spreadsheetml/2006/main';
  const link = (type, target) =>
    '<Relationships xmlns="' +
    base +
    'package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel +
    '/' +
    type +
    '" Target="' +
    target +
    '"/></Relationships>';
  z.file(
    '[Content_Types].xml',
    '<Types xmlns="' +
      base +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
  );
  z.file('_rels/.rels', link('officeDocument', 'xl/workbook.xml'));
  z.file('xl/_rels/workbook.xml.rels', link('worksheet', 'worksheets/sheet1.xml'));
  z.file(
    'xl/workbook.xml',
    '<workbook xmlns="' + ss + '" xmlns:r="' + rel + '"><sheets><sheet name="Data" sheetId="1" r:id="rId1"/></sheets></workbook>',
  );
  z.file(
    'xl/worksheets/sheet1.xml',
    '<worksheet xmlns="' +
      ss +
      '"><sheetData>' +
      rows
        .map(
          (r, i) =>
            '<row r="' +
            (i + 1) +
            '">' +
            r.map((v, j) => '<c r="' + 'ABCDE'[j] + (i + 1) + '" t="inlineStr"><is><t>' + v + '</t></is></c>').join('') +
            '</row>',
        )
        .join('') +
      '</sheetData></worksheet>',
  );
  const modal = page.getByRole('dialog', { name: 'Nhập file mục tiêu' }),
    apply = modal.getByRole('button', { name: /Áp dụng vào kế hoạch/ });
  for (const [name, buffer, valid] of [
    ['loi.txt', Buffer.from('test'), false],
    ['lon.csv', Buffer.alloc(2097153), false],
    ['mt.csv', Buffer.from(rows.map((x) => x.join(',')).join('\n')), true],
    ['mt.xlsx', await z.generateAsync({ type: 'nodebuffer' }), true],
  ]) {
    await by(page, /^Lấy và nhập nội dung/).click();
    await page.getByRole('menuitem', { name: 'Nhập file', exact: true }).click();
    await modal
      .locator('input[type=file]')
      .setInputFiles({
        name,
        buffer,
        mimeType: name.endsWith('.csv') ? 'text/csv' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
    if (valid) {
      await page.waitForTimeout(900);
      proof([name, await modal.innerText()]);
      await modal.getByRole('radio', { name: /Chỉ thay phần/ }).check();
      await expect(apply).toBeEnabled();
    } else {
      await expect(apply).toBeDisabled();
      await expect(modal).toContainText(name === 'lon.csv' ? /nhỏ hơn/ : /Chọn file/);
    }
    proof([name, (await modal.innerText()).slice(-350)]);
    await modal.getByRole('button', { name: 'Hủy', exact: true }).click();
  }
  const end = await fetchPlan(src.id);
  for (const k of ['revision', 'title', 'ageGroupId', 'status', 'history', 'domains', 'themes']) expect(end[k]).toEqual(src[k]);
});
test('S46 NH-16 CSV không có cột Chủ đề không được trả lỗi máy chủ', async ({ page }) => {
  await annualPage(page);
  await by(page, /^Lấy và nhập nội dung/).click();
  await page.getByRole('menuitem', { name: 'Nhập file', exact: true }).click();
  const dlg = page.getByRole('dialog'),
    res = page.waitForResponse(
      (r) => r.url().includes('education-plans') && r.request().method() === 'POST' && r.url().includes('preview'),
      { timeout: 7000 },
    );
  await dlg
    .locator('input[type=file]')
    .setInputFiles({
      name: 'missing.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from('Lĩnh vực,Loại dòng,Mục tiêu,Nội dung\nPhát triển thể chất,Mục tiêu,QA132 đọc bảng,Hoạt động QA132'),
    });
  const r = await res;
  proof([r.status(), new URL(r.url()).pathname]);
  expect(r.status()).toBe(200);
  const response = await r.json();
  expect((response.data ?? response).domains[0].rows[0].contents).toEqual([{ text: 'Hoạt động QA132', themes: [] }]);
});
test('S61 NG-07 NG-08 PH-05 tạo phần tuần riêng và dùng lại bài cùng tên', async ({ page }) => {
  const wk = await findDoc(wp);
  const grid = {
    ...wk?.grid,
    hoc: { ...wk?.grid?.hoc, days: Array.from({ length: 5 }, (_, i) => ({ subject: 'Vận động', topic: 'QA132 học ngày ' + i })) },
  };
  const week = { grid, picks: wk?.picks || {}, aims: wk?.aims || '', cards: [] };
  for (const id of [dd, 'dd_6_2027-01-25']) {
    const doc = await findDoc(id);
    const days = structuredClone(doc.days);
    for (const [i, day] of days.slice(0, 2).entries()) {
      day.sections.hoc.rows[0].teacher = id === dd ? '' : 'QA132 cô dạy ' + i;
      day.sections.hoc.aims = 'QA132 tự viết ' + id;
    }
    ok(await saveDoc(doc, { week, days }));
    const draft = await findDoc(id);
    expect(draft.week.grid.hoc.days).toEqual(grid.hoc.days);
    expect(draft.effectiveWeek).toBe('semester');
  }
  const base = await findDoc(dd);
  expect((await findDoc(wp))?.grid).toEqual(wk?.grid);
  await lessonPage(page, t);
  await clickAction(page, 'Chỉnh sửa');
  for (const label of [/Thứ 2/, /Thứ 3/]) {
    await page.getByRole('tab', { name: label }).click();
    const reuse = by(page, /Dùng lại bài đã soạn/);
    await reuse.click();
  }
  expect((await findDoc(dd)).days).toEqual(base.days);
  await page.keyboard.press('Control+s');
  await expect.poll(async () => (await findDoc(dd)).days[0].sections.hoc.rows[0].teacher).toBe('QA132 cô dạy 0');
  const saved = await findDoc(dd);
  expect(saved.days[1].sections.hoc.rows[0].teacher).toBe('QA132 cô dạy 1');
  expect(saved.days[0].sections.hoc.aims).toBe(base.days[0].sections.hoc.aims);
});
const rolePath = '/role-permissions',
  roles = async () =>
    (await get(rolePath, h))
      .filter((x) => x.editable)
      .map(({ role, permissions, configurablePermissions: c }) => ({ role, permissions: permissions.filter((x) => c.includes(x)) })),
  setRoles = (roles) => raw(h, 'PUT', rolePath, { roles, reason: 'QA local 132' });
const policy = (base, key, creators, reviewers) =>
  base.map(({ role, permissions }) => ({
    role,
    permissions: [
      ...permissions.filter((x) => !x.startsWith('EDU_' + key + '_')),
      ...(creators.includes(role) ? ['EDU_' + key + '_EDIT'] : []),
      ...(reviewers.includes(role) ? ['EDU_' + key + '_APPROVE'] : []),
    ],
  }));
const P = 'PRINCIPAL',
  V = 'VICE_PRINCIPAL';
test('S70 UI-02 UI-04 QT-06 QT-13 xung đột hai phiên nhập cùng lịch', async ({ page }) => {
  await login(page, t);
  await go(page, '/education/branches/6');
  await clickAction(page, 'Chỉnh sửa');
  const x = await findDoc('bp_6_2'),
    notes = page.locator('main textarea:visible');
  const first = notes.first();
  await first.fill('QA132 bản B');
  const arr = structuredClone(x.branches);
  arr.find((y) => y.themeId === 14).note = 'QA132 bản A';
  const patch = async (branches) => saveDoc(await findDoc(x.id), { branches, names: undefined, notes: undefined });
  ok(await patch(arr));
  try {
    const resp = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('class-docs/branch'), { timeout: 9000 });
    await page.keyboard.press('Control+s');
    const r = await resp;
    proof(r.status());
    expect(r.status()).toBe(409);
    await settle(page);
    expect((await findDoc(x.id)).branches.find((y) => y.themeId === 14).note).toBe('QA132 bản A');
    const boxes = await notes.evaluateAll((es) => es.map((e) => e.value));
    proof([boxes.includes('QA132 bản B'), (await page.locator('main').innerText()).slice(0, 160)]);
    expect(boxes).toContain('QA132 bản B');
    page.on('dialog', (dialog) => dialog.accept());
    await page.reload();
    await clickAction(page, 'Chỉnh sửa');
    await expect(page.getByRole('dialog', { name: /Khôi phục thay đổi/ })).toHaveCount(0);
    await expect(first).not.toHaveValue('QA132 bản B');
  } finally {
    ok(await patch(x.branches));
  }
});
test('S82 UI-04 QT-06 mất quyền khi đang sửa, không ghi đè máy chủ', async ({ page }) => {
  await login(page, t);
  await go(page, '/education/branches/6');
  await clickAction(page, 'Chỉnh sửa');
  const note = page.getByRole('textbox', { name: /^Ghi chú chủ đề nhánh/ }).last();
  const old = await findDoc('bp_6_2'),
    base = await roles();
  await note.fill('QA132 đổi quyền');
  try {
    ok(await setRoles(policy(policy(base, 'SEMESTER_PACKAGE', [V], [P]), 'THEME_PLAN', [V], [P])));
    const result = page.waitForResponse((r) => r.url().endsWith('/branch/bp_6_2') && r.request().method() === 'PUT', { timeout: 8000 });
    await note.press('Control+s');
    const r = await result;
    proof([r.status()]);
    expect([400, 403, 409]).toContain(r.status());
    await settle(page);
    proof([(await page.locator('main').innerText()).slice(0, 160), await note.count()]);
  } finally {
    ok(await setRoles(base));
  }
  expect((await findDoc(old.id)).branches).toEqual(old.branches);
  page.on('dialog', (dialog) => dialog.accept());
  await page.reload();
  await page
    .getByRole('dialog', { name: /Khôi phục thay đổi/ })
    .getByRole('button', { name: 'Khôi phục', exact: true })
    .click();
  await expect(note).toHaveValue('QA132 đổi quyền');
  expect((await findDoc(old.id)).branches).toEqual(old.branches);
});
