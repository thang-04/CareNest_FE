import { test, expect } from '@playwright/test';
import { api, beReachable, sql, classDocsOf, teamLeaderOfClass } from '../support/realBe.mjs';
import { actionCount, clickAction, login, spaGo, typedDate } from '../support/ui.mjs';

// System spec 003/004 qua giao diện (BE thật, E2E_PG_DB=carenest_merge): kế hoạch giáo dục chủ đề (nhánh + kế hoạch chủ đề + tuần) gửi/duyệt/
// trả lại/mở khóa ở trang Kế hoạch giáo dục chủ đề; trang Dự kiến chủ đề - chủ đề nhánh chỉ để sửa; HT lọc nhóm tuổi → lớp (EDU-73/74).
// teamlead34 = GV phụ trách chính lớp 3–4 tuổi cơ sở A (kiêm Tổ trưởng ⇒ chuỗi nhánh bỏ bước Tổ trưởng, gửi thẳng PHT).
test.describe.configure({ mode: 'serial' });

const U = { vp: 'viceprincipal', ht: 'principal', tl: 'teacher1', tl2: 'teacher2' };
const DOCS = '/education-plans/class-docs';
const SEMESTER2_START = '2027-01-18';
const run = Date.now() % 100000;
const dmy = (iso) => iso.split('-').reverse().join('/');
const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const isoPlus = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
let cls;
let target; // thứ Hai của tuần duy nhất còn trống tên (tuần học đầu tiên của học kỳ 2)

// PHT/HT thấy bản đang chờ duyệt ở danh sách duyệt (view=REVIEW); danh sách mặc định chỉ có bản đã ban hành.
// EDU-73: HT xem bản Nháp quá hạn qua màn Kế hoạch quá hạn (/overdue)
const listOf = (user) => {
  if (user === U.tl || user === U.tl2) return DOCS;
  if (user === U.ht) return `${DOCS}/overdue?schoolYearId=${sql(`select school_year_id from classrooms where id = ${Number(cls.id)}`)}`;
  return `${DOCS}?view=REVIEW`;
};
const packageOf = async (user, no) =>
  (await classDocsOf(user, listOf(user))).data.semesterPackages.find((p) => String(p.classId) === String(cls.id) && p.semesterNo === no);
// Spec 004: kế hoạch giáo dục chủ đề phải đủ kế hoạch chủ đề, kế hoạch tuần mới gửi được ⇒ soạn nhanh phần còn thiếu qua API (trừ tên nhánh)
const fillPackage = async (no) => {
  const pkg = await packageOf(U.tl, no);
  for (const m of pkg.missing || []) {
    if (m.kind === 'theme') {
      const res = await api(U.tl, 'PUT', `${DOCS}/theme/tp_${cls.id}_${m.themeId}`, {
        body: {
          classId: String(cls.id),
          yearPlanId: String(pkg.yearPlanId),
          themeId: String(m.themeId),
          rows: {},
          envIn: '[E2E] Góc chơi',
        },
        headers: { 'X-Class-Doc-Version': '-1' },
      });
      expect(res.status, res.desc).toBe(200);
    }
  }
  // Tải danh sách một lần (mỗi lần ~3 giây trên dữ liệu lớn); phiên bản gói lấy từ kết quả lưu tuần trước
  const root = await packageOf(U.tl, no);
  let dossierVersion = root.version;
  // Khóa tuần giống Web (classPlan.js): kế hoạch tổ phiên bản > 1 thêm hậu tố _<id kế hoạch>
  const plan = (await api(U.tl, 'GET', `/education-plans/goals/${root.yearPlanId}`)).data;
  const suffix = plan?.versionNo > 1 ? `_${root.yearPlanId}` : '';
  for (const m of root.missing || []) {
    if (m.kind !== 'week') continue;
    const res = await api(U.tl, 'PUT', `${DOCS}/week/wp_${cls.id}_${m.weekStart}${suffix}`, {
      body: {
        classId: String(cls.id),
        yearPlanId: String(root.yearPlanId),
        themeId: String(m.themeId),
        weekStart: m.weekStart,
        aims: { knowledge: '[E2E] Trẻ biết tên trường' },
      },
      headers: { 'X-Class-Doc-Version': '-1', 'X-Dossier-Version': String(dossierVersion) },
    });
    expect(res.status, res.desc).toBe(200);
    dossierVersion = res.data?.dossierVersion ?? (await packageOf(U.tl, no)).version;
  }
};
const branchOf = async (user) => (await classDocsOf(user, DOCS)).data.branchPlans.find((b) => String(b.classId) === String(cls.id));

// Thêm nhánh 1 tuần cho các tuần học chưa có tên của chủ đề được chọn; fresh ⇒ dựng lại các tuần đó (bỏ tên lần chạy trước)
const nameWeeks = async (pick, fresh = false) => {
  const branch = await branchOf(U.tl);
  const plan = (await api(U.tl, 'GET', `/education-plans/goals/${branch.yearPlanId}`)).data;
  const fullBreak = (monday) => (plan.breaks || []).some((b) => b.startDate <= monday && (b.endDate || b.startDate) >= addDays(monday, 4));
  const picked = (b) => branch.themeSchedules.some((s) => String(s.themeId) === String(b.themeId) && pick(s));
  const branches = branch.branches.filter((b) => !fresh || b.sourceTemplateId != null || !picked(b));
  const named = (monday) => branches.some((b) => b.startDate <= monday && b.endDate >= monday);
  for (const s of branch.themeSchedules) {
    if (!pick(s)) continue;
    for (let monday = s.startDate; monday <= s.endDate; monday = addDays(monday, 7)) {
      if (fullBreak(monday) || named(monday)) continue;
      if (fresh && !target) {
        target = monday;
        continue;
      }
      branches.push({
        key: crypto.randomUUID(),
        themeId: s.themeId,
        sourceTemplateId: null,
        name: `[E2E] Nhánh ${dmy(monday).slice(0, 5)}`,
        startDate: monday,
        endDate: addDays(monday, 4),
        note: '',
      });
    }
  }
  const { version, dossierVersion, review, permissions, names, notes, calendarRevision, durationPolicySnapshot, ...content } = branch;
  const saved = await api(U.tl, 'PUT', `${DOCS}/branch/${branch.id}`, {
    body: { ...content, branches },
    headers: { 'X-Class-Doc-Version': String(version), 'X-Dossier-Version': String(dossierVersion ?? version) },
  });
  expect(saved.status, saved.desc).toBe(200);
};

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy ở :8080');
  const me = await api(U.tl, 'GET', '/accounts/me');
  const docs = await classDocsOf(U.tl, DOCS);
  cls = docs.data.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId));
  test.skip(!cls, 'teamlead34 không có lớp phụ trách chính');
  const branch = docs.data.branchPlans.find((b) => String(b.classId) === String(cls.id));
  test.skip(!branch, 'Lớp chưa có lịch chủ đề nhánh');
  // Chạy lại được: đưa hai kế hoạch giáo dục chủ đề về Nháp, bỏ lần gửi/mở hạn của lần chạy trước (dữ liệu dev do bộ test tạo)
  sql(
    `delete from edu_plan_events where document_id in (select id from edu_plan_documents where doc_type='SEMESTER' and classroom_id=${cls.id});` +
      `update edu_plan_documents set status='DRAFT', approvals='[]'::jsonb where doc_type='SEMESTER' and classroom_id=${cls.id}`,
  );
  // Đặt tên mọi tuần học của chủ đề bắt đầu ở HK2 (nhánh 1 tuần), chừa đúng một tuần trống để giao diện nhập tên trước khi
  // chọn ngày. Chủ đề HK1 giữ nguyên: gói HK1 đã qua ngày bắt đầu nên khóa, chỉ sửa được sau khi PHT mở khóa (ST-003-08).
  await nameWeeks((s) => s.startDate >= SEMESTER2_START, true);
});

test('ST-003-05 nhập tên chủ đề nhánh trước khi chọn ngày: tuần tự thành nhánh 1 tuần, Lưu thành công', async ({ page }) => {
  test.skip(!target, 'Không còn tuần trống ở học kỳ 2');
  await login(page, U.tl);
  await spaGo(page, `/education/branches/${cls.id}`);
  await page.getByRole('button', { name: 'Chỉnh sửa' }).click();
  const cells = page.locator('textarea[aria-label^="Chủ đề nhánh tuần"]');
  const index = await cells.evaluateAll((list) => list.map((el) => !el.value.trim()).lastIndexOf(true));
  expect(index, 'phải còn một ô tên trống và ô đó nhập được').toBeGreaterThanOrEqual(0);
  const name = `[E2E] Nhập tên trước ${run}`;
  await cells.nth(index).fill(name);
  // Tuần vừa đặt tên tự có ngày Thứ Hai–Thứ Sáu của chính tuần đó
  await expect(cells.nth(index).locator('xpath=ancestor::tr')).toContainText(dmy(target));
  const saved = page.waitForResponse((r) => r.url().includes(`${DOCS}/branch/`) && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu', exact: true }).click();
  const res = await saved;
  expect(res.status(), await res.text()).toBe(200);
  const doc = await branchOf(U.tl);
  expect(doc.branches.find((b) => b.name === name)).toMatchObject({ startDate: target, endDate: addDays(target, 4) });
});

test('ST-004-01 trang Dự kiến chủ đề - chủ đề nhánh: không nút gửi duyệt, không trạng thái học kỳ, không liên kết sang trang khác', async ({
  page,
}) => {
  await login(page, U.tl);
  await spaGo(page, `/education/branches/${cls.id}`);
  await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('button', { name: /Gửi duyệt/ })).toHaveCount(0);
  // Ô lọc Học kỳ có mục "Học kỳ n" (13/11/2026); trang không có trạng thái / chữ kế hoạch giáo dục chủ đề
  // Chỉ xét vùng nội dung trang; sidebar có mục menu cùng tên, breadcrumb không tính (Tiền 24/11/2026)
  await expect(
    page
      .locator('.ga-page')
      .getByText(/Kế hoạch giáo dục chủ đề/)
      .and(page.locator(':not(nav[aria-label="Breadcrumb"] *)')),
  ).toHaveCount(0);
  await expect(page.locator('.ga-year-toolbar').getByText(/Học kỳ \d/)).toHaveCount(0);
  // Điều hướng chỉ bằng sidebar (Tiền 11/11)
  await expect(page.locator('.ga-page a[href^="/education/"]:not(nav[aria-label="Breadcrumb"] a)')).toHaveCount(0);
});

test('ST-004-02 gói thiếu phần thì chưa gửi được và liệt kê mục thiếu; soạn đủ rồi gửi duyệt học kỳ 2', async ({ page }) => {
  await login(page, U.tl);
  const before = await packageOf(U.tl, 2);
  if ((before.missing || []).some((m) => m.kind !== 'branch')) {
    await spaGo(page, `/education/theme-plans/${cls.id}?hk=2`);
    // EDU-112 (Tiền 29/11/2026): ?hk=2 mở thẳng chủ đề đầu của học kỳ 2, không còn ô chọn Học kỳ
    // Tiền 11/11/2026: điều kiện còn thiếu chỉ hiện (chữ đỏ) sau khi bấm Gửi duyệt, không mở hộp gửi
    await expect(page.getByText(/còn thiếu \d+ mục/i)).toHaveCount(0);
    await clickAction(page, 'Gửi duyệt học kỳ 2');
    // EDU-112 (Tiền 29/11/2026): bảng Tiến độ học kỳ chỉ hiện sau khi gửi mà thiếu nội dung
    await expect(page.getByText(/Chưa gửi duyệt được: còn thiếu \d+ mục/)).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await fillPackage(2);
  expect((await packageOf(U.tl, 2)).missing || []).toEqual([]);
  // Phần thiếu soạn qua API ⇒ tải lại trang để nạp dữ liệu mới
  await page.goto(`/education/theme-plans/${cls.id}?hk=2`);
  await expect(page.getByText(/còn thiếu \d+ mục/i)).toHaveCount(0, { timeout: 30_000 });
  const send = async () => {
    await clickAction(page, 'Gửi duyệt học kỳ 2');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const sent = page.waitForResponse((r) => r.url().includes(`${DOCS}/semester/`) && r.url().endsWith('/actions'));
    await dialog.getByRole('button', { name: 'Gửi duyệt' }).click();
    return sent;
  };
  let res = await send();
  // EDU-80 (spec 006): học kỳ cuối còn MT của năm chưa dạy ngày nào ⇒ chặn 7397, liệt kê MT; xếp thẻ phủ MT rồi gửi lại
  if (res.status() === 400) {
    const body = await res.json();
    expect(body.errorCode, JSON.stringify(body)).toBe(7397);
    const goalIds = body.data.details.map((d) => String(d.goalId));
    expect(goalIds.length).toBeGreaterThan(0);
    const pkg = await packageOf(U.tl, 2);
    const week = (await classDocsOf(U.tl, DOCS)).data.weekPlans
      .filter((w) => String(w.classId) === String(cls.id) && (pkg.themeIds || []).map(String).includes(String(w.themeId)))
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart))[0];
    // Chỉ gửi phần nội dung của kế hoạch tuần (không gửi lại trường hệ thống)
    const content = Object.fromEntries(
      ['classId', 'yearPlanId', 'themeId', 'weekStart', 'aims', 'prep', 'grid', 'corners', 'unlinked']
        .filter((k) => week[k] !== undefined)
        .map((k) => [k, week[k]]),
    );
    const pick = { cardId: '[E2E] phủ MT năm', goalIds, text: '[E2E] Hoạt động phủ MT' };
    const put = await api(U.tl, 'PUT', `${DOCS}/week/${week.id}`, {
      // Thêm thẻ phủ MT vào các thẻ sẵn có của tuần (ghi đè sẽ làm mất MT tuần đó đang dạy)
      body: {
        ...content,
        picks: {
          ...(week.picks || {}),
          ...Object.fromEntries([0, 1, 2, 3, 4].map((i) => [`hoc.${i}`, [...(week.picks?.[`hoc.${i}`] || []), pick]])),
        },
      },
      headers: { 'X-Class-Doc-Version': String(week.version), 'X-Dossier-Version': String(pkg.version) },
    });
    expect(put.status, put.desc).toBe(200);
    await page.goto(`/education/theme-plans/${cls.id}?hk=2`);
    res = await send();
  }
  expect(res.status(), await res.text()).toBe(200);
  expect((await packageOf(U.tl, 2)).status).toBe('REVIEW');
  expect(await actionCount(page, 'Gửi duyệt học kỳ 2')).toBe(0);
});

test('ST-004-03 PHT mở gói từ hàng chờ duyệt, duyệt trên trang Kế hoạch giáo dục chủ đề ⇒ Đã ban hành', async ({ page }) => {
  test.skip((await packageOf(U.vp, 2))?.status !== 'REVIEW', 'kế hoạch giáo dục chủ đề học kỳ 2 chưa ở Chờ duyệt');
  // EDU-54: chuỗi Tổ trưởng → PHT; nhóm tuổi còn Tổ trưởng khác người gửi thì bước Tổ trưởng duyệt trước
  const pending = await packageOf(U.tl, 2);
  // Trạng thái chờ bước nào chỉ có ở danh sách của người duyệt; Tổ trưởng là người đang phân công của nhóm tuổi lớp
  if ((await packageOf(U.vp, 2)).review?.waitingRole === 'TEAM_LEADER') {
    const step = await api(teamLeaderOfClass(cls.id) || U.tl2, 'POST', `${DOCS}/semester/${pending.id}/actions`, {
      body: { action: 'approve', note: '' },
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Class-Doc-Version': String(pending.version) },
    });
    expect(step.status, step.desc).toBe(200);
  }
  await login(page, U.vp);
  // Đường dẫn như hàng chờ duyệt (PlanReviewQueuePage): có review=1 thì PHT thấy bản đang chờ duyệt
  await spaGo(page, `/education/theme-plans/${cls.id}?hk=2&plan=${encodeURIComponent(pending.yearPlanId)}&review=1`);
  await clickAction(page, 'Duyệt');
  const dialog = page.getByRole('dialog');
  const acted = page.waitForResponse((r) => r.url().includes(`${DOCS}/semester/`) && r.url().endsWith('/actions'));
  await dialog.getByRole('button', { name: 'Duyệt', exact: true }).click();
  const res = await acted;
  expect(res.status(), await res.text()).toBe(200);
  expect((await packageOf(U.vp, 2)).status).toBe('APPROVED');
});

test('ST-004-04 Kế hoạch giáo dục ngày: kế hoạch tuần đã duyệt là tab đầu; sửa được theo kế hoạch giáo dục ngày trước ngày bắt đầu chủ đề (EDU-79)', async ({
  page,
}) => {
  const pkg = await packageOf(U.tl, 2);
  test.skip(pkg?.status !== 'APPROVED', 'kế hoạch giáo dục chủ đề học kỳ 2 chưa ban hành');
  const docs = (await classDocsOf(U.tl, DOCS)).data;
  const week = docs.weekPlans.find(
    (w) => String(w.classId) === String(cls.id) && (pkg.themeIds || []).map(String).includes(String(w.themeId)),
  );
  // EDU-79 (spec 006, thay "tab Kế hoạch tuần chỉ xem" 12/11): kế hoạch giáo dục chủ đề đã ban hành, kế hoạch giáo dục ngày còn Nháp và chưa tới ngày
  // bắt đầu chủ đề ⇒ tab tuần sửa được; ngoài khoảng đó chỉ xem
  const dossier = docs.themeDossiers.find((d) => d.id === `ds_${cls.id}_${week.themeId}`);
  const themeStart = docs.weekPlans
    .filter((w) => String(w.classId) === String(cls.id) && String(w.themeId) === String(week.themeId))
    .map((w) => w.weekStart)
    .sort()[0];
  const editable = dossier?.status === 'DRAFT' && !!dossier?.permissions?.canSubmit && isoPlus(0) < themeStart;
  await login(page, U.tl);
  await spaGo(page, `/education/day-plans/${cls.id}?week=${week.weekStart}`);
  await expect(page.getByRole('heading', { level: 1, name: /Kế hoạch giáo dục ngày/ })).toBeVisible();
  // Kế hoạch tuần là tab đầu (cùng cấp Thứ 2–6), chỉ xem (Tiền 12/11/2026)
  await page.getByRole('tab', { name: 'Kế hoạch tuần', exact: true }).click();
  const weekCard = page.getByRole('tabpanel');
  await expect(weekCard.getByText('Kế hoạch tuần chưa được duyệt')).toHaveCount(0);
  if (editable) {
    // Trang mở ở chế độ xem; gói học kỳ đã ban hành nên mở Soạn hoặc Chỉnh sửa tùy dữ liệu đã lưu (EDU-118)
    await clickAction(page, /^(Soạn|Chỉnh sửa)$/);
    await expect(page.getByRole('tabpanel').locator('textarea:not([disabled])').first()).toBeVisible();
  } else await expect(weekCard.locator('textarea:not([disabled]), input:not([disabled])')).toHaveCount(0);
  // EDU-112 (Tiền 29/11/2026): ô chọn Tuần thay bằng hàng nút "Chuyển tuần"; tuần đang mở đánh dấu aria-current
  // Tiền 07/12/2026: nút tuần không ghi chữ trạng thái; tuần đang mở chỉ nêu trong aria-label
  await expect(page.getByRole('navigation', { name: 'Chuyển tuần' }).locator('[aria-current="true"]')).toHaveAttribute(
    'aria-label',
    /đang mở/,
  );
  await expect(page.getByText(dmy(week.weekStart)).first()).toBeVisible();
});

test('ST-004-05 menu tách Kế hoạch giáo dục chủ đề và Kế hoạch giáo dục ngày; đường dẫn cũ chuyển hướng', async ({ page }) => {
  await login(page, U.tl);
  await spaGo(page, '/');
  // Tên mục menu rút gọn (menuConfig: nhóm "Kế hoạch giáo dục" đứng trước trong breadcrumb)
  await expect(page.getByRole('link', { name: 'Kế hoạch chủ đề', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Kế hoạch ngày', exact: true }).first()).toBeVisible();
  await spaGo(page, `/education/class/${cls.id}/semesters/2`);
  await page.waitForURL((u) => u.pathname === `/education/theme-plans/${cls.id}` && u.search === '?hk=2');
});

test('ST-002-07 HT lọc nhóm tuổi rồi lớp; xem đủ lịch nhánh dự kiến, không có nút sửa', async ({ page }) => {
  await login(page, U.ht);
  await spaGo(page, '/education/branches');
  const age = page.getByRole('combobox', { name: 'Nhóm tuổi' });
  // HT tải dữ liệu mọi lớp toàn trường ⇒ chờ lâu hơn mặc định
  await expect(age).toBeVisible({ timeout: 30_000 });
  // Chọn đúng nhóm tuổi của lớp thử (nhãn nhóm tuổi tùy dữ liệu từng DB, giá trị là mã nhóm tuổi)
  const values = (await age.locator('option:not([disabled])').evaluateAll((list) => list.map((o) => o.value))).filter(Boolean);
  const valueOf = values.includes(String(cls.ageGroupId)) ? String(cls.ageGroupId) : null;
  // Ô lọc gộp nhóm cùng khoảng tuổi ⇒ mã có thể khác mã lớp; thử từng nhóm tới khi danh sách lớp có lớp thử
  for (const value of valueOf ? [valueOf] : values) {
    await age.selectOption(value);
    if (
      (
        await page
          .getByRole('combobox', { name: /^Lớp:?$/ })
          .locator('option')
          .allTextContents()
      ).includes(cls.name)
    )
      break;
  }
  const classSelect = page.getByRole('combobox', { name: /^Lớp:?$/ });
  // Danh sách lớp chỉ còn lớp của nhóm tuổi đã chọn
  // Đổi nhóm tuổi ⇒ trang chuyển sang lớp đầu của nhóm; chờ danh sách lớp cập nhật
  await expect.poll(async () => (await classSelect.locator('option').allTextContents()).includes(cls.name), { timeout: 30_000 }).toBe(true);
  await classSelect.selectOption(String(cls.id));
  await page.waitForURL((u) => u.pathname === `/education/branches/${cls.id}`);
  await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toHaveCount(0);
  // EDU-111 (5) (Tiền 25/11/2026, thay phần lịch nhánh của EDU-73): HT đọc lịch nhánh hiện tại ở mọi trạng thái, chỉ xem
  const branch = (await classDocsOf(U.ht, DOCS)).data.branchPlans.find((b) => String(b.classId) === String(cls.id));
  if (branch) {
    expect(branch.releasedView).toBe(true);
    expect(branch.permissions?.canEdit ?? false).toBe(false);
  }
  await expect(page.getByText('Chưa có lịch chủ đề nhánh đã ban hành')).toHaveCount(0);
});

test('ST-003-08 Hiệu trưởng mở hạn kế hoạch giáo dục chủ đề học kỳ 1 quá hạn ở màn Kế hoạch quá hạn; GV phụ trách chính gửi được; PHT trả lại phải ghi lý do', async ({
  page,
  browser,
}) => {
  const pkg = await packageOf(U.ht, 1);
  test.skip(!pkg?.canExtend, `kế hoạch giáo dục chủ đề học kỳ 1 không ở trạng thái quá hạn (${pkg?.deadlineState})`);
  // Spec 005 FR-021a: mở hạn ở màn riêng của Hiệu trưởng
  await login(page, U.ht);
  await spaGo(page, '/education/overdue');
  // Màn phân trang 5 dòng ⇒ lọc Nhóm tuổi → Lớp, Loại, Học kỳ rồi chọn đúng gói theo mã
  const age = page.getByRole('combobox', { name: 'Nhóm tuổi' });
  const klass = page.getByRole('combobox', { name: /^Lớp:?$/ });
  await expect(age).toBeVisible({ timeout: 30_000 });
  for (let i = 1; i < (await age.locator('option').count()); i++) {
    await age.selectOption({ index: i });
    if (await klass.locator('option', { hasText: cls.name }).count()) break;
  }
  await klass.selectOption({ label: cls.name });
  await page.locator('summary').filter({ hasText: 'Lọc thêm' }).click();
  await page.getByRole('combobox', { name: 'Loại hồ sơ' }).selectOption('semester');
  await page.getByRole('combobox', { name: 'Học kỳ' }).selectOption('1');
  // Bảng Lọc thêm mở đè lên dòng đầu ⇒ đóng trước khi bấm
  await page.locator('summary').filter({ hasText: 'Lọc thêm' }).click();
  const row = page.locator(`tbody tr[data-doc-key="${pkg.id}"]`);
  await row.getByRole('button', { name: /^Thao tác với / }).click({ timeout: 30_000 });
  await page.getByRole('menuitem', { name: 'Mở hạn', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Hạn mới').fill(typedDate(isoPlus(5)));
  await dialog.getByLabel('Lý do').fill(`[E2E] Mở hạn ${run}`);
  const extended = page.waitForResponse((r) => r.url().endsWith('/actions'));
  await dialog.getByRole('button', { name: 'Mở hạn' }).click();
  expect((await extended).status()).toBe(200);
  expect((await packageOf(U.ht, 1)).extendedTo).toBe(isoPlus(5));

  await nameWeeks((s) => s.startDate < SEMESTER2_START);
  await fillPackage(1);
  const tl = await (await browser.newContext()).newPage();
  await login(tl, U.tl);
  await spaGo(tl, `/education/theme-plans/${cls.id}?hk=1`);
  await clickAction(tl, 'Gửi duyệt học kỳ 1');
  const sent = tl.waitForResponse((r) => r.url().endsWith('/actions'));
  await tl.getByRole('dialog').getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  const res = await sent;
  expect(res.status(), await res.text()).toBe(200);

  const sent1 = await packageOf(U.vp, 1);
  expect(sent1.status).toBe('REVIEW');
  // EDU-54: bước Tổ trưởng (đang phân công, khác người gửi) duyệt trước ⇒ tới lượt PHT trả lại
  if (sent1.review?.waitingRole === 'TEAM_LEADER') {
    const step = await api(teamLeaderOfClass(cls.id) || U.tl2, 'POST', `${DOCS}/semester/${sent1.id}/actions`, {
      body: { action: 'approve', note: '' },
      headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Class-Doc-Version': String(sent1.version) },
    });
    expect(step.status, step.desc).toBe(200);
  }
  // Đóng các phiên trình duyệt trước: mỗi trang tải toàn bộ chi tiết kế hoạch năm/tổ, ba trang cùng lúc làm nghẽn kết nối
  await tl.context().close();
  await page.close();
  // PHT mở lại trang (dữ liệu trang cũ tải trước lúc GV phụ trách chính gửi)
  const vp = await (await browser.newContext()).newPage();
  await login(vp, U.vp);
  // Đường dẫn như hàng chờ duyệt: có plan + review=1 thì PHT thấy bản đang chờ duyệt
  await spaGo(vp, `/education/theme-plans/${cls.id}?hk=1&plan=${encodeURIComponent(sent1.yearPlanId)}&review=1`);
  await clickAction(vp, 'Trả lại');
  const back = vp.getByRole('dialog');
  await back.getByRole('button', { name: 'Trả lại' }).click();
  await expect(back).toBeVisible(); // thiếu lý do thì chưa trả lại
  await back.locator('textarea').fill(`[E2E] Thiếu ghi chú tuần ${run}`);
  const returned = vp.waitForResponse((r) => r.url().endsWith('/actions'));
  await back.getByRole('button', { name: 'Trả lại' }).click();
  expect((await returned).status()).toBe(200);
  expect((await packageOf(U.tl, 1)).status).toBe('DRAFT');
});
