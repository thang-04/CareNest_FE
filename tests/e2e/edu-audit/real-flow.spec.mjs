import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { api, USERS, sql, editHeaders, newSession, yearPlanBody, ids, addTeamLeader, teamLeaderOf } from '../support/realBe.mjs';
import { login, spaGo, clickAction } from '../support/ui.mjs';

// Dữ liệu dev 2026-27. Mỗi đợt dùng một bản sao có thể bỏ sau kiểm thử.
const teacher = USERS.teacher1;
const docs = '/education-plans/class-docs';
const library = '/education-plans/resources';
const media = docs + '/day/dd_6_2027-01-18/learning-resources';
const marker = '[QA] Ghi chú hai tuần – lớp Chồi 1';
const branchName = 'Động vật nuôi trong gia đình';
const call = async (method, path, body, user = teacher) => {
  const r = await api(user, method, path, { body });
  expect(r.status, r.desc).toBeGreaterThanOrEqual(200);
  expect(r.status, r.desc).toBeLessThan(300);
  return r.data;
};
const read = () => call('GET', docs);
const branch = (d) => d.branchPlans.find((b) => b.id === 'bp_6_2');
const target = (b) => b.branches.find((x) => x.startDate === '2027-01-18');
const shot = async (page, info, name) =>
  info.attach(name, {
    contentType: 'image/png',
    body: await page.screenshot({ animations: 'disabled', mask: [page.locator('.sidebar__user')] }),
  });
const day = (w) => '/education/day-plans/6?week=' + w;
const edit = async (page) => {
  await login(page, teacher);
  await spaGo(page, '/education/branches/6');
  await clickAction(page, 'Chỉnh sửa');
  return page.locator('textarea').filter({ hasText: branchName }).first().locator('xpath=ancestor::tr');
};
const note = (row) => row.getByRole('textbox', { name: /^Ghi chú chủ đề nhánh/ });
test.beforeAll(async () => {
  expect(process.env.E2E_PG_DB).toMatch(/^eduqa_/);
  expect(sql('select current_database()')).toBe(process.env.E2E_PG_DB);
  expect(sql("select count(*) from pg_stat_activity where datname=current_database() and application_name like '%JDBC%'")).not.toBe('0');
  expect(target(branch(await read())).name).toBe(branchName);
});

test('R01 CF-08 EDU-54 policy có đủ bốn loại và thứ tự duyệt tăng dần', async () => {
  const level = ['TEACHER', 'TEAM_LEADER', 'VICE_PRINCIPAL', 'PRINCIPAL'];
  const cfg = await call('GET', '/education-plans/config', undefined, USERS.principal);
  expect(Object.keys(cfg.workflow.policies).sort()).toEqual(['branch', 'schoolYear', 'theme', 'year']);
  for (const { creators, reviewers } of Object.values(cfg.workflow.policies)) {
    expect(creators).toHaveLength(1);
    let rank = level.indexOf(creators[0]);
    expect(rank).toBeGreaterThanOrEqual(0);
    for (const role of reviewers) {
      expect(level.indexOf(role)).toBeGreaterThan(rank);
      rank = level.indexOf(role);
    }
  }
  expect(cfg.workflow.canConfigure).toBe(true);
  expect((await call('GET', '/education-plans/config')).workflow.canConfigure).toBe(false);
});
test('R02 EDU-118 NG-03 phân biệt ngày đã lưu và học kỳ chưa ban hành', async () => {
  const d = await read();
  expect(d.themeDossiers.find((x) => x.id === 'ds_6_12').dayComposeBlocked).toBe('SEMESTER_NOT_RELEASED');
  expect(d.dayPlans.find((x) => x.id === 'dd_6_2026-12-28').permissions.canEdit).toBe(true);
  expect(d.themeDossiers.find((x) => x.id === 'ds_6_13').dayComposeBlocked).toBeFalsy();
});
test('R03 QT-03 CN-02 CN-08 EDU-111 lưu nhánh hai tuần và kiểm tra phạm vi', async ({ page }, info) => {
  const before = await read(),
    a = branch(before),
    b = target(a);
  expect(b.endDate).toBe('2027-01-22');
  const row = await edit(page);
  await page.getByRole('button', { name: 'Xóa chủ đề nhánh Động vật sống trong rừng', exact: true }).click();
  await page.getByRole('button', { name: 'Xóa', exact: true }).click();
  const end = row.getByRole('button', { name: /^Đến ngày chủ đề nhánh/ });
  await end.click();
  const input = page.getByRole('textbox', { name: /^Gõ Đến ngày/ });
  await input.fill('29/01/2027');
  await input.press('Enter');
  await expect(end).toContainText('29/01/2027');
  await note(row).fill(marker);
  expect(target(branch(await read()))).toEqual(b);
  const put = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().endsWith('/branch/' + a.id));
  await clickAction(page, 'Lưu');
  expect((await put).status()).toBe(200);
  await expect(page.getByText(/Đã lưu lúc/)).toBeVisible();
  await page.reload();
  await clickAction(page, 'Chỉnh sửa');
  await expect(note(row)).toHaveValue(marker);
  await shot(page, info, 'branch');
  const d = await read();
  expect(target(branch(d))).toMatchObject({ key: b.key, note: marker, endDate: '2027-01-29' });
  expect(branch(d).branches.filter((x) => x.note === marker)).toHaveLength(1);
  expect(d.branchPlans.find((x) => x.classId === '3').branches).toEqual(before.branchPlans.find((x) => x.classId === '3').branches);
  expect(sql("select note from edu_branches where classroom_id=6 and start_date='2027-01-18' and end_date='2027-01-29'")).toBe(marker);
});
for (const [i, start, end] of [
  [4, '2027-01-18', '22/01/2027'],
  [5, '2027-01-25', '29/01/2027'],
  [6, '2027-02-15', '19/02/2027'],
]) {
  test('R0' + i + ' CN-08 EDU-111 trang ngày ' + start, async ({ page }, info) => {
    await login(page, teacher);
    await spaGo(page, day(start));
    await expect(page.locator('.ga-week-hero__meta').filter({ hasText: end })).toBeVisible();
    await page.getByRole('tab', { name: /Thứ 2/ }).click();
    const label = page.locator('.ga-week-hero__meta').filter({ hasText: 'Ghi chú tuần' });
    if (i === 6) await expect(label).toHaveCount(0);
    else {
      await expect(page.locator('.ga-week-hero__name')).toHaveText(branchName);
      await expect(label).toHaveText('Ghi chú tuần: ' + marker);
      expect(await label.evaluate((el) => el.isContentEditable || !!el.querySelector('input,textarea'))).toBe(false);
    }
    await shot(page, info, start);
  });
}
test('R07 XF-03 XF-04 CN-08 EDU-21 Word ngày không kèm ghi chú nhánh', async ({ page }, info) => {
  await login(page, teacher);
  await spaGo(page, day('2027-01-18'));
  await expect(page.getByText('Ghi chú tuần: ' + marker, { exact: true })).toBeVisible();
  await clickAction(page, 'Xuất file');
  const dlg = page.getByRole('dialog');
  await dlg.locator('.ga-export-name input').fill('QA-Choi1');
  const body = dlg.frameLocator('iframe').locator('body');
  await expect(body).toContainText('I. Chuẩn bị');
  await expect(body).not.toContainText(marker);
  const dl = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Xuất Word' }).click();
  const file = await dl;
  expect(file.suggestedFilename()).toBe('QA-Choi1.doc');
  const html = await readFile(await file.path(), 'utf8');
  expect(html).toContain('II. Tiến hành');
  expect(html).not.toContain(marker);
  expect(html).not.toMatch(/Kế hoạch điều chỉnh|Ghi chú tuần/);
  await shot(page, info, 'export');
});
test('R08 QT-06 EDU-70 lưu từ bản cũ không ghi đè lần lưu mới', async ({ page }) => {
  const orig = branch(await read());
  const row = await edit(page);
  await note(row).fill(marker + ' A');
  const req = page.waitForRequest((r) => r.method() === 'PUT' && r.url().endsWith('/branch/' + orig.id));
  await clickAction(page, 'Lưu');
  const sent = await req;
  await expect(page.getByText(/Đã lưu lúc/)).toBeVisible();
  const content = sent.postDataJSON();
  target(content).note = marker + ' B';
  const stale = await api(teacher, 'PUT', docs + '/branch/' + orig.id, {
    body: content,
    headers: { 'X-Class-Doc-Version': String(orig.version), 'X-Dossier-Version': String(orig.dossierVersion) },
  });
  expect(stale.status).toBe(409);
  expect(target(branch(await read())).note).toBe(marker + ' A');
});

const binding = (n = 18) => ({ activityKey: '2027-01-' + n + '#hoc', activityLabel: 'Hoạt động học' });
const link = (id, n = 18, url = 'https://youtu.be/' + id) => call('POST', media + '/links', { ...binding(n), url, title: 'QA ' + id });
const remove = (id) => call('DELETE', library + '/' + id);
const attached = async (id) => (await call('GET', media)).filter((x) => x.itemId === id);
const video = (i) => 'CnQA' + String(i).padStart(7, '0');

test('R09 HL-01 HL-09 EDU-84 EDU-88 kho cá nhân chỉ giáo viên và tách chủ sở hữu', async () => {
  for (const u of [USERS.principal, USERS.vp]) expect((await api(u, 'GET', library)).status).toBe(403);
  const { itemId } = await link(video(9));
  try {
    for (const u of [teacher, USERS.teacher2]) {
      const data = await call('GET', library + '?q=' + video(9), undefined, u);
      expect(data.items.some((x) => x.id === itemId)).toBe(u === teacher);
    }
  } finally {
    await remove(itemId);
  }
});
for (const [idx, pattern] of ['watch?v=', 'shorts/', 'embed/', 'live/'].entries()) {
  test('R' + (10 + idx) + ' HL-03 EDU-83 chuẩn hóa và dùng lại ' + pattern, async () => {
    const id = video(10 + idx),
      first = await link(id);
    try {
      const other = await link(id, 19, 'https://www.youtube.com/' + pattern + id);
      expect(other.itemId).toBe(first.itemId);
      expect(other.url).toBe('https://www.youtube.com/watch?v=' + id);
      expect(await attached(first.itemId)).toHaveLength(2);
    } finally {
      await remove(first.itemId);
    }
  });
}
test('R14 HL-03 EDU-83 Drive, Docs và từ chối link ngoài danh sách', async () => {
  for (const url of ['https://drive.google.com/file/d/qa-example/view', 'https://docs.google.com/document/d/qa-example/edit']) {
    const a = await link('Google', 18, url);
    expect(a.url).toContain('google.com');
    await remove(a.itemId);
  }
  for (const url of ['http://youtu.be/' + video(14), 'https://example.com/lesson', 'https://youtu.be/abc']) {
    const bad = await api(teacher, 'POST', media + '/links', { body: { ...binding(), url, title: 'QA invalid' } });
    expect(bad.status, bad.desc).toBe(400);
  }
});
test('R15 HL-07 HL-08 EDU-85 EDU-88 đổi tên, gỡ, xóa và kiểm tra nơi dùng', async () => {
  const a = await link(video(15));
  const item = library + '/' + a.itemId;
  await link(video(15), 19);
  const uses = await call('GET', item + '/usages');
  expect(uses.rows.map((row) => row.date).sort()).toEqual(['2027-01-18', '2027-01-19']);
  expect(uses.locked).toBe(false);
  await call('PATCH', item, { title: 'QA sửa tên' });
  expect((await attached(a.itemId)).map((v) => v.title)).toEqual(['QA sửa tên', 'QA sửa tên']);
  await call('DELETE', media + '/' + a.id);
  expect((await call('GET', item + '/usages')).rows).toHaveLength(1);
  await remove(a.itemId);
  expect(await attached(a.itemId)).toHaveLength(0);
  expect((await read()).dayPlans.find((v) => v.id === 'dd_6_2027-01-18').status).toBe('DRAFT');
});
test('R16 HL-04 EDU-82 giới hạn 20, không gắn trùng và giữ thứ tự', async () => {
  const list = [];
  try {
    const key = binding(20).activityKey;
    const rows = async () => (await call('GET', media)).filter((r) => r.activityKey === key);
    expect(await rows()).toHaveLength(0);
    for (let i = 0; i < 20; i++) list.push(await link(video(160 + i), 20));
    for (const id of [video(160), video(180)]) {
      await api(teacher, 'POST', media + '/links', { body: { ...binding(20), url: 'https://youtu.be/' + id, title: 'QA ' + id } });
      expect(await rows()).toHaveLength(20);
    }
    const ids = list.map((x) => x.id).reverse();
    await call('PUT', media + '/order', { activityKey: key, ids });
    expect((await rows()).map((x) => x.id)).toEqual(ids);
  } finally {
    for (const x of list) await remove(x.itemId);
  }
});
test('R17 HL-06 EDU-87 nhãn theo chủ đề tự bỏ khi tháo học liệu', async () => {
  const id = video(17);
  const a = await call('POST', media + '/links', {
    ...binding(21),
    url: 'https://youtu.be/' + id,
    title: 'QA ' + id,
    tags: { themeId: 13, themeName: 'Động vật', goalIds: [139] },
  });
  try {
    const find = async () => (await call('GET', library + '?q=' + id)).items.find((x) => x.id === a.itemId);
    const saved = await find();
    expect(saved.tags.length).toBeGreaterThan(0);
    await call('DELETE', media + '/' + a.id);
    expect((await find()).tags.length).toBeLessThan(saved.tags.length);
  } finally {
    await remove(a.itemId);
  }
});

test('R18 HL-07 EDU-88 đối chiếu số mục và hộp Nơi đang dùng', async ({ page }, info) => {
  const tagged = (n) =>
    call('POST', media + '/links', {
      ...binding(n),
      title: 'QA ' + video(18),
      url: 'https://youtu.be/' + video(18),
      tags: { themeId: 13, themeName: 'Động vật', goalIds: [139] },
    });
  const a = await tagged(18);
  await tagged(19);
  try {
    await login(page, teacher);
    await spaGo(page, '/education/resources');
    const btn = page.getByRole('button', { name: 'Nơi đang dùng QA ' + video(18) + ': 2 mục' });
    await btn.click({ timeout: 9000 });
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    await expect(modal.getByText(/Đang kiểm tra/)).toHaveCount(0);
    await shot(page, info, 'usages');
    await expect(modal).not.toContainText('Học liệu chưa gắn vào giáo án nào.', { timeout: 1200 });
    await expect(modal).toContainText('18/01/2027');
    await expect(modal).toContainText('19/01/2027');
  } finally {
    await remove(a.itemId);
  }
});
test('R19 HL-08 EDU-85 đổi tên, tháo một mục, xóa khỏi kho giữ nháp', async () => {
  const a = await link(video(19));
  await link(video(19), 19);
  await call('PATCH', library + '/' + a.itemId, { title: 'QA sửa tên' });
  expect((await attached(a.itemId)).map((v) => v.title)).toEqual(['QA sửa tên', 'QA sửa tên']);
  await call('DELETE', media + '/' + a.id);
  expect(await attached(a.itemId)).toHaveLength(1);
  await remove(a.itemId);
  expect(await attached(a.itemId)).toHaveLength(0);
  expect((await read()).dayPlans.find((v) => v.id === 'dd_6_2027-01-18').status).toBe('DRAFT');
});
test('R20 EDU-117 giáo viên chỉ lấy năm ngày của lớp, ẩn hoạt động nháp', async () => {
  const path = '/classes/6/teaching-activities?weekStart=2027-01-18';
  const res = await call('GET', path);
  expect(res.days).toHaveLength(5);
  for (const [i, v] of res.days.entries()) {
    expect(v.date).toBe('2027-01-' + (18 + i));
    expect(v.activities).toEqual([]);
  }
});
test('R21 TO-02 CF-04 EDU-12 EDU-91 tổ liên kết bản năm đã ban hành cùng tuổi, hai cơ sở dùng chung', async () => {
  const d = await read(),
    a = branch(d);
  expect(new Set(d.classes.map((c) => c.campusId)).size).toBeGreaterThan(1);
  expect(d.branchPlans.find((x) => x.classId === '3').yearPlanId).toBe(a.yearPlanId);
  const team = await call('GET', '/education-plans/goals/' + a.yearPlanId);
  const annual = await call('GET', '/education-plans/goals/' + team.curriculumSourcePlanId, undefined, USERS.vp);
  expect(team).toMatchObject({ status: 'APPROVED', planLevel: 'TEAM', current: true });
  expect(annual).toMatchObject({
    status: 'APPROVED',
    planLevel: 'SCHOOL_YEAR',
    ageGroupId: team.ageGroupId,
    schoolYearId: team.schoolYearId,
  });
});
test('R22 XF-04 CN-08 EDU-21 file chủ đề gồm tuần không in ghi chú nhánh', async ({ page }, info) => {
  const b = target(branch(await read()));
  expect(b.note).toContain(marker);
  await login(page, teacher);
  await spaGo(page, '/education/class/6/themes/13');
  await clickAction(page, 'Xuất file');
  const dlg = page.getByRole('dialog');
  const body = dlg.frameLocator('iframe').locator('body');
  await expect(body).toContainText(/kế hoạch.*tuần/i);
  const dl = page.waitForEvent('download');
  await dlg.getByRole('button', { name: 'Xuất Word' }).click();
  const file = await dl;
  const html = await readFile(await file.path(), 'utf8');
  expect(html).toMatch(/kế hoạch.{0,90}tuần/i);
  expect(html).toContain('Giữ được thăng bằng cơ thể');
  expect(html).toContain('Tách một nhóm đối tượng');
  expect(html).not.toContain(marker);
  await shot(page, info, 'weekly');
});
test('R23 NG-16 EDU-81 EDU-96 EDU-119 ngày ban hành chỉ đọc, không có nút kiểm tra', async ({ page }) => {
  await login(page, teacher);
  await spaGo(page, day('2026-12-14'));
  await page.getByRole('tab', { name: /Thứ 2/ }).click();
  await expect(page.locator('.ga-day-activity-tables')).toBeVisible();
  await expect(page.locator('.ga-day-activity-tables textarea')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^(Kiểm tra|Chỉnh sửa|Soạn)$/ })).toHaveCount(0);
  await expect(page.getByText(/Kế hoạch điều chỉnh và bổ sung/)).toHaveCount(0);
});
test('R24 UI-04 EDU-22 lỗi kết nối khi lưu giữ bản soạn, kết nối lại lưu được', async ({ page }) => {
  const row = await edit(page);
  const n = note(row),
    old = await n.inputValue(),
    next = old + ' (thử lại)';
  await n.fill(next);
  await page.context().setOffline(true);
  try {
    const failed = page.waitForEvent('requestfailed', (r) => r.method() === 'PUT' && r.url().includes('/branch/'));
    await clickAction(page, 'Lưu');
    await failed;
    await expect(n).toHaveValue(next);
    expect(target(branch(await read())).note).toBe(old);
  } finally {
    await page.context().setOffline(false);
  }
  const ok = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().includes('/branch/'));
  await clickAction(page, 'Lưu');
  expect((await ok).status()).toBe(200);
  expect(target(branch(await read())).note).toBe(next);
});
test('R25 CF-01 EDU-107 đổi năm không giữ lịch của năm cũ', async ({ page }) => {
  await login(page, teacher);
  await spaGo(page, '/education/branches/6');
  const select = page.locator('.header__year-select');
  await expect(page.getByText(branchName, { exact: true }).first()).toBeVisible();
  for (const y of ['2025 - 2026', '2026 - 2027']) {
    const opt = select.locator('option').filter({ hasText: y });
    await select.selectOption(await opt.getAttribute('value'));
    await expect(select.locator('option:checked')).toContainText(y);
    const name = page.getByText(branchName, { exact: true }).first();
    if (y === '2026 - 2027') {
      await spaGo(page, '/education/branches/6');
      await expect(name).toBeVisible();
    } else await expect(name).not.toBeVisible();
  }
});

const goals = '/education-plans/goals';
const vp = USERS.vp,
  ht = USERS.principal;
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
test.describe('Năm 2027', () => {
  test.beforeAll(() => {
    const { year, ageGroup } = ids();
    expect(sql('select name from school_years where id=' + year)).toBe('2027-2028');
    sql(
      "update school_years set prep_date=current_date,semester1_start='2027-09-06',semester1_end='2027-12-31',semester2_start='2028-01-03',semester2_end='2028-04-28' where id=" +
        year,
    );
    if (!teamLeaderOf(ageGroup, year)) addTeamLeader(teacher);
  });
  test('R26 NH-10 EDU-42 viết tắt trùng sau chuẩn hóa phải bị chặn', async () => {
    const b = await annual();
    b.themes[1].abbr = ' ct0 ';
    const r = await create(b);
    expect(r.status, r.desc).toBe(400);
    expect(Number(r.errorCode)).toBe(7012);
  });
  for (const [code, label, change] of [
    ['R27', 'NH-12 EDU-69 chỉ tám chủ đề', (b) => b.themes.pop()],
    ['R28', 'NH-11 EDU-40 ngày bắt đầu là thứ ba', (b) => (b.themes[0].startDate = '2027-09-07')],
    ['R29', 'NH-12 EDU-52 thiếu ngày kết thúc', (b) => (b.themes[0].endDate = null)],
    ['R30', 'NH-12 EDU-69 EDU-120 nội dung toàn khoảng trắng', (b) => (b.domains[0].rows[1].contents[0].text = '  ')],
    [
      'R31',
      'NH-11 EDU-56 chủ đề chỉ một tuần',
      (b) => {
        b.themes[0].startDate = '2027-09-13';
      },
    ],
    [
      'R32',
      'NH-13 EDU-66 nhánh vượt khỏi chủ đề',
      (b) => (b.branchTemplates = [{ key: 'b1', themeKey: 't0', name: 'Ngoài lịch', startDate: '2027-09-20', endDate: '2027-09-24' }]),
    ],
  ]) {
    test(code + ' ' + label, async ({}, info) => {
      const b = await annual(),
        session = newSession();
      change(b);
      const r = await create(b, session);
      if (r.status === 400) {
        info.annotations.push({ type: 'create', description: String(r.errorCode) + ' ' + r.desc });
        expect(r.errorCode).toBeTruthy();
        return;
      }
      expect(r.status, r.desc).toBe(201);
      try {
        const sent = await action(vp, r.data, 'submit', session);
        info.annotations.push({ type: 'submit', description: String(sent.errorCode) + ' ' + sent.desc });
        expect(sent.status, sent.desc).toBe(400);
        expect((await fetchPlan(r.data.id)).status).toBe('DRAFT');
      } finally {
        const current = await fetchPlan(r.data.id);
        const del = await api(vp, 'DELETE', goals + '/' + current.id, { headers: editHeaders(session, current.revision) });
        expect([200, 204], del.desc).toContain(del.status);
      }
    });
  }
  test('R33 NH-01 QT-07 QT-09 TO-01 EDU-01 EDU-05 EDU-72 trả lại, gửi lại, ban hành và tự sinh tổ', async () => {
    const b = await annual(),
      session = newSession();
    const created = await create(b, session);
    expect(created.status, created.desc).toBe(201);
    const p = created.data;
    expect(p.status).toBe('DRAFT');
    const duplicate = await create({ ...b, title: '[E2E] Trùng nhóm' });
    expect([400, 409], duplicate.desc).toContain(duplicate.status);
    const sent = await action(vp, p, 'submit', session, 'Lượt một');
    expect(sent.status, sent.desc).toBe(200);
    const review = await fetchPlan(p.id);
    expect(review.status).toBe('REVIEW');
    expect(review.permissions.canEdit).toBe(false);
    const blank = await action(ht, review, 'return', newSession(), '   ');
    expect(blank.status, blank.desc).toBe(400);
    const ret = await action(ht, review, 'return', newSession(), 'Cần bổ sung học cụ');
    expect(ret.status, ret.desc).toBe(200);
    const draft = await fetchPlan(p.id);
    expect(draft.status).toBe('DRAFT');
    expect(draft.lastReturnNote).toContain('bổ sung');
    const lease = await action(vp, draft, 'start-editing', session);
    expect(lease.status, lease.desc).toBe(200);
    const again = await action(vp, await fetchPlan(p.id), 'submit', session, 'Lượt hai');
    expect(again.status, again.desc).toBe(200);
    const issued = await action(ht, await fetchPlan(p.id), 'issue');
    expect(issued.status, issued.desc).toBe(200);
    expect((await fetchPlan(p.id)).status).toBe('APPROVED');
    const teams = await call('GET', goals + '?schoolYearId=' + b.schoolYearId + '&planLevel=TEAM&size=100');
    const matching = teams.items.filter((v) => v.curriculumSourcePlanId === p.id);
    expect(matching).toHaveLength(1);
    expect(matching[0].status).toBe('DRAFT');
  });
});

const planOf = async (level, user) => {
  const list = await call('GET', goals + '?schoolYearId=' + ids().year + '&planLevel=' + level + '&size=100', undefined, user);
  const item = list.items.find((x) => x.ageGroupId === ids().ageGroup && x.status === (level === 'TEAM' ? 'DRAFT' : 'APPROVED'));
  expect(item).toBeTruthy();
  return fetchPlan(item.id, user);
};
test('R34 QT-12 EDU-33 EDU-21 lịch sử năm giữ thứ tự, người xử lý và lý do', async () => {
  const p = await planOf('SCHOOL_YEAR', vp);
  expect(p.history.map((x) => x.action)).toEqual(['SUBMIT', 'RETURN', 'SUBMIT', 'ISSUE']);
  expect(p.history[1].note).toContain('Cần bổ sung học cụ');
  for (const x of p.history) {
    expect(x.actorName).toBeTruthy();
    expect(Date.parse(x.at)).toBeGreaterThan(0);
  }
});
test('R35 PH-01 PH-04 EDU-25 EDU-36 EDU-102 EDU-116 tạo, chặn bản trùng, xóa điều chỉnh và tạo lại', async () => {
  const p = await planOf('SCHOOL_YEAR', vp);
  const snapshot = JSON.stringify([p.domains, p.themes, p.history]);
  for (let i = 0; i < 2; i++) {
    const r = await action(vp, await fetchPlan(p.id), 'versions');
    expect(r.status, r.desc).toBe(201);
    const v = await fetchPlan(r.data.id);
    expect(v.status).toBe('DRAFT');
    expect(v.sourcePlanId).toBe(p.id);
    expect(v.themes.map((t) => t.name)).toEqual(p.themes.map((t) => t.name));
    const second = await action(vp, await fetchPlan(p.id), 'versions');
    expect([400, 403, 409], second.desc).toContain(second.status);
    const denied = await api(ht, 'DELETE', goals + '/' + v.id, { headers: editHeaders(newSession(), v.revision) });
    expect([400, 403, 409], denied.desc).toContain(denied.status);
    const del = await api(vp, 'DELETE', goals + '/' + v.id, { headers: editHeaders(newSession(), v.revision) });
    expect([200, 204], del.desc).toContain(del.status);
    const fresh = await fetchPlan(p.id);
    expect(fresh.current).toBe(true);
    expect(JSON.stringify([fresh.domains, fresh.themes, fresh.history])).toEqual(snapshot);
  }
});
test('R36 TO-04 EDU-120 tổ chưa phân bổ nội dung bị chặn khi gửi', async ({}, info) => {
  const t = await planOf('TEAM', teacher);
  const s = newSession();
  const lease = await action(teacher, t, 'start-editing', s);
  expect(lease.status, lease.desc).toBe(200);
  const r = await action(teacher, await fetchPlan(t.id, teacher), 'submit', s);
  info.annotations.push({ type: 'submit', description: String(r.errorCode) + ' ' + r.desc });
  expect(r.status, r.desc).toBe(400);
  expect(JSON.stringify(r.data)).toMatch(/nội dung|tích|phân bổ/i);
  await action(teacher, await fetchPlan(t.id, teacher), 'finish-editing', s);
});
test('R37 TO-16 EDU-57 EDU-73 bản tổ gốc không cho xóa, chỉ người soạn mở nháp', async () => {
  const t = await planOf('TEAM', teacher);
  expect(t.permissions.canDelete).toBe(false);
  for (const u of [ht, vp, USERS.teacher2]) {
    expect((await api(u, 'GET', goals + '/' + t.id)).status).toBe(403);
  }
  const r = await api(teacher, 'DELETE', goals + '/' + t.id, { headers: editHeaders(newSession(), t.revision) });
  expect([400, 403, 409], r.desc).toContain(r.status);
  expect((await fetchPlan(t.id, teacher)).status).toBe('DRAFT');
});
test('R38 CT-16 NG-15 EDU-92 tiêu đề của bốn mục ghim khi cuộn', async ({ page }, info) => {
  await login(page, teacher);
  await spaGo(page, day('2027-01-18'));
  await page.getByRole('tab', { name: /Thứ 2/ }).click();
  const heads = page.locator('.ga-day-activity-tables thead th').filter({ hasText: /[1-4]\. Hoạt động/ });
  await expect(heads).toHaveCount(4);
  for (const head of await heads.all()) {
    await head.evaluate((el) => el.scrollIntoView({ block: 'start', behavior: 'instant' }));
    await page.mouse.wheel(0, 90);
    await expect(head).toHaveCSS('position', 'sticky');
    await expect(head).toBeInViewport();
  }
  await shot(page, info, 'sticky');
});
test('R39 NG-02 EDU-79 mở lại tab ngày, dùng Home và End', async ({ page }) => {
  await login(page, teacher);
  await spaGo(page, day('2027-01-18'));
  const tabs = page.getByRole('tablist', { name: 'Kế hoạch tuần và ngày' }).getByRole('tab');
  await tabs.nth(1).click();
  await tabs.nth(1).press('End');
  await expect(tabs.last()).toHaveAttribute('aria-selected', 'true');
  await tabs.last().press('Home');
  await expect(tabs.first()).toHaveAttribute('aria-selected', 'true');
  await page.reload();
  await expect(page.locator('.ga-week-hero__meta').first()).toContainText('18/01/2027');
});
test('R40 CF-05 EDU-11 EDU-56 cấu hình giữ lĩnh vực chuẩn, không sửa giới hạn tuần', async ({ page }) => {
  await login(page, ht);
  await spaGo(page, '/education/settings');
  await expect(page.getByText('1. Lĩnh vực giáo dục', { exact: true })).toBeVisible();
  await expect(page.getByText(/Giới hạn số tuần|Cấu hình thời lượng/)).toHaveCount(0);
  const cfg = await call('GET', '/education-plans/config', undefined, ht);
  expect(cfg.domains.filter((d) => d.standard).length).toBeGreaterThan(0);
  expect(cfg).not.toHaveProperty('durationPolicy');
});

test('R41 QT-04 EDU-22 ở lại, bỏ sửa và lưu khi rời trang', async ({ page }) => {
  const row = await edit(page),
    box = note(row),
    old = await box.inputValue();
  const leave = () => page.locator('a[href="/education/day-plans"]').first().click();
  const choose = (label) => page.getByRole('dialog').getByRole('button', { name: label, exact: true }).click({ timeout: 6000 });
  await box.fill(old + ' thử');
  await leave();
  await choose('Hủy');
  await expect(box).toHaveValue(old + ' thử');
  await leave();
  await choose('Không lưu');
  await expect(page).toHaveURL(/day-plans/);
  expect(target(branch(await read())).note).toBe(old);
  await spaGo(page, '/education/branches/6');
  await clickAction(page, 'Chỉnh sửa');
  await box.fill(old + ' lưu');
  await leave();
  await choose('Lưu');
  await expect(page).toHaveURL(/day-plans/);
  expect(target(branch(await read())).note).toBe(old + ' lưu');
});
test('R42 HL-08 EDU-85 cảnh báo xóa khi hai mục đang dùng, hủy giữ nguyên', async ({ page }, info) => {
  const id = video(42);
  const tag = (n) =>
    call('POST', media + '/links', {
      ...binding(n),
      title: 'QA ' + id,
      url: 'https://youtu.be/' + id,
      tags: { themeId: 13, themeName: 'Động vật', goalIds: [139] },
    });
  const a = await tag(18);
  await tag(19);
  try {
    await login(page, teacher);
    await spaGo(page, '/education/resources');
    await page.getByRole('button', { name: 'Thao tác với QA ' + id }).click({ timeout: 8000 });
    await page.getByText('Xóa vĩnh viễn', { exact: true }).first().click({ timeout: 5000 });
    const dlg = page.getByRole('dialog');
    await expect(dlg).toContainText(/khôi phục được/i);
    await shot(page, info, 'confirm-delete');
    const text = await dlg.innerText();
    await dlg.getByRole('button', { name: 'Quay lại' }).click();
    expect(await attached(a.itemId)).toHaveLength(2);
    expect(text).toContain('2 mục');
    expect(text).toContain('18/01/2027');
    expect(text).toContain('19/01/2027');
    await page.getByRole('button', { name: 'Thao tác với QA ' + id }).click();
    await page.getByText('Xóa vĩnh viễn', { exact: true }).first().click();
    await dlg.getByRole('button', { name: 'Xóa vĩnh viễn' }).click();
    await expect(dlg).toHaveCount(0);
    expect(await attached(a.itemId)).toHaveLength(0);
    expect((await read()).dayPlans.find((v) => v.id === 'dd_6_2027-01-18').status).toBe('DRAFT');
  } finally {
    if ((await attached(a.itemId)).length) await remove(a.itemId);
  }
});
for (const [code, status] of [
  ['R43', 'REVIEW'],
  ['R44', 'APPROVED'],
]) {
  test(code + ' HL-07 EDU-85 khóa đổi tên và xóa khi ' + status + ' trên dữ liệu dựng', async ({ page }, info) => {
    const id = video(Number(code.slice(1)));
    const a = await call('POST', media + '/links', {
      ...binding(),
      title: 'QA ' + id,
      url: 'https://youtu.be/' + id,
      tags: { themeId: 13, themeName: 'Động vật', goalIds: [139] },
    });
    const cond = "classroom_id=6 and theme_id=13 and doc_type in ('DOSSIER','DAY')";
    expect(sql('select distinct status from edu_plan_documents where ' + cond)).toBe('DRAFT');
    try {
      sql("update edu_plan_documents set status='" + status + "' where " + cond);
      const saved = (await read()).dayPlans.find((x) => x.id === 'dd_6_2027-01-18');
      expect(saved.status).toBe(status);
      const lock = await call('GET', library + '/' + a.itemId + '/usages');
      const rename = await api(teacher, 'PATCH', library + '/' + a.itemId, { body: { title: 'QA khóa' } });
      const del = await api(teacher, 'DELETE', library + '/' + a.itemId);
      info.annotations.push({
        type: 'lock',
        description: JSON.stringify({ status, locked: lock.locked, rename: rename.status, del: del.status }),
      });
      expect.soft(lock.locked).toBe(true);
      expect.soft(Number(rename.errorCode)).toBe(7137);
      expect(Number(del.errorCode)).toBe(7137);
      expect(await attached(a.itemId)).toHaveLength(1);
      await login(page, teacher);
      await spaGo(page, '/education/resources');
      await page.getByRole('button', { name: 'Thao tác với QA ' + id }).click({ timeout: 9000 });
      await page.getByText('Xóa vĩnh viễn', { exact: true }).first().click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toContainText('Chưa xóa được học liệu');
      await expect(dialog).toContainText('18/01/2027');
      await expect(dialog).toContainText(status === 'REVIEW' ? 'được duyệt hoặc trả lại' : '19/01/2027');
      await expect(dialog.getByRole('button', { name: 'Xóa vĩnh viễn' })).toHaveCount(0);
      await shot(page, info, 'locked');
    } finally {
      sql("update edu_plan_documents set status='DRAFT' where " + cond);
      if ((await attached(a.itemId)).length) await remove(a.itemId);
    }
  });
}
test('R45 HL-04 EDU-82 chặn gắn trùng khi mục vẫn còn chỗ', async () => {
  const id = video(45),
    a = await link(id);
  try {
    await api(teacher, 'POST', media + '/links', { body: { ...binding(), url: 'https://youtu.be/' + id, title: 'QA ' + id } });
    expect(await attached(a.itemId)).toHaveLength(1);
  } finally {
    await remove(a.itemId);
  }
});
test('R46 EDU-89 CF-02 từ chối tạo kế hoạch năm đã đóng', async () => {
  const b = await annual();
  b.schoolYearId = Number(sql("select id from school_years where status='CLOSED' order by id limit 1"));
  b.themes = b.themes.map((x) => ({ ...x, startDate: x.startDate.replace('2027', '2025'), endDate: x.endDate.replace('2027', '2025') }));
  const r = await create(b);
  expect([400, 403, 409], r.desc).toContain(r.status);
  expect(r.desc).toMatch(/kết thúc|đã đóng|chỉ xem/i);
});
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
test('R47 TO-03 TO-05 EDU-65 tổ sửa nội dung riêng và tích hai cột giữ nguồn', async () => {
  const t = await planOf('TEAM', teacher),
    p = await planOf('SCHOOL_YEAR', vp);
  const original = goal(p);
  const saved = await updatePlan(teacher, t, (body) => {
    const g = goal(body);
    g.contents[0].text = 'Nội dung riêng của tổ';
    g.contents[0].themeKeys = body.themes.slice(0, 2).map((x) => x.key);
    g.contents.push({ text: 'Dòng thứ hai của tổ', themeKeys: [] });
  });
  expect(goal(saved).contents[0].themeIds.map(String).sort()).toEqual(
    saved.themes
      .slice(0, 2)
      .map((x) => String(x.id))
      .sort(),
  );
  expect(goal(saved).contents[1].themeIds).toEqual([]);
  expect(goal(await fetchPlan(p.id))).toEqual(original);
});
test('R48 TO-06 DK-01 EDU-62 EDU-67 thay cùng dòng ở năm giữ nội dung tổ và giao rà soát', async () => {
  const t = await planOf('TEAM', teacher),
    p = await planOf('SCHOOL_YEAR', vp);
  expect(goal(t).contents[0].text).toBe('Nội dung riêng của tổ');
  const v = await action(vp, p, 'versions');
  expect(v.status, v.desc).toBe(201);
  const saved = await updatePlan(vp, await fetchPlan(v.data.id), (body) => {
    goal(body).contents[0].text = 'Nội dung năm thay thế';
  });
  expect((await fetchPlan(t.id, teacher)).curriculumSourcePlanId).toBe(p.id);
  const s = newSession();
  await action(vp, saved, 'start-editing', s);
  const sent = await action(vp, await fetchPlan(saved.id), 'submit', s);
  expect(sent.status, sent.desc).toBe(200);
  const issued = await action(ht, await fetchPlan(saved.id), 'issue');
  expect(issued.status, issued.desc).toBe(200);
  const next = await fetchPlan(t.id, teacher);
  expect(next.curriculumSourcePlanId).toBe(saved.id);
  expect(goal(next).contents.map((x) => x.text)).toContain('Nội dung riêng của tổ');
  expect(next.reviewItems.some((x) => !x.resolved)).toBe(true);
});

const reviewTeam = async (page, t) => {
  await login(page, teacher);
  const select = page.locator('.header__year-select');
  await select.selectOption(await select.locator('option').filter({ hasText: '2027 - 2028' }).getAttribute('value'));
  await spaGo(page, '/education/goals/' + t.id + '/edit');
  await expect(page.locator('.ga-source-review-cell').first()).toBeVisible();
};
test('R49 TO-10 EDU-62 giữ dấu chỉ lưu rà soát, không lưu nội dung khác', async ({ page }, info) => {
  const t = await planOf('TEAM', teacher);
  await reviewTeam(page, t);
  const second = page.getByRole('textbox', { name: /^Nội dung 2 của mục tiêu/ }).first();
  await second.fill('Sửa dòng này nhưng chưa lưu', { timeout: 7000 });
  await shot(page, info, 'review');
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().endsWith('/goals/' + t.id), { timeout: 9000 });
  await page
    .getByRole('button', { name: /Giữ dấu tích hiện tại/ })
    .first()
    .click();
  expect((await saved).status()).toBe(200);
  await expect(page.locator('.ga-source-review-cell')).toHaveCount(0);
  await expect(second).toHaveValue('Sửa dòng này nhưng chưa lưu');
  const current = await fetchPlan(t.id, teacher);
  expect(goal(current).contents).toEqual(goal(t).contents);
  expect(current.reviewItems.filter((x) => !x.resolved)).toHaveLength(0);
});
test('R50 NG-04 EDU-98 đọc đúng bốn phần ngày và ghép MT theo tuần', async ({ page }) => {
  await login(page, teacher);
  await spaGo(page, day('2027-01-18'));
  await page.getByRole('tab', { name: /Thứ 2/ }).click();
  const tables = page.locator('.ga-day-activity-tables table');
  await expect(tables).toHaveCount(4);
  for (const [i, s] of ['Hoạt động học', 'Hoạt động ngoài trời', 'Hoạt động góc', 'Hoạt động chiều'].entries()) {
    await expect(tables.nth(i).locator('thead')).toContainText(s);
  }
  await expect(page.getByText(/MT trong ngày/).first()).toBeVisible();
});
test('R51 CF-07 EDU-28 EDU-107 nguồn dùng chung khi chuyển năm', async ({ page }) => {
  await login(page, ht);
  await spaGo(page, '/education/curriculum-sources');
  const ages = page.getByRole('combobox', { name: /Nhóm tuổi/ });
  await ages.selectOption({ label: 'Mẫu giáo 4–5' });
  await expect(page.locator('#src-catalog option:checked')).toHaveText('Mục tiêu (99)');
  await page.locator('#src-catalog').selectOption('contents');
  const first = page.locator('.ga-cur-content-list .ga-cur-row__text').first();
  await expect(first).toBeVisible();
  const value = await first.innerText();
  const sel = page.locator('.header__year-select');
  await sel.selectOption(await sel.locator('option').filter({ hasText: '2025 - 2026' }).getAttribute('value'));
  await expect(sel.locator('option:checked')).toContainText('2025 - 2026');
  await expect(first).toHaveText(value);
});
test('R52 NG-01 EDU-79 chuyển tuần đúng phạm vi chủ đề', async ({ page }) => {
  await login(page, teacher);
  await spaGo(page, day('2027-01-18'));
  const meta = page.locator('.ga-week-hero__meta').first();
  await expect(meta).toContainText('18/01/2027');
  await page.getByText('Tuần 2', { exact: true }).first().click({ timeout: 8000 });
  await expect(meta).toContainText('25/01/2027');
  await expect(page.locator('.ga-week-hero__name')).toHaveText(branchName);
  await expect(page.locator('.ga-week-hero__meta').last()).toContainText(marker);
});

test('R53 TO-11 EDU-62 đổi tick đỏ ghi ngay đúng ô và giữ ô ngoài vùng chưa lưu', async ({ page }, info) => {
  const t = await planOf('TEAM', teacher);
  if (!t.reviewItems.some((x) => !x.resolved)) {
    const p = await planOf('SCHOOL_YEAR', vp);
    const v = await action(vp, p, 'versions');
    expect(v.status, v.desc).toBe(201);
    const saved = await updatePlan(vp, await fetchPlan(v.data.id), (body) => {
      goal(body).contents[0].text = 'Nguồn rà soát ' + v.data.id;
    });
    const s = newSession();
    await action(vp, saved, 'start-editing', s);
    const sent = await action(vp, await fetchPlan(saved.id), 'submit', s);
    expect(sent.status, sent.desc).toBe(200);
    const issued = await action(ht, await fetchPlan(saved.id), 'issue');
    expect(issued.status, issued.desc).toBe(200);
  }
  const pending = await fetchPlan(t.id, teacher);
  expect(pending.reviewItems.some((x) => !x.resolved)).toBe(true);
  await reviewTeam(page, pending);
  await expect(page.getByRole('button', { name: /Lấy tick từ năm trước/ })).toHaveCount(0);
  const tick = (n) => page.getByRole('button', { name: new RegExp('nội dung ' + n + ' của mục tiêu') }).first();
  await tick(2).click({ timeout: 8000 });
  const put = page.waitForResponse((r) => r.request().method() === 'PUT' && r.url().endsWith('/goals/' + t.id), { timeout: 10000 });
  await tick(1).click();
  expect((await put).status()).toBe(200);
  const fresh = await fetchPlan(t.id, teacher);
  expect(goal(fresh).contents[1].themeIds).toEqual(goal(pending).contents[1].themeIds);
  expect(goal(fresh).contents[0].themeIds).not.toEqual(goal(pending).contents[0].themeIds);
  expect(fresh.reviewItems.some((x) => !x.resolved)).toBe(false);
  await shot(page, info, 'tick');
});
test('R54 NH-05 EDU-51 các dòng trùng chuẩn hóa và khác dấu', async () => {
  const b = await annual();
  b.ageGroupId = Number(sql("select id from age_groups where code='ag-5'"));
  const row = goal(b);
  b.domains[0].rows.push({ ...row, text: ' TRẺ   TỰ PHỤC VỤ (e2e) ' });
  const s = newSession();
  const dupe = await create(b, s);
  expect(dupe.status, dupe.desc).toBe(201);
  const rejected = await action(vp, dupe.data, 'submit', s);
  expect(rejected.status, rejected.desc).toBe(400);
  expect(Number(rejected.errorCode)).toBe(7036);
  const body = toRequest(await fetchPlan(dupe.data.id));
  body.domains[0].rows[2].text = 'Tre tu phuc vu (E2E)';
  const changed = await api(vp, 'PUT', goals + '/' + dupe.data.id, { body, headers: editHeaders(s, dupe.data.revision) });
  expect(changed.status, changed.desc).toBe(200);
  const ok = await action(vp, await fetchPlan(dupe.data.id), 'submit', s);
  expect(ok.status, ok.desc).toBe(200);
});
test('R55 EDU-03 EDU-102 bản ban hành không cho sửa trực tiếp', async () => {
  const p = await planOf('SCHOOL_YEAR', vp);
  expect(p.permissions.canEdit).toBe(false);
  const b = toRequest(p);
  b.title = '[E2E] sửa bản ban hành';
  const r = await api(vp, 'PUT', goals + '/' + p.id, { body: b, headers: editHeaders(newSession(), p.revision) });
  expect([400, 403, 409]).toContain(r.status);
  expect((await fetchPlan(p.id)).title).toBe(p.title);
});
test('R56 EDU-86 HL-09 mở link học liệu từ giáo án hiện hành bằng giáo viên cùng lớp', async ({}, info) => {
  const item = await link(video(56));
  const cond = "classroom_id=6 and theme_id=13 and doc_type in ('DOSSIER','DAY')";
  expect(sql('select distinct status from edu_plan_documents where ' + cond)).toBe('DRAFT');
  try {
    sql("update edu_plan_documents set status='APPROVED' where " + cond);
    const visible = (await call('GET', docs, undefined, USERS.teacher2)).dayPlans.find((x) => x.id === 'dd_6_2027-01-18');
    expect(visible?.status).toBe('APPROVED');
    const r = await api(USERS.teacher2, 'GET', media + '/' + item.id + '/url');
    info.annotations.push({ type: 'url', description: 'HTTP ' + r.status });
    expect(r.status, r.desc).toBe(200);
    expect(r.data.url).toBe(item.url);
    expect((await call('GET', library + '?q=' + video(56), undefined, USERS.teacher2)).items).toHaveLength(0);
  } finally {
    sql("update edu_plan_documents set status='DRAFT' where " + cond);
    await remove(item.itemId);
  }
});
test('R57 EDU-82 HL-05 lọc kho theo tên, năm, loại và chủ đề', async () => {
  const id = video(57);
  const item = await call('POST', media + '/links', {
    ...binding(),
    url: 'https://youtu.be/' + id,
    title: 'QA ' + id,
    tags: { themeId: 13, themeName: 'Động vật', goalIds: [139] },
  });
  try {
    const query = library + '?q=' + id + '&kind=LINK&teachThemeName=' + encodeURIComponent('Động vật');
    expect((await call('GET', query + '&schoolYearId=1')).items.map((i) => i.id)).toEqual([item.itemId]);
    expect((await call('GET', query + '&schoolYearId=2')).items).toHaveLength(0);
  } finally {
    await remove(item.itemId);
  }
});

test('R58 TO-04 EDU-120 gửi tổ sau khi phân bổ đủ các chủ đề', async () => {
  const t = await planOf('TEAM', teacher);
  const updated = await updatePlan(teacher, t, (b) => {
    goal(b).contents[0].themeKeys = b.themes.map((x) => x.key);
  });
  const session = newSession();
  await action(teacher, updated, 'start-editing', session);
  const sent = await action(teacher, await fetchPlan(t.id, teacher), 'submit', session);
  expect(sent.status, sent.desc).toBe(200);
  expect((await fetchPlan(t.id, teacher)).status).toBe('REVIEW');
});
test('R59 TO-06 EDU-62 tổ đang chờ trở về nháp khi năm đổi, không mất nội dung riêng', async () => {
  const p = await planOf('SCHOOL_YEAR', vp);
  const team = (await call('GET', goals + '?planLevel=TEAM&schoolYearId=' + ids().year)).items.find(
    (x) => x.curriculumSourcePlanId === p.id,
  );
  expect(team.status).toBe('REVIEW');
  const v = await action(vp, p, 'versions');
  expect(v.status, v.desc).toBe(201);
  const saved = await updatePlan(vp, await fetchPlan(v.data.id), (body) => {
    goal(body).text = 'Trẻ tự cất đồ cá nhân';
  });
  const s = newSession();
  await action(vp, saved, 'start-editing', s);
  const sent = await action(vp, await fetchPlan(saved.id), 'submit', s);
  expect(sent.status, sent.desc).toBe(200);
  expect((await fetchPlan(team.id, teacher)).status).toBe('REVIEW');
  const issued = await action(ht, await fetchPlan(saved.id), 'issue');
  expect(issued.status, issued.desc).toBe(200);
  const next = await fetchPlan(team.id, teacher);
  expect(next.status).toBe('DRAFT');
  expect(next.curriculumSourcePlanId).toBe(saved.id);
  expect(goal(next).contents[0].text).toBe('Nội dung riêng của tổ');
});
