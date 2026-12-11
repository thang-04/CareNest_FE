import { test, expect } from '@playwright/test';
import {
  USERS,
  E2E,
  api,
  sql,
  cleanup,
  addTeamLeader,
  suspendOtherTeamLeads,
  newSession,
  editHeaders,
  yearPlanBody,
  devPassword,
} from '../support/realBe.mjs';
import { login, pickYear, spaGo } from '../support/ui.mjs';

test.describe.configure({ mode: 'serial' });
let annual;
let team;
const goals = '/education-plans/goals';

test.beforeAll(() => {
  devPassword();
  // Bộ này chỉ chạy trên database kiểm thử riêng để không đụng phân công đang dùng.
  if (!process.env.E2E_PG_DB?.startsWith('carenest_013_e2e_')) throw new Error('Cần database riêng carenest_013_e2e_*');
  sql(
    "insert into school_years(name,start_date,end_date) values ('2027-2028','2027-09-01','2028-05-31') on conflict(name) do nothing;" +
      "insert into classrooms(campus_id,school_year_id,name,age_group_id) select c.id,y.id,'Lớp Chồi 1',g.id from campuses c cross join school_years y cross join age_groups g where c.code='CS-A' and y.name='2027-2028' and g.code='ag-4' on conflict(school_year_id,campus_id,name) do nothing;",
  );
  cleanup();
  addTeamLeader('teacher1');
  suspendOtherTeamLeads('teacher1');
});

test.afterAll(() => {
  if (process.env.E2E_PG_DB?.startsWith('carenest_013_e2e_')) cleanup();
});

test('EDU-60: Keycloak chặn năm nháp và cho tổ trưởng đọc sau ban hành', async () => {
  const body = await yearPlanBody(`${E2E.titlePrefix} 013 published visibility`);
  body.planLevel = 'SCHOOL_YEAR';
  body.themes[0].endDate = '2027-09-17';
  // Gửi duyệt kế hoạch năm cần ít nhất 9 chủ đề, mỗi chủ đề 2–4 tuần ⇒ thêm 8 chủ đề 2 tuần nối tiếp
  for (let i = 1; i <= 8; i++) {
    const monday = new Date(Date.UTC(2027, 8, 6 + 14 * i));
    const friday = new Date(monday);
    friday.setUTCDate(friday.getUTCDate() + 11);
    const day = (d) => d.toISOString().slice(0, 10);
    body.themes.push({
      ...body.themes[0],
      key: `t${i + 1}`,
      name: `Chủ đề E2E ${i + 1}`,
      abbr: `CD${i + 1}`,
      startDate: day(monday),
      endDate: day(friday),
    });
  }
  body.domains[0].rows[0].contents[0].themeKeys = [];
  // Gửi duyệt cần mục tiêu nằm trong một nhóm kết quả mong đợi
  body.domains[0].rows.unshift({ kind: 'group', text: 'Nhóm kết quả E2E', contents: [] });
  // Gửi duyệt cần nhánh có đủ ngày bắt đầu, kết thúc trong chủ đề
  body.branchTemplates = [{ key: 'b1', themeKey: 't1', name: 'Nhánh kế thừa E2E 013', startDate: E2E.weekStart, endDate: '2027-09-10' }];
  const session = newSession();
  const created = await api(USERS.vp, 'POST', goals, { body, headers: editHeaders(session, 0) });
  expect(created.status).toBe(201);
  annual = created.data;
  expect((await api(USERS.teacher1, 'GET', `${goals}/${annual.id}`)).status).toBe(403);
  const list = await api(USERS.teacher1, 'GET', `${goals}?planLevel=SCHOOL_YEAR&size=200`);
  expect(list.status).toBe(200);
  expect(list.data.items.some((item) => item.id === annual.id)).toBe(false);
  const submitted = await api(USERS.vp, 'POST', `${goals}/${annual.id}/submit`, { headers: editHeaders(session, annual.revision) });
  expect(submitted.status, submitted.desc).toBe(200);
  expect((await api(USERS.teacher1, 'GET', `${goals}/${annual.id}`)).status).toBe(403);
  annual = (await api(USERS.vp, 'GET', `${goals}/${annual.id}`)).data;
  const published = await api(USERS.principal, 'POST', `${goals}/${annual.id}/issue`, { headers: editHeaders(session, annual.revision) });
  expect(published.status, JSON.stringify({ errorCode: published.errorCode, desc: published.desc })).toBe(200);
  expect((await api(USERS.teacher1, 'GET', `${goals}/${annual.id}`)).status).toBe(200);
});

test('TEAM: tick qua trình duyệt, lưu server và mở lại giữ liên kết', async ({ page }) => {
  // EDU-72: không lập kế hoạch tổ bằng tay; ban hành kế hoạch năm học tự tạo bản tổ Nháp gắn nguồn năm đó
  const autoId = sql(
    `select p.id from edu_team_plans p join edu_plan_documents d on d.id = p.id where p.year_plan_id = ${Number(annual.id)} and d.status = 'DRAFT' and not p.disabled`,
  );
  expect(autoId, 'bản tổ Nháp tự tạo khi ban hành kế hoạch năm học').toMatch(/^\d+$/);
  team = (await api(USERS.teacher1, 'GET', `${goals}/${autoId}`)).data;
  await login(page, USERS.teacher1);
  // Trang chi tiết theo năm học đang chọn trên header: chọn năm của bộ test trước
  await spaGo(page, '/education/goals');
  await pickYear(page, E2E.schoolYear);
  await spaGo(page, `/education/goals/${team.id}/edit`);
  const tick = page.locator('.ga-curriculum-fixed .ga-theme-tick').first();
  await expect(tick).toBeEnabled();
  await tick.focus();
  await page.keyboard.press('Space');
  await page.getByRole('button', { name: 'Lưu', exact: true }).first().click();
  await expect
    .poll(async () => {
      const saved = await api(USERS.teacher1, 'GET', `${goals}/${team.id}`);
      return saved.data.domains[0].rows.find((row) => row.kind === 'goal').contents[0].themeIds.length;
    })
    .toBe(1);
  await page.reload();
  await expect(page.locator('.ga-curriculum-fixed .ga-theme-tick').first()).toHaveAttribute('aria-pressed', 'true');
  // Bản tổ kế thừa đủ chủ đề của kế hoạch năm học (EDU-72) ⇒ mỗi chủ đề một ô xem MT; dùng ô của chủ đề đầu
  const preview = page.locator('.ga-theme-goal-preview').first();
  const select = preview.locator('select');
  await select.selectOption({ label: 'Trẻ tự phục vụ (E2E)' });
  const detail = preview.locator('[role=status]');
  await expect(detail).toContainText('Trẻ tự phục vụ (E2E)');
  await expect(detail).toContainText('Tự cất đồ dùng (E2E)');
  await expect(page.locator('.ga-theme-edit-fixed').first()).toContainText('Nhánh kế thừa E2E 013');
  // Tổ trưởng thêm/sửa chủ đề nhánh ở bản tổ Nháp (ô .ga-branch-template-cell); phần kế thừa từ năm học cố định, nền xám
  const inherited = '.ga-theme-edit-fixed td:not(.ga-branch-template-cell)';
  await expect(page.locator(`${inherited} input, ${inherited} textarea, ${inherited} button`)).toHaveCount(0);
  const colors = await page.locator(inherited).evaluateAll((cells) => cells.map((cell) => getComputedStyle(cell).backgroundColor));
  expect(new Set(colors).size).toBe(1);
  expect(colors[0]).not.toBe('rgb(255, 255, 255)');
});
