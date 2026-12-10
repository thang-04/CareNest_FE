import { test, expect } from '@playwright/test';
import { USERS, E2E, api, sql, ids, cleanup, newSession, editHeaders, yearPlanBody, devPassword } from '../support/realBe.mjs';
import { actionCount, clickAction, login, pickYear, spaGo } from '../support/ui.mjs';

// BE:EDU-122 (phương án A) + EDU-47 (ẩn Nhập file chủ đề nhánh), Tiền 08/12/2026.
// Năm học của bộ test được đặt tạm ngày học kỳ: HK1 06/09/2027 → 31/12/2027 (17 tuần), HK2 03/01/2028 → 28/04/2028
// (17 tuần, trừ tuần nghỉ Tết trọn tuần ⇒ 16); chạy xong trả lại ngày cũ.
test.describe.configure({ mode: 'serial' });
const GOALS = '/education-plans/goals';
const SEM = { s1Start: '2027-09-06', s1End: '2027-12-31', s2Start: '2028-01-03', s2End: '2028-04-28' };
const TET = { label: 'Tết (E2E)', startDate: '2028-01-24', endDate: '2028-01-28' };
const ONE_DAY = { label: 'Nghỉ 1 ngày (E2E)', startDate: '2028-04-14', endDate: '2028-04-14' };
let saved;
let addedMember = false;

const iso = (d) => d.toISOString().slice(0, 10);
const plusDays = (day, n) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return iso(d);
};
/** Thứ 2 của các tuần học từ `from` tới `to`, bỏ tuần Tết (nghỉ trọn tuần). */
const teachingMondays = (from, to) => {
  const out = [];
  for (let m = from; m <= to; m = plusDays(m, 7)) if (m !== TET.startDate) out.push(m);
  return out;
};
/** Chia tuần học thành chủ đề nối liền (mỗi chủ đề 2–4 tuần học, EduDuration.THEME). */
const themesFor = (mondays, sizes) => {
  const themes = [];
  let i = 0;
  sizes.forEach((size, n) => {
    const weeks = mondays.slice(i, i + size);
    i += size;
    themes.push({
      key: `t${n + 1}`,
      name: `Chủ đề E2E ${n + 1}`,
      abbr: `E${n + 1}`,
      startDate: weeks[0],
      endDate: plusDays(weeks.at(-1), 4),
      festivals: '',
      note: '',
    });
  });
  return themes;
};

/** Kế hoạch năm học đủ điều kiện gửi trừ lịch chủ đề (9+ chủ đề, nhóm kết quả, mục tiêu có nội dung). */
async function createPlan(title, themes) {
  // Mỗi nhóm tuổi chỉ một kế hoạch năm học trong năm ⇒ xóa bản E2E trước rồi mới tạo
  cleanup();
  const body = await yearPlanBody(`${E2E.titlePrefix} ${title}`);
  body.planLevel = 'SCHOOL_YEAR';
  body.themes = themes;
  body.breaks = [TET, ONE_DAY];
  body.domains[0].rows[0].contents[0].themeKeys = [];
  body.domains[0].rows.unshift({ kind: 'group', text: 'Nhóm kết quả (E2E)', contents: [] });
  const session = newSession();
  const created = await api(USERS.vp, 'POST', GOALS, { body, headers: editHeaders(session, 0) });
  expect(created.status, created.desc).toBe(201);
  return { plan: created.data, session };
}
const finishEditing = ({ plan, session }) =>
  api(USERS.vp, 'POST', `${GOALS}/${plan.id}/finish-editing`, { headers: editHeaders(session, plan.revision) });

// 31 tuần học từ 13/09/2027 tới 21/04/2028: trống tuần đầu HK1 (06–10/09/2027) và tuần cuối HK2 (24–28/04/2028)
const edgeThemes = () => themesFor(teachingMondays('2027-09-13', '2028-04-17'), [3, 3, 3, 3, 3, 3, 3, 3, 3, 4]);
const fullThemes = () => themesFor(teachingMondays(SEM.s1Start, '2028-04-24'), [3, 3, 3, 3, 3, 3, 3, 3, 3, 3, 3]);

test.beforeAll(() => {
  devPassword();
  cleanup();
  const { year, ageGroup } = ids();
  saved = sql(
    `select concat_ws('|', coalesce(semester1_start::text,''), coalesce(semester1_end::text,''), coalesce(semester2_start::text,''), coalesce(semester2_end::text,'')) from school_years where id = ${year}`,
  );
  sql(
    `update school_years set semester1_start='${SEM.s1Start}', semester1_end='${SEM.s1End}', semester2_start='${SEM.s2Start}', semester2_end='${SEM.s2End}' where id = ${year}`,
  );
  // EDU-98: lập kế hoạch năm chỉ cho nhóm tuổi đã cấu hình cho năm ⇒ thêm tạm nhóm của bộ test nếu năm chưa có
  if (!sql(`select 1 from school_year_age_group_members where school_year_id = ${year} and age_group_id = ${ageGroup}`)) {
    sql(
      `insert into school_year_age_group_members (school_year_id, age_group_id, name, short_name, age_from_months, age_to_months, meal_sessions, max_class_size, nutrition_note) ` +
        `select ${year}, id, name, name, null, null, 'LUNCH,AFTERNOON', 30, '' from age_groups where id = ${ageGroup}`,
    );
    addedMember = true;
  }
});

test.afterAll(() => {
  if (!process.env.E2E_DEV_PASSWORD) return;
  cleanup();
  const { year, ageGroup } = ids();
  const [a, b, c, d] = saved.split('|').map((v) => (v ? `'${v}'` : 'null'));
  sql(`update school_years set semester1_start=${a}, semester1_end=${b}, semester2_start=${c}, semester2_end=${d} where id = ${year}`);
  if (addedMember) sql(`delete from school_year_age_group_members where school_year_id = ${year} and age_group_id = ${ageGroup}`);
});

test('EDU-122 API: trống đầu HK1 / cuối HK2 vẫn gửi duyệt được', async () => {
  const draft = await createPlan('EDU-122 edge gaps', edgeThemes());
  const sent = await api(USERS.vp, 'POST', `${GOALS}/${draft.plan.id}/submit`, {
    headers: editHeaders(draft.session, draft.plan.revision),
  });
  expect(sent.status, JSON.stringify({ errorCode: sent.errorCode, desc: sent.desc })).toBe(200);
});

test('EDU-39 API: trống giữa hai chủ đề vẫn bị chặn (7039)', async () => {
  const themes = edgeThemes();
  // Dời chủ đề 2 trở đi lùi 1 tuần ⇒ trống tuần giữa chủ đề 1 và 2 (chủ đề cuối vẫn trong HK2)
  const shifted = themes.map((t, i) => (i === 0 ? t : { ...t, startDate: plusDays(t.startDate, 7), endDate: plusDays(t.endDate, 7) }));
  shifted.at(-1).endDate = plusDays(shifted.at(-1).endDate, -7);
  const draft = await createPlan('EDU-39 middle gap', shifted);
  const sent = await api(USERS.vp, 'POST', `${GOALS}/${draft.plan.id}/submit`, {
    headers: editHeaders(draft.session, draft.plan.revision),
  });
  expect(sent.status).toBe(400);
  expect(sent.desc).toContain('Bị trống ngày chưa tạo chủ đề');
});

test('EDU-122 UI: trang sửa hiện tổng tuần và cảnh báo vàng, không chặn', async ({ page }) => {
  const draft = await createPlan('EDU-122 edit page', edgeThemes());
  expect((await finishEditing(draft)).status).toBe(200);
  await login(page, USERS.vp);
  await pickYear(page, E2E.schoolYear);
  await spaGo(page, `/education/school-year-plans/${draft.plan.id}/edit`);
  // Tuần nghỉ Tết trọn tuần không tính; nghỉ 1 ngày 14/04/2028 vẫn tính
  await expect(page.getByText('Tổng: 33 tuần học (HK1: 17, HK2: 16)')).toBeVisible({ timeout: 30_000 });
  const warning = page.getByText(/Chưa có chủ đề cho ngày học/);
  await expect(warning).toContainText('06/09/2027 – 10/09/2027');
  await expect(warning).toContainText('24/04/2028 – 28/04/2028');
  await expect(page.getByText('Bị trống ngày chưa tạo chủ đề')).toHaveCount(0);
});

test('EDU-122 UI: phủ đủ học kỳ thì không cảnh báo; trang xem có tổng tuần', async ({ page }) => {
  const draft = await createPlan('EDU-122 full cover', fullThemes());
  expect((await finishEditing(draft)).status).toBe(200);
  await login(page, USERS.vp);
  await pickYear(page, E2E.schoolYear);
  await spaGo(page, `/education/school-year-plans/${draft.plan.id}/edit`);
  await expect(page.getByText('Tổng: 33 tuần học (HK1: 17, HK2: 16)')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/Chưa có chủ đề cho ngày học/)).toHaveCount(0);
  // Trang xem kế hoạch cũng hiện tổng tuần
  await spaGo(page, `/education/school-year-plans/${draft.plan.id}`);
  await expect(page.getByText('Tổng: 33 tuần học (HK1: 17, HK2: 16)')).toBeVisible({ timeout: 30_000 });
});

test('EDU-39 UI: trống giữa chủ đề vẫn báo đỏ trên trang sửa', async ({ page }) => {
  const themes = edgeThemes();
  const gap = themes.map((t, i) => (i < 2 ? t : { ...t, startDate: plusDays(t.startDate, 7), endDate: plusDays(t.endDate, 7) }));
  gap.at(-1).endDate = plusDays(gap.at(-1).endDate, -7);
  const draft = await createPlan('EDU-39 middle gap UI', gap);
  expect((await finishEditing(draft)).status).toBe(200);
  await login(page, USERS.vp);
  await pickYear(page, E2E.schoolYear);
  await spaGo(page, `/education/school-year-plans/${draft.plan.id}/edit`);
  await expect(page.getByText(/Bị trống ngày chưa tạo chủ đề/).first()).toBeVisible({ timeout: 30_000 });
});

test('EDU-122 UI: năm chưa cấu hình học kỳ thì không có tổng tuần và cảnh báo', async ({ page }) => {
  const draft = await createPlan('EDU-122 no semesters', edgeThemes());
  expect((await finishEditing(draft)).status).toBe(200);
  const { year } = ids();
  sql(`update school_years set semester1_start=null, semester1_end=null, semester2_start=null, semester2_end=null where id = ${year}`);
  try {
    await login(page, USERS.vp);
    await pickYear(page, E2E.schoolYear);
    await spaGo(page, `/education/school-year-plans/${draft.plan.id}/edit`);
    await expect(page.getByRole('heading').first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Chủ đề E2E 1/).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Tổng: \d+ tuần học/)).toHaveCount(0);
    await expect(page.getByText(/Chưa có chủ đề cho ngày học/)).toHaveCount(0);
  } finally {
    sql(
      `update school_years set semester1_start='${SEM.s1Start}', semester1_end='${SEM.s1End}', semester2_start='${SEM.s2Start}', semester2_end='${SEM.s2End}' where id = ${year}`,
    );
  }
});

test('EDU-47: trang Dự kiến chủ đề – chủ đề nhánh không có Nhập file (xem và sửa)', async ({ page }) => {
  // Lớp Chồi 1 năm đang hoạt động của teacher1 (GVCN); chỉ bật chế độ sửa, không lưu gì
  const classId = sql(
    `select c.id from classrooms c join school_years y on y.id = c.school_year_id where c.name = '${E2E.classroomName}' and y.status = 'ACTIVE' limit 1`,
  );
  await login(page, USERS.teacher1);
  await spaGo(page, `/education/branches/${classId}`);
  await expect(page.getByRole('button', { name: 'Xuất file' }).first()).toBeVisible({ timeout: 30_000 });
  expect(await actionCount(page, 'Nhập file')).toBe(0);
  // GVCN sửa được lịch nhánh lớp mình (EDU-111) ⇒ phải có Chỉnh sửa; vào sửa rồi vẫn không có Nhập file
  expect(await actionCount(page, 'Chỉnh sửa')).toBe(1);
  await clickAction(page, 'Chỉnh sửa');
  await expect(page.getByRole('button', { name: 'Hủy', exact: true }).first()).toBeVisible();
  expect(await actionCount(page, 'Nhập file')).toBe(0);
});
