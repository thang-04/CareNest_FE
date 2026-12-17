import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { E2E, api, USERS, beReachable, cleanup, editHeaders, newSession, sql, suspendOtherTeamLeads } from '../support/realBe.mjs';
import { login, pickYear, saveStatus } from '../support/ui.mjs';
import { goalTableDocx } from '../support/docx.mjs';

// EDU-24: fixture riêng, BE/Keycloak thật; response giả chỉ dùng để kiểm race/lỗi.
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);
const GOALS = '/education-plans/goals';
const ownedPlans = [];
const ownedYears = [];
// EDU-55: kế hoạch năm chỉ lập cho nhóm tuổi đã cấu hình ở năm học ⇒ suite tự cấu hình, xóa lại khi xong
const ownedMembers = [];
const marker = `[E2E-IMPORT-${randomUUID().slice(0, 8)}]`;
let config;
let target;
let source;
let sourceYear;
let targetYear;
let sourceGroup;
// EDU-24 (Tiền 30/11/2026): lấy mục tiêu chỉ từ cùng nhóm tuổi với kế hoạch đích ⇒ nguồn riêng cùng nhóm, khác năm
let goalSource;
let goalSourceYear;
let targetBefore;
const read = async (id) => {
  const result = await api(USERS.vp, 'GET', `${GOALS}/${id}`);
  expect(result.status, result.desc).toBe(200);
  return result.data;
};
const uiYear = (year) => year.name.replace('-', ' – ');
const childChecks = (dialog) => dialog.locator('.ga-cur-row input');
// Kế hoạch năm học: hộp tên "… kế hoạch năm"; kế hoạch tổ: "… kế hoạch có sẵn"
const importDialog = (page) => page.getByRole('dialog', { name: /^Lấy mục tiêu từ kế hoạch (năm|có sẵn)$/ });
const confirm = (dialog) => dialog.getByRole('button', { name: /^Thêm.*mục tiêu$/ });
const envelope = (data) => ({ code: 200, desc: 'ok', data });
const sourceRoute = () => `**/education-plans/goals/${goalSource.id}`;
const logicalRows = (detail) =>
  detail.domains.flatMap((domain) =>
    domain.rows.map((row) => ({
      domain: domain.name,
      kind: row.kind,
      text: row.text,
      contents: (row.contents || []).map((content) => content.text),
    })),
  );

async function availableSlots() {
  // Đọc từ DB: PHT không thấy bản nháp của người khác nên danh sách API thiếu chỗ đã có kế hoạch năm học
  const occupied = new Set(sql("select school_year_id || ':' || age_group_id from edu_year_plans").split('\n').filter(Boolean));
  // Năm đã kết thúc chỉ xem (EDU-89) ⇒ không tạo được kế hoạch
  const closed = new Set(sql("select id::text from school_years where status = 'CLOSED'").split('\n').filter(Boolean));
  // EDU-98: chỉ nhóm tuổi có dữ liệu chương trình của Bộ (nhóm 3–12 tháng của V176 chưa có)
  const withCurriculum = new Set();
  for (const group of config.ageGroups) {
    const goals = await api(USERS.vp, 'GET', `/education-plans/curriculum/goals?ageGroupId=${group.id}`);
    if (goals.status === 200 && goals.data.length) withCurriculum.add(group.id);
  }
  return (
    config.schoolYears
      // Chủ đề bắt đầu đúng ngày đầu năm, BE không nhận ngày bắt đầu trước hôm nay ⇒ chỉ năm học chưa bắt đầu
      .filter((year) => !closed.has(String(year.id)) && year.startDate > new Date().toISOString().slice(0, 10))
      .flatMap((year) =>
        config.ageGroups
          .filter((group) => withCurriculum.has(group.id) && !occupied.has(`${year.id}:${group.id}`))
          .map((group) => ({ year, group })),
      )
  );
}
async function addSyntheticYear() {
  const start = Number(sql('select coalesce(max(extract(year from start_date)), 2030)::int + 1 from school_years'));
  const name = `${start}-${start + 1}`;
  const id = Number(
    sql(
      // Ngày mở chuẩn bị đã qua thì năm sắp tới mới lập kế hoạch được (EDU-89)
      `insert into school_years (name,start_date,end_date,status,prep_date) values ('${name}','${start}-09-01','${start + 1}-05-31','PLANNED','${E2E.markerDate}') returning id`,
    ).split('\n')[0],
  );
  expect(Number.isSafeInteger(id)).toBe(true);
  ownedYears.push({ id, name });
  const year = { id, name, startDate: `${start}-09-01`, endDate: `${start + 1}-05-31` };
  config.schoolYears.push(year);
}
function bodyFor(slot, isSource) {
  const prefix = isSource ? 'Nguồn' : 'Đích';
  const domains = config.domains.filter((domain) => domain.standard !== false).slice(0, isSource ? 2 : 1);
  expect(domains.length).toBeGreaterThan(isSource ? 1 : 0);
  return {
    // Thiếu planLevel BE tạo kế hoạch tổ (Tổ trưởng soạn); PHT soạn kế hoạch năm học
    planLevel: 'SCHOOL_YEAR',
    schoolYearId: slot.year.id,
    ageGroupId: slot.group.id,
    title: `${marker} ${prefix}`,
    description: `${prefix} kiểm thử EDU-24`,
    domains: domains.map((domain, index) => ({
      domainId: domain.id,
      rows: [
        { kind: 'sub', text: `${prefix} lĩnh vực con ${index}`, contents: [] },
        { kind: 'group', text: `${prefix} nhóm ${index}`, contents: [] },
        ...Array.from({ length: isSource ? 5 : 1 }, (_, i) => ({
          kind: 'goal',
          text: `${prefix} mục tiêu ${index}-${i}`,
          contents: [{ text: `${prefix} nội dung ${index}-${i}`, themeKeys: ['owned-theme'] }],
        })),
      ],
    })),
    themes: [
      {
        key: 'owned-theme',
        name: `${prefix} chủ đề riêng`,
        abbr: prefix,
        startDate: slot.year.startDate,
        endDate: slot.year.startDate,
        festivals: '',
        note: '',
      },
    ],
    breaks: [
      { label: `${prefix} nghỉ riêng`, startDate: `${slot.year.name.slice(0, 4)}-12-30`, endDate: `${slot.year.name.slice(0, 4)}-12-31` },
    ],
  };
}
async function createPlan(slot, isSource) {
  const added = sql(
    'insert into school_year_age_group_members (school_year_id, age_group_id, name, short_name, age_from_months,' +
      ' age_to_months, meal_sessions, max_class_size, nutrition_note) select ' +
      `${Number(slot.year.id)}, g.id, g.name, g.short_name, g.age_from_months, g.age_to_months, g.meal_sessions,` +
      ` g.max_class_size, g.nutrition_note from age_groups g where g.id = ${Number(slot.group.id)}` +
      ' on conflict do nothing returning age_group_id',
  );
  if (added.trim()) ownedMembers.push({ yearId: Number(slot.year.id), groupId: Number(slot.group.id) });
  const session = newSession();
  const result = await api(USERS.vp, 'POST', GOALS, { body: bodyFor(slot, isSource), headers: editHeaders(session, 0) });
  expect(result.status, result.desc).toBe(201);
  ownedPlans.push(result.data.id);
  const finish = await api(USERS.vp, 'POST', `${GOALS}/${result.data.id}/finish-editing`, {
    headers: editHeaders(session, result.data.revision),
  });
  expect(finish.status, finish.desc).toBe(200);
  return read(result.data.id);
}

test.beforeAll(async () => {
  expect(await beReachable(), 'Cần BE thật + Keycloak; không thay bằng mock').toBe(true);
  expect(process.env.E2E_PG_DB, 'Đặt E2E_PG_DB khớp database Backend trước khi tạo fixture SQL').toBeTruthy();
  const cfg = await api(USERS.vp, 'GET', '/education-plans/config');
  expect(cfg.status, cfg.desc).toBe(200);
  config = cfg.data;
  // EDU-60: GV xem kế hoạch năm học đã ban hành của nhóm tuổi lớp mình dạy (mọi năm, kể cả bản nguồn cũ) ⇒ bản nguồn
  // (EDU-06) tránh nhóm đó
  const taught = new Set(
    sql(
      'select distinct c.age_group_id from staff_assignments a join classrooms c on c.id = a.classroom_id' +
        " join user_accounts u on u.id = a.user_id where u.username = 'teacher1'",
    )
      .split(/\r?\n/)
      .filter(Boolean),
  );
  const teaches = (slot) => taught.has(String(slot.group.id));
  let slots = await availableSlots();
  let pair = slots.flatMap((a) =>
    slots.filter((b) => a.year.id !== b.year.id && a.group.id !== b.group.id && !teaches(b)).map((b) => [a, b]),
  )[0];
  while (!pair) {
    await addSyntheticYear();
    slots = await availableSlots();
    pair = slots.flatMap((a) =>
      slots.filter((b) => a.year.id !== b.year.id && a.group.id !== b.group.id && !teaches(b)).map((b) => [a, b]),
    )[0];
    if (ownedYears.length > 2) throw new Error('Không tìm được hai nhóm tuổi cho fixture EDU-24');
  }
  targetYear = pair[0].year;
  sourceYear = pair[1].year;
  sourceGroup = pair[1].group;
  target = await createPlan(pair[0], false);
  source = await createPlan(pair[1], true);
  const sameGroup = () =>
    slots.find((s) => s.group.id === pair[0].group.id && s.year.id !== pair[0].year.id && s.year.id !== pair[1].year.id);
  let goalSlot = sameGroup();
  while (!goalSlot) {
    if (ownedYears.length > 3) throw new Error('Không tìm được năm nguồn cùng nhóm tuổi cho fixture EDU-24');
    await addSyntheticYear();
    slots = await availableSlots();
    goalSlot = sameGroup();
  }
  goalSourceYear = goalSlot.year;
  goalSource = await createPlan(goalSlot, true);
  targetBefore = await read(target.id);
});
test.afterAll(() => {
  // Chỉ xóa ID do suite tạo, kể cả beforeAll thất bại giữa chừng.
  try {
    for (const id of ownedPlans.reverse())
      sql(`delete from edu_plan_documents where id = (select id from edu_year_plans where id = ${Number(id)} and title like '${marker}%')`);
  } finally {
    for (const m of ownedMembers)
      sql(`delete from school_year_age_group_members where school_year_id = ${m.yearId} and age_group_id = ${m.groupId}`);
    for (const year of ownedYears.reverse()) sql(`delete from school_years where id = ${Number(year.id)} and name = '${year.name}'`);
  }
});
async function openEditor(page) {
  await login(page, USERS.vp);
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();
  // Các cách lấy nội dung gom vào menu "Lấy / nhập nội dung"
  await page.getByRole('button', { name: 'Lấy và nhập nội dung kế hoạch năm học' }).click();
  await page.getByRole('menuitem', { name: 'Lấy kế hoạch năm' }).click();
  const dialog = importDialog(page);
  await dialog.locator('#imp-year').selectOption(uiYear(goalSourceYear));
  await expect(dialog.locator('#imp-age')).toBeDisabled();
  await expect(dialog.locator('#imp-src')).toBeVisible();
  await dialog.locator('#imp-src').selectOption(String(goalSource.id));
  await expect(childChecks(dialog)).toHaveCount(10);
  return dialog;
}
async function selectFirst(dialog) {
  await childChecks(dialog).first().check();
  await expect(dialog.getByText('Đã chọn 1/10 mục tiêu', { exact: true })).toBeVisible();
}
async function delayedFresh(page) {
  let release;
  let entered;
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const started = new Promise((resolve) => {
    entered = resolve;
  });
  let requests = 0;
  await page.route(sourceRoute(), async (route) => {
    requests++;
    entered();
    await gate;
    await route.fulfill({ json: envelope(goalSource) }).catch(() => {});
  });
  return { release, started, count: () => requests };
}

test('EDU-24 selection: one/domain/all, reset filters, cancel and keyboard keep header and target intact', async ({ page }) => {
  const dialog = await openEditor(page);
  const headerYear = await page.locator('header select').first().inputValue();
  await expect(confirm(dialog)).toBeDisabled();
  await childChecks(dialog).first().focus();
  await page.keyboard.press('Space');
  await expect(dialog.getByText('Đã chọn 1/10 mục tiêu', { exact: true })).toBeVisible();
  await dialog.locator('.ga-cur-domain__head input').first().check();
  await expect(dialog.getByText('Đã chọn 5/10 mục tiêu', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Chọn tất cả', exact: true }).click();
  await expect(dialog.getByText('Đã chọn 10/10 mục tiêu', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Bỏ chọn tất cả', exact: true }).click();
  await expect(confirm(dialog)).toBeDisabled();
  await selectFirst(dialog);
  await dialog.locator('#imp-year').selectOption(uiYear(targetYear));
  await expect(confirm(dialog)).toBeDisabled();
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await page.locator('header select').first().inputValue()).toBe(headerYear);
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(targetBefore));
});

test('EDU-24 canEdit=false disables import despite a successful edit lease', async ({ page }) => {
  await login(page, USERS.vp);
  // Trang sửa mở thẳng (lưu thủ công, không xin phiên khi mở): BE trả canEdit=false ở bản chi tiết
  const detailUrl = (url) => new URL(url).pathname.endsWith(`${GOALS}/${target.id}`);
  await page.route(detailUrl, async (route) => {
    if (route.request().method() !== 'GET') return route.continue();
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    const body = await response.json();
    body.data.permissions.canEdit = false;
    await route.fulfill({ response, json: body });
  });
  const detail = page.waitForResponse((r) => detailUrl(r.url()) && r.request().method() === 'GET');
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  expect((await detail).status()).toBe(200);
  await expect(page.getByText('Bạn không có quyền sửa kế hoạch năm học này.', { exact: true })).toBeVisible();
  await expect(page.locator('#desc')).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Lấy từ kế hoạch (có sẵn|năm học)/ })).toHaveCount(0);
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(targetBefore));
});

test('EDU-24 200 goals select within one second and remain usable at 390/768/1440px', async ({ page }) => {
  const dialog = await openEditor(page);
  const large = structuredClone(goalSource);
  large.domains = [
    {
      ...goalSource.domains[0],
      rows: Array.from({ length: 200 }, (_, i) => ({
        id: 900000 + i,
        kind: 'goal',
        goalNo: i + 1,
        text: `Mục tiêu tổng hợp ${i}`,
        contents: [{ id: 910000 + i, text: `Nội dung tổng hợp ${i}`, themeIds: [] }],
      })),
    },
  ];
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await page.route(sourceRoute(), (route) => route.fulfill({ json: envelope(large) }));
  // Các cách lấy nội dung gom vào menu "Lấy / nhập nội dung"
  await page.getByRole('button', { name: 'Lấy và nhập nội dung kế hoạch năm học' }).click();
  await page.getByRole('menuitem', { name: 'Lấy kế hoạch năm' }).click();
  await dialog.locator('#imp-year').selectOption(uiYear(goalSourceYear));
  await expect(dialog.locator('#imp-age')).toBeDisabled();
  await dialog.locator('#imp-src').selectOption(String(goalSource.id));
  await expect(childChecks(dialog)).toHaveCount(200);
  const start = performance.now();
  await dialog.getByRole('button', { name: 'Chọn tất cả', exact: true }).click();
  await expect(dialog.getByText('Đã chọn 200/200 mục tiêu', { exact: true })).toBeVisible();
  expect(performance.now() - start).toBeLessThan(1000);
  for (const width of [390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(dialog.locator('#imp-year')).toBeVisible();
    const box = await dialog.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
    await expect(dialog.getByRole('button', { name: 'Hủy', exact: true })).toBeInViewport();
  }
});

test('EDU-24/22 double confirm imports once; only manual Save persists hierarchy and preserves themes/breaks/ticks', async ({ page }) => {
  const dialog = await openEditor(page);
  await dialog.getByRole('button', { name: 'Chọn tất cả', exact: true }).click();
  const writes = [];
  page.on('request', (request) => {
    if (request.method() === 'PUT' && request.url().endsWith(`${GOALS}/${target.id}`)) writes.push(request);
    if (request.method() === 'POST' && request.url().endsWith(GOALS)) writes.push(request);
  });
  const delayed = await delayedFresh(page);
  await confirm(dialog).dispatchEvent('click');
  await delayed.started;
  await dialog.getByRole('button', { name: 'Đang kiểm tra…' }).dispatchEvent('click');
  expect(delayed.count()).toBe(1);
  delayed.release();
  await expect(dialog).toBeHidden();
  await expect(saveStatus(page)).toHaveText('Có thay đổi chưa lưu');
  expect(writes).toHaveLength(0);
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(targetBefore));
  const saveRoute = `**/education-plans/goals/${target.id}`;
  await page.route(saveRoute, (route) =>
    route.request().method() === 'PUT'
      ? route.fulfill({ status: 500, json: { code: 500, desc: 'Lỗi lưu kiểm thử', data: null } })
      : route.continue(),
  );
  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).toHaveText('Chưa lưu được');
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(targetBefore));
  await page.unroute(saveRoute);
  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).toHaveText(/Đã lưu lúc/);
  expect(writes).toHaveLength(2);
  const saved = await read(target.id);
  expect(saved.themes).toEqual(targetBefore.themes);
  expect(saved.breaks).toEqual(targetBefore.breaks);
  for (const domain of saved.domains) {
    const oldRows = targetBefore.domains.find((item) => item.name === domain.name)?.rows || [];
    const copiedRows = goalSource.domains.find((item) => item.name === domain.name)?.rows || [];
    expect(logicalRows({ domains: [domain] })).toEqual(
      logicalRows({ domains: [{ name: domain.name, rows: [...oldRows, ...copiedRows] }] }),
    );
  }
  const oldGoal = saved.domains[0].rows.find((row) => row.id === targetBefore.domains[0].rows.find((row) => row.kind === 'goal').id);
  expect(oldGoal.contents).toEqual(targetBefore.domains[0].rows.find((row) => row.kind === 'goal').contents);
  const imported = saved.domains.flatMap((domain) => domain.rows.filter((row) => row.kind === 'goal' && row.text.startsWith('Nguồn')));
  expect(imported).toHaveLength(10);
  const sourceRowIds = new Set(goalSource.domains.flatMap((domain) => domain.rows.map((row) => row.id)));
  const sourceContentIds = new Set(
    goalSource.domains.flatMap((domain) => domain.rows.flatMap((row) => (row.contents || []).map((item) => item.id))),
  );
  for (const row of imported) {
    expect(sourceRowIds.has(row.id)).toBe(false);
    for (const content of row.contents) {
      expect(sourceContentIds.has(content.id)).toBe(false);
      expect(content.themeIds).toEqual([]);
    }
  }
  expect(logicalRows(await read(goalSource.id))).toEqual(logicalRows(goalSource));
  const reopenedRows = logicalRows(saved);
  await page.goto('/');
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();
  await expect.poll(() => page.locator('textarea').evaluateAll((nodes) => nodes.map((node) => node.value))).toContain('Nguồn mục tiêu 0-0');
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toBeDisabled();
  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).not.toHaveText('Có thay đổi chưa lưu');
  expect(logicalRows(await read(target.id))).toEqual(reopenedRows);
  expect(writes).toHaveLength(2);
  await page.goto('/');
});

test('EDU-43 lấy chủ đề, đợt nghỉ từ kế hoạch khác năm/nhóm tuổi: dời ngày theo năm, bỏ dòng đã có, chỉ lưu khi bấm Lưu', async ({
  page,
}) => {
  const shift = Number(targetYear.name.slice(0, 4)) - Number(sourceYear.name.slice(0, 4));
  const moved = (date) => `${Number(date.slice(0, 4)) + shift}${date.slice(4)}`;
  const vn = (date) => date.split('-').reverse().join('/');
  await login(page, USERS.vp);
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();
  await page.getByRole('button', { name: /Lấy chủ đề từ kế hoạch có sẵn/ }).click();
  const dialog = page.getByRole('dialog', { name: /^Lấy chủ đề từ kế hoạch (năm|có sẵn)$/ });
  await dialog.locator('#imt-year').selectOption(uiYear(sourceYear));
  await dialog.locator('#imt-age').selectOption(sourceGroup.code);
  await dialog.locator('#imt-src').selectOption(String(source.id));
  await expect(dialog.getByRole('checkbox')).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: /^Thêm.*dòng$/ })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Chọn tất cả', exact: true }).click();
  await expect(dialog.getByText('Đã chọn 2/2 dòng', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Thêm 2 dòng' }).click();
  await expect(dialog).toBeHidden();
  const n = targetBefore.themes.length + 1;
  await expect(page.getByLabel(`Tên chủ đề ${n}`)).toHaveValue('Nguồn chủ đề riêng');
  await expect(page.getByLabel(`Viết tắt chủ đề ${n}`)).toHaveValue('Nguồn');
  const start = moved(source.themes[0].startDate);
  await expect
    .poll(() => page.locator('main input, main button').evaluateAll((els) => els.map((el) => el.value || el.textContent || '')))
    .toEqual(expect.arrayContaining([expect.stringMatching(new RegExp(`${start}|${vn(start)}`))]));
  // Chưa bấm Lưu thì hệ thống chưa đổi
  expect((await read(target.id)).themes).toHaveLength(targetBefore.themes.length);

  // Lấy lần hai: dòng đã có bị khóa, không thêm trùng
  await page.getByRole('button', { name: /Lấy chủ đề từ kế hoạch có sẵn/ }).click();
  await dialog.locator('#imt-year').selectOption(uiYear(sourceYear));
  await dialog.locator('#imt-age').selectOption(sourceGroup.code);
  await dialog.locator('#imt-src').selectOption(String(source.id));
  await expect(dialog.getByText('Đã có')).toHaveCount(2);
  await expect(dialog.getByRole('button', { name: 'Chọn tất cả', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();

  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).toHaveText(/Đã lưu lúc \d\d:\d\d/);
  const saved = await read(target.id);
  const theme = saved.themes.find((t) => t.name === 'Nguồn chủ đề riêng');
  // Tiền 04/11: lấy sang giữ nguyên ngày nguồn; bảng tô đỏ ngày lệch và gợi ý dời (ô gợi ý ở trên), người lập tự chọn
  expect(theme).toMatchObject({ abbr: 'Nguồn', startDate: source.themes[0].startDate, endDate: source.themes[0].endDate });
  const brk = saved.breaks.find((b) => b.label === 'Nguồn nghỉ riêng');
  expect(brk).toMatchObject({ startDate: source.breaks[0].startDate, endDate: source.breaks[0].endDate });
  // Không chép dấu tích chủ đề của kế hoạch nguồn
  const ticked = saved.domains.flatMap((d) => d.rows.flatMap((r) => (r.contents || []).flatMap((c) => c.themeIds || [])));
  expect(ticked).not.toContain(theme.id);
  await page.goto('/');
});

test('EDU-06 Tổ trưởng không xem kế hoạch năm học của nhóm tuổi khác, kể cả bản đã ban hành', async () => {
  const teacher1 = Number(sql(`select id from user_accounts where username = 'teacher1'`));
  sql(
    `insert into staff_assignments (user_id, staff_role, age_group_id, valid_from) values (${teacher1}, 'AGE_GROUP_TEAM_LEADER', ${Number(target.ageGroupId)}, '${E2E.markerDate}')`,
  );
  suspendOtherTeamLeads('teacher1');
  try {
    const listOf = async () =>
      (
        await api(
          USERS.teacher1,
          'GET',
          `${GOALS}?planLevel=SCHOOL_YEAR&ageGroupId=${sourceGroup.id}&schoolYearId=${sourceYear.id}&page=0&size=200`,
        )
      ).data.items.map((p) => p.id);
    // Tiền 25/11/2026: Tổ trưởng chỉ xem kế hoạch năm học của nhóm tuổi mình; nhóm khác không thấy, đọc chi tiết bị 403
    expect(await listOf()).not.toContain(source.id);
    expect((await api(USERS.teacher1, 'GET', `${GOALS}/${source.id}`)).status).toBe(403);
    sql(
      `update edu_plan_documents set status = 'APPROVED' where id = (select id from edu_year_plans where id = ${Number(source.id)} and title like '${marker}%')`,
    );
    expect(await listOf()).not.toContain(source.id);
    expect((await api(USERS.teacher1, 'GET', `${GOALS}/${source.id}`)).status).toBe(403);
  } finally {
    cleanup();
  }
});

test('EDU-46 nhập file Word bảng mục tiêu: xem trước, Hủy không đổi, Thêm giữ dấu tích khớp viết tắt, chỉ lưu khi bấm Lưu', async ({
  page,
}) => {
  const domainName = config.domains.filter((domain) => domain.standard !== false)[0].name;
  const goalText = `${marker} mục tiêu từ file`;
  const docx = goalTableDocx([
    [
      { text: 'STT', merge: 'restart' },
      { text: 'Mục tiêu giáo dục năm', merge: 'restart' },
      { text: 'Nội dung giáo dục năm', merge: 'restart' },
      { text: 'Chủ đề thực hiện', span: 2 },
    ],
    [{ merge: 'continue' }, { merge: 'continue' }, { merge: 'continue' }, 'Đích', 'ZZZ'],
    ['', { text: `I. Giáo dục ${domainName}`, span: 2 }, '', ''],
    [{ text: '1', merge: 'restart' }, { text: `1. ${goalText}`, merge: 'restart' }, '- Nội dung file 1', 'x', ''],
    [{ merge: 'continue' }, { merge: 'continue' }, '- Nội dung file 2', '', 'x'],
  ]);
  const wordFile = {
    name: 'bang-muc-tieu.docx',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: docx,
  };
  const values = () => page.locator('textarea').evaluateAll((els) => els.map((el) => el.value));
  const dialog = page.getByRole('dialog', { name: 'Nhập file mục tiêu' });
  const choose = async (file) => {
    await page.getByRole('button', { name: /^Lấy và nhập nội dung/ }).click(); // "Nhập file" nằm trong menu Lấy / nhập nội dung
    await page.getByRole('menuitem', { name: 'Nhập file', exact: true }).click();
    await dialog.getByRole('radio', { name: /^Chỉ thay phần có trong file/ }).check();
    await dialog.locator('input[type="file"]').setInputFiles(file);
  };

  await login(page, USERS.vp);
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();

  // .doc hỏng bị từ chối; .doc nhị phân hợp lệ được kiểm riêng bên dưới.
  await choose({ name: 'cu.doc', mimeType: 'application/msword', buffer: Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]) });
  await expect(dialog).toContainText('Không đọc được file');
  await expect(dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true })).toBeDisabled();
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();

  // Xem trước rồi Hủy: bảng không đổi
  await choose(wordFile);
  await expect(dialog).toContainText('bang-muc-tieu.docx');
  await expect(dialog).toContainText('Chưa có chủ đề ZZZ');
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(await values()).not.toContain(goalText);

  // Chỉ thay phần có: thay cây mục tiêu, giữ lịch đang có, chưa ghi tới khi Lưu
  await choose(wordFile);
  await dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(values).toContain(goalText);
  await expect(saveStatus(page)).toHaveText('Có thay đổi chưa lưu');
  expect(logicalRows(await read(target.id)).some((row) => row.text === goalText)).toBe(false);

  // Nhập lại cùng file thay lại cây, không nhân đôi mục tiêu
  await choose(wordFile);
  await dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true }).click();
  await expect.poll(async () => (await values()).filter((v) => v === goalText).length).toBe(1);

  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).toHaveText(/Đã lưu lúc \d\d:\d\d/);
  const saved = await read(target.id);
  const theme = saved.themes.find((t) => t.abbr === 'Đích');
  const row = saved.domains.flatMap((d) => d.rows).find((r) => r.text === goalText);
  expect(row.contents.map((c) => c.text)).toEqual(['Nội dung file 1', 'Nội dung file 2']);
  // Spec 012 (G94-326): kế hoạch năm học không lưu dấu tích chủ đề, dấu tích chỉ ở kế hoạch tổ
  expect(theme).toBeTruthy();
  expect(row.contents.flatMap((c) => c.themeIds || [])).toEqual([]);
  await page.goto('/');
});

test('EDU-46 .doc nhị phân ở bước 2: xem trước/Hủy, thay phần có/lặp lại, lưu và mở lại', async ({ page }) => {
  const fixture = fileURLToPath(new URL('../fixtures/goals-merged.doc', import.meta.url));
  const goalText = 'Trẻ thực hiện vận động';
  const before = await read(target.id);
  await login(page, USERS.vp);
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();
  const dialog = page.getByRole('dialog', { name: 'Nhập file mục tiêu', exact: true });
  const choose = async () => {
    await page.getByRole('button', { name: /^Lấy và nhập nội dung/ }).click(); // "Nhập file" nằm trong menu Lấy / nhập nội dung
    await page.getByRole('menuitem', { name: 'Nhập file', exact: true }).click();
    await dialog.getByRole('radio', { name: /^Chỉ thay phần có trong file/ }).check();
    const response = page.waitForResponse((res) => res.url().endsWith('/education-plans/goals/file-preview'));
    await dialog.locator('input[type=file]').setInputFiles(fixture);
    expect((await response).status()).toBe(200);
    await expect(dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true })).toBeEnabled();
  };
  await choose();
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(before));
  await choose();
  await dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true }).click();
  await expect.poll(() => page.locator('textarea').evaluateAll((els) => els.map((el) => el.value))).toContain(goalText);
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(before));
  await choose();
  await dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true }).click();
  await expect
    .poll(() => page.locator('textarea').evaluateAll((els) => els.filter((el) => el.value === 'Trẻ thực hiện vận động').length))
    .toBe(1);
  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).toHaveText(/Đã lưu lúc/);
  const saved = await read(target.id);
  const imported = saved.domains.flatMap((domain) => domain.rows).find((row) => row.text === goalText);
  expect(imported.contents.map((content) => content.text)).toEqual(['Tập động tác', 'Đi bước dồn']);
  expect(saved.themes).toEqual(before.themes);
  expect(saved.breaks).toEqual(before.breaks);
  await page.goto('/');
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();
  await expect.poll(() => page.locator('textarea').evaluateAll((els) => els.map((el) => el.value))).toContain(goalText);
  await page.goto('/');
});

test('EDU-46 thay toàn bộ: xóa phần thiếu, lưu và mở lại đúng dữ liệu từ file', async ({ page }) => {
  const fixture = fileURLToPath(new URL('../fixtures/goals-merged.doc', import.meta.url));
  const before = await read(target.id);
  await login(page, USERS.vp);
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#desc')).toBeEditable();
  await page.getByRole('button', { name: /^Lấy và nhập nội dung/ }).click(); // "Nhập file" nằm trong menu Lấy / nhập nội dung
  await page.getByRole('menuitem', { name: 'Nhập file', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Nhập file mục tiêu', exact: true });
  await expect(dialog.getByRole('radio', { name: /^Thay toàn bộ theo file/ })).toBeChecked();
  await dialog.locator('input[type=file]').setInputFiles(fixture);
  await expect(dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: 'Áp dụng vào kế hoạch', exact: true }).click();
  await expect(page.locator('#title')).toHaveValue('');
  await expect(page.locator('#desc')).toHaveValue('');
  await expect(page.getByRole('textbox', { name: /^Tên chủ đề \d+$/ })).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: /^Tên đợt nghỉ \d+$/ })).toHaveCount(0);
  expect(logicalRows(await read(target.id))).toEqual(logicalRows(before));
  const title = `${marker} Full replacement`;
  await page.locator('#title').fill(title);
  await page.keyboard.press('Control+s');
  await expect(saveStatus(page)).toHaveText(/Đã lưu lúc/);
  const saved = await read(target.id);
  expect(saved.title).toBe(title);
  expect(saved.description || '').toBe('');
  expect(saved.schoolYearId).toBe(before.schoolYearId);
  expect(saved.ageGroupId).toBe(before.ageGroupId);
  expect(saved.themes).toEqual([]);
  expect(saved.breaks).toEqual([]);
  const goals = saved.domains.flatMap((d) => d.rows).filter((row) => row.kind === 'goal');
  expect(goals).toHaveLength(2);
  expect(goals.some((row) => row.text === 'Trẻ thực hiện vận động')).toBe(true);
  expect(goals.flatMap((row) => row.contents).every((c) => !(c.themeIds || []).length)).toBe(true);
  await page.goto('/');
  await pickYear(page, targetYear.name); // EDU-107: trang lọc theo năm chọn ở header
  await page.goto(`/education/school-year-plans/${target.id}/edit`);
  await expect(page.locator('#title')).toHaveValue(title);
  await expect(page.locator('#desc')).toHaveValue('');
  await expect(page.getByRole('textbox', { name: /^Tên chủ đề \d+$/ })).toHaveCount(0);
  await page.goto('/');
});
