import { test, expect } from '@playwright/test';
import {
  api,
  USERS,
  sql,
  editHeaders,
  newSession,
  yearPlanBody,
  ids,
  addTeamLeader,
  teamLeaderOf,
  deletePlans,
} from '../support/realBe.mjs';
import { login, pickYear, spaGo } from '../support/ui.mjs';

test.skip(!process.env.E2E_PG_DB?.startsWith('carenest_014_e2e_edu62_'), 'Chạy trên bản sao riêng cho EDU-62');
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);
const teacher = USERS.teacher1;
const call = async (method, path, body, user) => {
  const r = await api(user, method, path, { body });
  expect(r.status, r.desc).toBe(200);
  return r.data;
};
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
const ok = (r) => {
  expect(r.status, r.desc).toBeGreaterThanOrEqual(200);
  expect(r.status, r.desc).toBeLessThan(300);
  return r.data;
};
const send = async (u, p) => {
  const session = newSession();
  ok(await action(u, p, 'start-editing', session));
  return ok(await action(u, await fetchPlan(p.id, u), 'submit', session));
};
const publish = async (p) => {
  await send(vp, p);
  return ok(await action(ht, await fetchPlan(p.id), 'issue'));
};
const teamList = async () => {
  const { year, ageGroup } = ids();
  const list = await call('GET', goals + '?planLevel=TEAM&schoolYearId=' + year + '&size=100', undefined, teacher);
  return list.items.filter((p) => p.ageGroupId === ageGroup);
};
const classSources = async () => {
  const { year, classroom } = ids();
  const docs = await call('GET', '/education-plans/class-docs?schoolYearId=' + year, undefined, teacher);
  return docs.branchPlans.filter((b) => b.id.startsWith('bp_' + classroom + '_')).map((b) => b.id);
};
const teamDraft = async () => {
  const item = (await teamList()).find((p) => p.status === 'DRAFT');
  expect(item).toBeTruthy();
  return fetchPlan(item.id, teacher);
};
const nextAnnual = async (p, change) => {
  const version = ok(await action(vp, p, 'versions'));
  return updatePlan(vp, await fetchPlan(version.id), change);
};

let first, second, third, team, publishedTeam;
test.beforeAll(async () => {
  const { year, ageGroup } = ids();
  const years =
    "select id from edu_year_plans where title like '[E2E] EDU62%' and school_year_id=" + year + ' and age_group_id=' + ageGroup;
  deletePlans('select id from edu_team_plans where year_plan_id in (' + years + ')', years);
  sql(
    "update school_years set prep_date=current_date,semester1_start='2027-09-06',semester1_end='2027-12-31',semester2_start='2028-01-03',semester2_end='2028-04-28' where id=" +
      year,
  );
  if (!teamLeaderOf(ageGroup, year)) addTeamLeader(teacher);
  expect(teamLeaderOf(ageGroup, year)).toBe(teacher);
});

test('EDU-72 ban hành năm tạo tổ, giữ nguyên đến khi năm V2 được ban hành', async () => {
  const b = await annual();
  b.title = '[E2E] EDU62 năm';
  goal(b).contents.push({ text: 'Nội dung sẽ bỏ', themeKeys: [] });
  b.domains[0].rows.push({ kind: 'goal', text: 'Mục tiêu sẽ bỏ', contents: [{ text: 'Dòng sẽ bỏ', themeKeys: [] }] });
  const session = newSession();
  const created = ok(await create(b, session));
  ok(await action(vp, created, 'submit', session));
  first = ok(await action(ht, await fetchPlan(created.id), 'issue'));
  team = await updatePlan(teacher, await teamDraft(), (body) => {
    goal(body).contents[0].themeKeys = body.themes.map((t) => t.key);
    goal(body).contents[1].themeKeys = [body.themes[0].key];
    goal(body).contents.push({ text: 'Dòng riêng', themeKeys: [body.themes[0].key] });
    body.domains[0].rows.at(-1).contents[0].themeKeys = [body.themes[0].key];
  });
  second = await nextAnnual(first, (body) => {
    body.themes[0].name = 'Chủ đề mới tháng 9';
    const last = body.themes.pop();
    body.themes.push({ ...last, id: null, key: 'new', name: 'Chủ đề thay thế', abbr: 'TT' });
    body.domains[0].rows.pop();
    goal(body).contents.pop();
    goal(body).contents[0].text = 'Nội dung mới tháng 9';
    goal(body).contents.push({ text: 'Nội dung mới chưa tích', themeKeys: [] });
  });
  expect((await teamDraft()).curriculumSourcePlanId).toBe(first.id);
});

test('EDU-62 chưa ban hành giữ đúng tích theo gốc, bỏ liên kết mất nguồn, không tự tích mới', async () => {
  // Simulate a column that ended before this publication on the isolated test database.
  sql(
    "update edu_themes set start_date='2026-09-07', end_date='2026-09-18' where team_plan_id=" + team.id + ' and id=' + team.themes[0].id,
  );
  second = await publish(second);
  const synced = await teamDraft();
  expect(synced.id).toBe(team.id);
  expect(synced.curriculumSourcePlanId).toBe(second.id);
  expect(synced.themes.map((t) => t.name)).toEqual(second.themes.map((t) => t.name));
  expect(synced.themes[0].id).toBe(team.themes[0].id);
  expect(synced.themes[0].endDate).toBe(second.themes[0].endDate);
  expect(synced.domains.flatMap((d) => d.rows).filter((r) => r.kind === 'goal')).toHaveLength(1);
  const contents = goal(synced).contents;
  expect(contents.map((c) => c.text).sort()).toEqual(['Nội dung mới tháng 9', 'Nội dung mới chưa tích', 'Dòng riêng'].sort());
  const ticks = (text) => contents.find((c) => c.text === text).themeIds;
  expect(ticks('Nội dung mới tháng 9').sort()).toEqual(
    team.themes
      .slice(0, -1)
      .map((t) => t.id)
      .sort(),
  );
  expect(ticks('Dòng riêng')).toEqual([team.themes[0].id]);
  expect(ticks('Nội dung mới chưa tích')).toEqual([]);
  expect(synced.reviewItems.filter((i) => !i.resolved)).toHaveLength(0);
});

test('EDU-62 màn hình tổ hiện đúng dấu tích đã giữ và cột mới để trống', async ({ page }) => {
  const synced = await teamDraft();
  await login(page, teacher);
  await spaGo(page, '/education/goals');
  await pickYear(page, '2027-2028');
  await spaGo(page, '/education/goals/' + synced.id + '/edit');
  const ticks = page.locator('.ga-curriculum-fixed button.ga-theme-tick:enabled');
  await expect(ticks.first()).toBeVisible({ timeout: 20000 });
  await expect(ticks).toHaveCount(27);
  await expect(ticks.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(ticks.nth(8)).toHaveAttribute('aria-pressed', 'false');
  await expect(ticks.and(page.locator('[aria-pressed="true"]'))).toHaveCount(9);
  await expect(page.locator('.ga-source-review-cell')).toHaveCount(0);
  await expect(page.getByLabel('Xem mục tiêu của Chủ đề thay thế', { exact: true }).first()).toBeVisible();
  await spaGo(page, '/education/goals');
});

test('EDU-62 chờ duyệt về nháp khi đổi năm và gửi lại được', async () => {
  team = await updatePlan(teacher, await teamDraft(), (b) => {
    goal(b).contents[0].text = 'Nội dung tổ sửa riêng';
    goal(b).contents[0].themeKeys = b.themes.map((t) => t.key);
  });
  await send(teacher, team);
  third = await nextAnnual(second, (b) => {
    goal(b).text = 'Mục tiêu năm lần ba';
    goal(b).contents[0].text = 'Nội dung năm lần ba';
  });
  expect((await fetchPlan(team.id, teacher)).status).toBe('REVIEW');
  third = await publish(third);
  const synced = await teamDraft();
  expect(synced.id).toBe(team.id);
  expect(synced.curriculumSourcePlanId).toBe(third.id);
  expect(goal(synced).text).toBe('Mục tiêu năm lần ba');
  expect(goal(synced).contents[0].themeIds).toHaveLength(9);
  expect(goal(synced).contents[0].text).toBe('Nội dung tổ sửa riêng');
  const pending = synced.reviewItems.filter((i) => !i.resolved);
  expect(pending).toHaveLength(1);
  expect(pending[0].itemId).toBe(goal(synced).contents[0].id);
  const session = newSession();
  ok(await action(teacher, synced, 'start-editing', session));
  const rejected = await action(teacher, await fetchPlan(team.id, teacher), 'submit', session);
  expect([400, 409]).toContain(rejected.status);
  const current = await fetchPlan(team.id, teacher);
  ok(
    await api(teacher, 'POST', goals + '/' + team.id + '/review/' + pending[0].reviewItemId + '/resolve', {
      body: { expectedSourcePlanId: third.id },
      headers: editHeaders(session, current.revision),
    }),
  );
  const reviewed = await fetchPlan(team.id, teacher);
  expect(reviewed.reviewItems.every((i) => i.resolved)).toBe(true);
  ok(await action(teacher, reviewed, 'submit', session));
  expect(await classSources()).not.toContain('bp_' + ids().classroom + '_' + team.id);
  publishedTeam = ok(await action(vp, await fetchPlan(team.id, vp), 'issue'));
  expect(publishedTeam.status).toBe('APPROVED');
  expect(await classSources()).toContain('bp_' + ids().classroom + '_' + team.id);
});

test('EDU-72 tổ đã ban hành giữ bản hiệu lực cho lớp và tạo bản rà soát riêng', async () => {
  const fourth = await publish(
    await nextAnnual(third, (b) => {
      b.themes[0].name = 'Chủ đề năm lần bốn';
    }),
  );
  const draft = await teamDraft();
  expect(draft.id).not.toBe(publishedTeam.id);
  const sources = await classSources();
  expect(sources).toContain('bp_' + ids().classroom + '_' + publishedTeam.id);
  expect(sources).not.toContain('bp_' + ids().classroom + '_' + draft.id);
  expect(draft.curriculumSourcePlanId).toBe(fourth.id);
  expect(draft.reviewItems.some((r) => !r.resolved)).toBe(true);
  const old = await fetchPlan(publishedTeam.id, teacher);
  expect(old.status).toBe('APPROVED');
  expect(old.curriculumSourcePlanId).toBe(third.id);
  expect(old.themes[0].name).toBe('Chủ đề mới tháng 9');
  expect((await teamList()).filter((p) => p.current).map((p) => p.id)).toEqual([old.id]);
});
