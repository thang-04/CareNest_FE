import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { api, beReachable, deletePlans, sql } from '../support/realBe.mjs';
import { SEED, addDays, buildThemes, tickedTeamRequest, todayIso, yearPlanRequest } from './seedData.mjs';

const THEMES = buildThemes();

// Seed + kiểm thử tích hợp kế hoạch giáo dục theo bản nghiệp vụ chuẩn, trên BE thật và Keycloak thật.
// Dựng dữ liệu cho năm học 2026-2027, nhóm Mẫu giáo 4–5 tuổi, để lại sau khi chạy (Tiền dùng để thử tay).
// Chạy lại được: bước đầu xóa sạch dữ liệu kế hoạch giáo dục của năm/nhóm tuổi này.
test.describe.configure({ mode: 'serial' });
test.setTimeout(180_000);

const U = { vp: 'viceprincipal', ht: 'principal', tl: 'teacher1', gv2: 'teacher2' };
const GOALS = '/education-plans/goals';
const DOCS = '/education-plans/class-docs';
const ctx = {};

const headers = (revision) => ({
  'X-Plan-Revision': String(revision ?? 0),
  'Idempotency-Key': randomUUID(),
  'X-Edit-Session': randomUUID(),
});
const ok = (res, what) =>
  expect([200, 201], `${what}: ${res.status} ${res.errorCode} ${res.desc} ${JSON.stringify(res.data)?.slice(0, 600)}`).toContain(
    res.status,
  );
const planAct = async (user, id, call, body = {}) => {
  const plan = (await api(user, 'GET', `${GOALS}/${id}`)).data;
  return api(user, 'POST', `${GOALS}/${id}/${call}`, { body, headers: headers(plan.contentRevision ?? plan.revision) });
};

/** Xóa mọi dữ liệu kế hoạch giáo dục của năm học/nhóm tuổi seed (kể cả tài liệu lớp và kết quả đánh giá theo giáo án). */
const wipeSeed = (yearId, ageGroupId) =>
  deletePlans(
    `select id from edu_team_plan_docs where school_year_id=${yearId} and age_group_id=${ageGroupId}`,
    `select id from edu_year_plan_docs where school_year_id=${yearId} and age_group_id=${ageGroupId}`,
  );

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy ở :8080');
  ctx.yearId = Number(sql(`select id from school_years where name='${SEED.schoolYearName}'`));
  ctx.ageGroupId = SEED.ageGroupDbId;
  ctx.classes = sql(`select id, name from classrooms where school_year_id=${ctx.yearId} and age_group_id=${ctx.ageGroupId} order by name`)
    .split('\n')
    .map((l) => l.split('|'))
    .map(([id, name]) => ({ id: Number(id), name }));
});

test('SEED-01 dọn dữ liệu cũ của năm học/nhóm tuổi seed', async () => {
  wipeSeed(ctx.yearId, ctx.ageGroupId);
  expect(Number(sql(`select count(*) from edu_year_plan_docs where school_year_id=${ctx.yearId} and age_group_id=${ctx.ageGroupId}`))).toBe(
    0,
  );
});

test('SEED-02 PHT lập kế hoạch năm học từ Chương trình GDMN của Bộ (EDU-28, EDU-55); GV không lập được (EDU-02)', async () => {
  const curriculum = await api(U.vp, 'GET', `/education-plans/curriculum/goals?ageGroupId=${ctx.ageGroupId}`);
  ok(curriculum, 'đọc Chương trình Bộ');
  expect(curriculum.data.length).toBeGreaterThan(50);
  ctx.body = yearPlanRequest({ schoolYearId: ctx.yearId, ageGroupId: ctx.ageGroupId, curriculum: curriculum.data, themes: THEMES });
  const denied = await api(U.gv2, 'POST', GOALS, { body: ctx.body, headers: headers(0) });
  expect(denied.status).toBe(403);
  const created = await api(U.vp, 'POST', GOALS, { body: ctx.body, headers: headers(0) });
  ok(created, 'tạo kế hoạch năm');
  ctx.yearPlanId = created.data.id;
  expect(created.data.status).toBe('DRAFT');
  expect(created.data.themes).toHaveLength(THEMES.length);
  // EDU-01: một chuỗi kế hoạch năm cho mỗi (năm học, nhóm tuổi)
  const again = await api(U.vp, 'POST', GOALS, { body: ctx.body, headers: headers(0) });
  expect(again.status).toBeGreaterThanOrEqual(400);
});

test('SEED-03 quá hạn (ngày bắt đầu năm học đã qua) ⇒ gửi bị chặn; HT mở hạn, PHT gửi, HT ban hành (EDU-109, EDU-70)', async () => {
  const blocked = await planAct(U.vp, ctx.yearPlanId, 'submit', { note: null });
  expect(blocked.status, `${blocked.errorCode} ${blocked.desc}`).toBeGreaterThanOrEqual(400);
  // EDU-109 (4): chỉ HT mở hạn; ngày mới phải sau hôm nay
  expect((await planAct(U.vp, ctx.yearPlanId, 'unlock', { note: 'Mở hạn', deadline: addDays(todayIso(), 10) })).status).toBe(403);
  expect((await planAct(U.ht, ctx.yearPlanId, 'unlock', { note: 'Mở hạn', deadline: todayIso() })).status).toBe(400);
  ok(
    await planAct(U.ht, ctx.yearPlanId, 'unlock', { note: 'Mở hạn để lập kế hoạch năm (seed)', deadline: addDays(todayIso(), 20) }),
    'HT mở hạn',
  );
  ok(await planAct(U.vp, ctx.yearPlanId, 'submit', { note: 'Gửi duyệt kế hoạch năm học' }), 'PHT gửi');
  // EDU-05: người soạn không tự duyệt; EDU-70: PHT soạn chỉ HT duyệt
  expect((await planAct(U.vp, ctx.yearPlanId, 'issue', { note: null })).status).toBeGreaterThanOrEqual(400);
  ok(await planAct(U.ht, ctx.yearPlanId, 'issue', { note: 'Đồng ý ban hành' }), 'HT ban hành');
  const plan = (await api(U.ht, 'GET', `${GOALS}/${ctx.yearPlanId}`)).data;
  expect(plan.status).toBe('APPROVED');
});

test('SEED-04 ban hành năm tự tạo kế hoạch tổ Nháp nối nguồn năm (EDU-72, EDU-91)', async () => {
  const teams = await api(U.tl, 'GET', `${GOALS}?planLevel=TEAM&schoolYearId=${ctx.yearId}&size=50`);
  ok(teams, 'danh sách kế hoạch tổ');
  const team = teams.data.items.find((p) => String(p.ageGroupId) === String(ctx.ageGroupId));
  expect(team, 'kế hoạch tổ tự tạo').toBeTruthy();
  ctx.teamPlanId = team.id;
  const detail = (await api(U.tl, 'GET', `${GOALS}/${team.id}`)).data;
  expect(detail.status).toBe('DRAFT');
  expect(String(detail.curriculumSourcePlanId)).toBe(String(ctx.yearPlanId));
  expect(detail.themes).toHaveLength(THEMES.length);
});

const ROLE_USER = { VICE_PRINCIPAL: U.vp, PRINCIPAL: U.ht, TEAM_LEADER: U.tl };
/** Duyệt lần lượt theo chuỗi đang chờ (EDU-54, EDU-93) tới khi ban hành; trả bản cuối. */
async function approvePlanChain(id) {
  for (let i = 0; i < 4; i++) {
    // EDU-73 (3): người không duyệt bước đang chờ nhận 403 7384 ⇒ đọc bằng người được thấy
    let plan;
    for (const u of [U.vp, U.ht, U.tl]) {
      const res = await api(u, 'GET', `${GOALS}/${id}`);
      if (res.status === 200) {
        plan = res.data;
        break;
      }
    }
    if (plan.status === 'APPROVED') return plan;
    const user = ROLE_USER[plan.review?.waitingRole];
    expect(user, `vai trò đang chờ ${plan.review?.waitingRole}`).toBeTruthy();
    ok(await planAct(user, id, 'issue', { note: 'Đồng ý' }), `${plan.review.waitingRole} duyệt`);
  }
  return (await api(U.vp, 'GET', `${GOALS}/${id}`)).data;
}

test('SEED-05 Tổ trưởng tích nội dung vào chủ đề, gửi kế hoạch tổ, HT mở hạn, PHT/HT duyệt ⇒ ban hành (EDU-09, EDU-69, EDU-70, EDU-109)', async () => {
  // Chưa tích ⇒ gửi bị chặn vì MT chưa có nội dung nào trong chủ đề (EDU-69) — kiểm sau khi mở hạn
  const draft = (await api(U.tl, 'GET', `${GOALS}/${ctx.teamPlanId}`)).data;
  ok(
    await api(U.tl, 'PUT', `${GOALS}/${ctx.teamPlanId}`, {
      body: tickedTeamRequest(draft),
      headers: headers(draft.contentRevision ?? draft.revision),
    }),
    'TT tích nội dung',
  );
  const blocked = await planAct(U.tl, ctx.teamPlanId, 'submit', { note: null });
  expect(blocked.status, 'quá hạn ⇒ chặn gửi').toBeGreaterThanOrEqual(400);
  ok(
    await planAct(U.ht, ctx.teamPlanId, 'unlock', { note: 'Mở hạn kế hoạch tổ (seed)', deadline: addDays(todayIso(), 20) }),
    'HT mở hạn tổ',
  );
  // GV không phải tổ trưởng không gửi được kế hoạch tổ (EDU-02, EDU-38)
  expect((await planAct(U.gv2, ctx.teamPlanId, 'submit', { note: null })).status).toBeGreaterThanOrEqual(400);
  ok(await planAct(U.tl, ctx.teamPlanId, 'submit', { note: 'Gửi duyệt kế hoạch tổ' }), 'TT gửi');
  // Người soạn không tự duyệt (EDU-05)
  expect((await planAct(U.tl, ctx.teamPlanId, 'issue', { note: null })).status).toBeGreaterThanOrEqual(400);
  const plan = await approvePlanChain(ctx.teamPlanId);
  expect(plan.status).toBe('APPROVED');
});

/* ---------- Tài liệu lớp (EDU-12..18, EDU-75, EDU-98) ---------- */

const HOMEROOM2 = '0964083992'; // GV chủ nhiệm Lớp Chồi 2 (dữ liệu dev)
const classDocs = async (user, query = '') => (await api(user, 'GET', `${DOCS}${query}`)).data;
const pkgKey = (cls, no) => `sp_${cls}_${ctx.teamPlanId}_${no}`;
const packageOf = async (user, cls, no) => (await classDocs(user)).semesterPackages.find((p) => p.id === pkgKey(cls, no));
const docAct = (user, kind, key, version, body) =>
  api(user, 'POST', `${DOCS}/${kind}/${key}/actions`, {
    body,
    headers: { 'X-Class-Doc-Version': String(version), 'Idempotency-Key': randomUUID() },
  });
// EDU-73: HT/PHT không phụ trách chỉ thấy khung bản chưa ban hành ⇒ lấy version ở đúng màn của họ
const overdueVersion = async (key) =>
  (await classDocs(U.ht, `/overdue?schoolYearId=${ctx.yearId}`)).semesterPackages.find((p) => p.id === key)?.version;
const reviewVersion = async (user, kind, key) => {
  const docs = await classDocs(user, '?view=REVIEW');
  const list = kind === 'semester' ? docs.semesterPackages : docs.themeDossiers;
  return list.find((p) => p.id === key)?.version;
};

/** Lịch nhánh dạng v2 lấy nguyên mẫu nhánh của tổ (BE:EDU-14, như Web khi lớp chưa lưu lịch riêng). */
async function saveBranchFromTemplates(user, cls) {
  const team = (await api(user, 'GET', `${GOALS}/${ctx.teamPlanId}`)).data;
  const key = `bp_${cls}_${ctx.teamPlanId}`;
  // D11/V265: tổ ban hành ⇒ lớp đã có lịch nhánh chép từ tổ; lưu theo phiên bản hiện có (chưa có thì -1)
  const current = (await classDocs(user)).branchPlans?.find((p) => p.id === key);
  return api(user, 'PUT', `${DOCS}/branch/${key}`, {
    body: {
      classId: String(cls),
      yearPlanId: String(ctx.teamPlanId),
      schemaVersion: 2,
      themeSchedules: team.themes.map((t) => ({ themeId: String(t.id), startDate: t.startDate, endDate: t.endDate })),
      branches: team.branchTemplates.map((t) => ({
        key: randomUUID(),
        themeId: String(t.themeId),
        sourceTemplateId: t.id,
        name: t.name,
        startDate: t.startDate,
        endDate: t.endDate,
        note: '',
      })),
    },
    headers: { 'X-Class-Doc-Version': String(current?.version ?? -1) },
  });
}

/** MT của chủ đề = MT có nội dung tổ tích vào chủ đề (EDU-09, EDU-121). */
const themeGoals = (themeId) =>
  ctx.team.domains
    .flatMap((d) => d.rows)
    .filter((r) => r.kind === 'goal' && (r.contents || []).some((c) => (c.themeIds || []).map(String).includes(String(themeId))));
const cardOf = (g) => ({
  id: `c${g.id}`,
  slot: 'hoc',
  name: `Hoạt động học: ${g.text.slice(0, 60)}`,
  goalIds: [String(g.id)],
  contentRefs: [],
});

/**
 * Soạn mọi phần còn thiếu của gói học kỳ (EDU-75): kế hoạch chủ đề có một thẻ hoạt động mỗi MT (EDU-78),
 * kế hoạch tuần xếp lần lượt các thẻ vào giờ học Thứ 2–6 ⇒ mọi MT của chủ đề được dạy ít nhất một ngày (EDU-80).
 */
async function fillPackage(user, cls, no) {
  const themeName = Object.fromEntries(ctx.team.themes.map((t) => [String(t.id), t.name]));
  const missing = (await packageOf(user, cls, no)).missing || [];
  const weeksOf = (themeId) => missing.filter((m) => m.kind === 'week' && String(m.themeId) === String(themeId)).map((m) => m.weekStart);
  for (const m of missing) {
    const pkg = await packageOf(user, cls, no);
    const base = { classId: String(cls), yearPlanId: String(ctx.teamPlanId), themeId: String(m.themeId) };
    const goals = themeGoals(m.themeId);
    let body;
    if (m.kind === 'theme') {
      body = {
        ...base,
        rows: {},
        activities: goals.map(cardOf),
        envIn: 'Góc xây dựng, góc phân vai, góc sách',
        envOut: 'Sân trường, vườn cổ tích',
      };
    } else {
      const weeks = weeksOf(m.themeId);
      const slots = weeks.length * 5;
      const offset = weeks.indexOf(m.weekStart) * 5;
      const picks = {};
      goals.forEach((g, i) => {
        if (i % slots < offset || i % slots >= offset + 5) return;
        (picks[`hoc.${(i % slots) - offset}`] ||= []).push({ cardId: `c${g.id}`, text: cardOf(g).name, goalIds: [String(g.id)] });
      });
      body = { ...base, weekStart: m.weekStart, aims: { knowledge: `Trẻ biết nội dung chủ đề ${themeName[String(m.themeId)]}` }, picks };
    }
    ok(
      await api(user, 'PUT', `${DOCS}/${m.kind}/${m.kind === 'theme' ? `tp_${cls}_${m.themeId}` : `wp_${cls}_${m.weekStart}`}`, {
        body,
        headers: { 'X-Class-Doc-Version': '-1', 'X-Dossier-Version': String(pkg.version) },
      }),
      `soạn ${m.kind} ${m.themeId} ${m.weekStart || ''}`,
    );
  }
  expect((await packageOf(user, cls, no)).missing || []).toEqual([]);
}

test('SEED-06 Lớp Chồi 1: lịch nhánh theo mẫu tổ; GV thứ hai không soạn; gói HK1 quá hạn ⇒ HT mở hạn ⇒ gửi ⇒ PHT duyệt ⇒ tạo hồ sơ chủ đề (EDU-14, EDU-75, EDU-98, EDU-109)', async () => {
  ctx.team = (await api(U.tl, 'GET', `${GOALS}/${ctx.teamPlanId}`)).data;
  ctx.cls1 = Number(sql(`select id from classrooms where name='Lớp Chồi 1' and school_year_id=${ctx.yearId}`));
  ctx.cls2 = Number(sql(`select id from classrooms where name='Lớp Chồi 2' and school_year_id=${ctx.yearId}`));
  // GV thứ hai xem được nhưng không soạn lịch nhánh (EDU-73 (1): chỉ GV chủ nhiệm)
  expect((await saveBranchFromTemplates(U.gv2, ctx.cls1)).status).toBeGreaterThanOrEqual(400);
  ok(await saveBranchFromTemplates(U.tl, ctx.cls1), 'GVCN lưu lịch nhánh');
  await fillPackage(U.tl, ctx.cls1, 1);
  const pkg = await packageOf(U.tl, ctx.cls1, 1);
  expect(pkg.deadlineState, 'hạn = ngày bắt đầu học kỳ đã qua').toBe('OVERDUE');
  // Chưa ban hành ⇒ chưa có hồ sơ chủ đề (EDU-98, Tiền 09/12/2026)
  expect((await classDocs(U.tl)).themeDossiers.filter((d) => String(d.classId) === String(ctx.cls1))).toEqual([]);
  const blocked = await docAct(U.tl, 'semester', pkg.id, pkg.version, { action: 'submit' });
  expect(blocked.errorCode, 'quá hạn ⇒ 7385').toBe(7385);
  // Chỉ HT mở hạn, cần lý do và hạn sau hôm nay (EDU-109)
  const v = await overdueVersion(pkg.id);
  expect((await docAct(U.vp, 'semester', pkg.id, v, { action: 'extend', note: 'x', deadline: addDays(todayIso(), 10) })).status).toBe(403);
  expect((await docAct(U.ht, 'semester', pkg.id, v, { action: 'extend', note: ' ', deadline: addDays(todayIso(), 10) })).status).toBe(400);
  expect((await docAct(U.ht, 'semester', pkg.id, v, { action: 'extend', note: 'Lý do', deadline: todayIso() })).status).toBe(400);
  ok(
    await docAct(U.ht, 'semester', pkg.id, v, { action: 'extend', note: 'Lớp mới nhận GV (seed)', deadline: addDays(todayIso(), 20) }),
    'HT mở hạn',
  );
  const fresh = await packageOf(U.tl, ctx.cls1, 1);
  ok(
    await docAct(U.tl, 'semester', pkg.id, fresh.version, { action: 'submit', note: 'Gửi duyệt kế hoạch giáo dục chủ đề HK1' }),
    'GVCN gửi',
  );
  // Tổ trưởng là người soạn ⇒ bỏ bước tổ trưởng, chờ PHT (EDU-05, EDU-70)
  const rv = await reviewVersion(U.vp, 'semester', pkg.id);
  expect(rv, 'gói nằm trong hàng chờ PHT').not.toBeUndefined();
  const done = await docAct(U.vp, 'semester', pkg.id, rv, { action: 'approve', note: 'Đồng ý ban hành' });
  ok(done, 'PHT duyệt');
  expect(done.data.status).toBe('APPROVED');
  const dossiers = (await classDocs(U.tl)).themeDossiers.filter((d) => String(d.classId) === String(ctx.cls1));
  expect(dossiers.map((d) => d.themeId).sort()).toEqual(pkg.themeIds.map(String).sort());
});

const dayBody = (w, i) => {
  const row = (title, teacher, child) => ({ id: randomUUID(), title, teacher, child, note: '' });
  const branch = ctx.team.branchTemplates.find((b) => b.startDate === w.weekStart)?.name || 'chủ đề';
  return {
    id: `dd_${w.id.slice(3)}`,
    classId: String(w.classId),
    yearPlanId: String(w.yearPlanId),
    themeId: String(w.themeId),
    weekStart: w.weekStart,
    days: [0, 1, 2, 3, 4].map((d) => ({
      date: addDays(w.weekStart, d),
      sections: {
        hoc: {
          aims: `Trẻ kể được về ${branch.toLowerCase()}`,
          prep: 'Tranh ảnh, video, bút màu',
          rows: [row(`Hoạt động ${d + 1}: ${branch}`, 'Cô giới thiệu, đặt câu hỏi gợi mở', 'Trẻ quan sát, trả lời')],
        },
        ngoai_troi: {
          aims: 'Trẻ vận động, quan sát thiên nhiên',
          prep: 'Sân trường',
          rows: [row('Quan sát bầu trời', 'Cô hướng dẫn', 'Trẻ quan sát')],
        },
        goc: {
          aims: 'Trẻ chơi đúng vai',
          prep: 'Đồ chơi các góc',
          rows: [row('Góc phân vai: gia đình', 'Cô gợi ý vai', 'Trẻ nhận vai, chơi')],
        },
        chieu: { aims: 'Ôn bài buổi sáng', prep: 'Sách, tranh', rows: [row('Ôn bài hát', 'Cô bắt nhịp', 'Trẻ hát')] },
      },
    })),
    dayGoals: [[], [], [], [], []],
    _i: i,
  };
};

async function writeDays(user, cls, themeId, weeks) {
  for (const w of weeks) {
    const docs = await classDocs(user);
    const dossier = docs.themeDossiers.find((d) => String(d.classId) === String(cls) && String(d.themeId) === String(themeId));
    const { _i, ...body } = dayBody(w, 0);
    ok(
      await api(user, 'PUT', `${DOCS}/day/${body.id}`, {
        body,
        headers: { 'X-Class-Doc-Version': '-1', 'X-Dossier-Version': String(dossier.version) },
      }),
      `giáo án tuần ${w.weekStart}`,
    );
  }
}

test('SEED-07 Lớp Chồi 1: soạn giáo án ngày chủ đề 1, gửi hồ sơ chủ đề, PHT duyệt; chủ đề 2 soạn dở 1 tuần (EDU-16, EDU-74, EDU-118)', async () => {
  const docs = await classDocs(U.tl);
  const [first, second] = THEMES.slice(0, 2).map(([name]) => ctx.team.themes.find((t) => t.name === name));
  const weeksOf = (t) => docs.weekPlans.filter((w) => String(w.classId) === String(ctx.cls1) && String(w.themeId) === String(t.id));
  // GV thứ hai không soạn giáo án ngày (EDU-73 (1))
  const w0 = weeksOf(first)[0];
  const d0 = docs.themeDossiers.find((d) => String(d.classId) === String(ctx.cls1) && String(d.themeId) === String(first.id));
  const { _i, ...b0 } = dayBody(w0, 0);
  expect(
    (
      await api(U.gv2, 'PUT', `${DOCS}/day/${b0.id}`, {
        body: b0,
        headers: { 'X-Class-Doc-Version': '-1', 'X-Dossier-Version': String(d0.version) },
      })
    ).status,
  ).toBeGreaterThanOrEqual(400);
  await writeDays(U.tl, ctx.cls1, first.id, weeksOf(first));
  await writeDays(U.tl, ctx.cls1, second.id, weeksOf(second).slice(0, 1));
  const dossier = (await classDocs(U.tl)).themeDossiers.find((d) => d.id === d0.id);
  ok(
    await docAct(U.tl, 'dossier', dossier.id, dossier.version, { action: 'submit', note: 'Gửi duyệt giáo án chủ đề 1' }),
    'gửi hồ sơ chủ đề',
  );
  const rv = await reviewVersion(U.vp, 'dossier', dossier.id);
  expect(rv, 'hồ sơ trong hàng chờ PHT').not.toBeUndefined();
  const done = await docAct(U.vp, 'dossier', dossier.id, rv, { action: 'approve', note: 'Đồng ý' });
  ok(done, 'PHT duyệt hồ sơ');
  expect(done.data.status).toBe('APPROVED');
});

test('SEED-08 Lớp Chồi 2: lịch nhánh, gói HK1 mở hạn và gửi ⇒ để Chờ duyệt cho hàng chờ PHT; HK2 Lớp Chồi 1 soạn đủ, để Nháp', async () => {
  ok(await saveBranchFromTemplates(HOMEROOM2, ctx.cls2), 'GVCN Chồi 2 lưu lịch nhánh');
  await fillPackage(HOMEROOM2, ctx.cls2, 1);
  const pkg = await packageOf(HOMEROOM2, ctx.cls2, 1);
  ok(
    await docAct(U.ht, 'semester', pkg.id, await overdueVersion(pkg.id), {
      action: 'extend',
      note: 'Mở hạn (seed)',
      deadline: addDays(todayIso(), 20),
    }),
    'HT mở hạn Chồi 2',
  );
  const fresh = await packageOf(HOMEROOM2, ctx.cls2, 1);
  ok(await docAct(HOMEROOM2, 'semester', pkg.id, fresh.version, { action: 'submit', note: 'Gửi duyệt HK1 Chồi 2' }), 'GVCN Chồi 2 gửi');
  // GV không phải tổ trưởng ⇒ bước đầu là tổ trưởng (EDU-70, cấu hình TEAM_LEADER → VICE_PRINCIPAL)
  expect((await reviewVersion(U.tl, 'semester', pkg.id)) ?? (await reviewVersion(U.vp, 'semester', pkg.id))).not.toBeUndefined();
  await fillPackage(U.tl, ctx.cls1, 2);
  expect((await packageOf(U.tl, ctx.cls1, 2)).status).toBe('DRAFT');
});
