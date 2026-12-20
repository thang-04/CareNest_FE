import { test, expect } from '@playwright/test';
import { api, beReachable, sql, classDocsOf } from '../support/realBe.mjs';
import { actionCount, clickAction, login, spaGo } from '../support/ui.mjs';

// System spec 005 (BE thật): giáo án ngày theo mẫu chung — 4 mục a/b/c, dòng gợi ý xóa được, không còn phần Đánh giá trẻ trên ngày (bỏ 25/11/2026),
// bỏ ô "Kế hoạch điều chỉnh và bổ sung", gửi kế hoạch giáo dục ngày thiếu mục ⇒ chữ đỏ, xuất file cả tuần.
// teamlead34 = GV phụ trách chính lớp 3–4 tuổi; chạy sau edu-semester-flow-ui (kế hoạch giáo dục chủ đề học kỳ 2 đã ban hành).
test.describe.configure({ mode: 'serial' });

const U = { tl: 'teacher1' };
const DOCS = '/education-plans/class-docs';
const SECTIONS = ['1. Hoạt động học', '2. Hoạt động ngoài trời', '3. Hoạt động góc', '4. Hoạt động chiều'];
const SUGGESTED = ['Ổn định tổ chức, gây hứng thú', 'Nội dung trọng tâm', 'Kết thúc'];
const today = new Date().toISOString().slice(0, 10);
let cls;
let week; // tuần của chủ đề HK2 chưa tới ngày dạy, kế hoạch giáo dục ngày còn Nháp

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy');
  const me = await api(U.tl, 'GET', '/accounts/me');
  const docs = (await classDocsOf(U.tl, DOCS)).data;
  cls = docs.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId));
  test.skip(!cls, 'teamlead34 không có lớp phụ trách chính');
  const pkg = docs.semesterPackages.find((p) => String(p.classId) === String(cls.id) && p.semesterNo === 2);
  const themes = (pkg?.themeIds || []).map(String);
  const dossierOk = (themeId) => {
    const d = docs.themeDossiers.find((x) => String(x.classId) === String(cls.id) && String(x.themeId) === String(themeId));
    // EDU-118: chỉ soạn giáo án ngày khi kế hoạch giáo dục chủ đề của học kỳ đã ban hành (edu-semester-flow-ui duyệt HK2)
    return (!d || d.status === 'DRAFT' || d.status === 'REJECTED') && !d?.dayComposeBlocked;
  };
  week = docs.weekPlans
    .filter(
      (w) => String(w.classId) === String(cls.id) && themes.includes(String(w.themeId)) && w.weekStart > today && dossierOk(w.themeId),
    )
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))[0];
  // Chạy lại được: bỏ giáo án ngày do lần chạy trước tạo cho các tuần của chủ đề này (dữ liệu dev của bộ test)
  if (week) {
    const starts = docs.weekPlans
      .filter((w) => String(w.classId) === String(cls.id) && String(w.themeId) === String(week.themeId))
      .map((w) => `'${w.weekStart}'`);
    // Giáo án tuần = các dòng ngày + dòng tuần của hồ sơ ngày (D13)
    sql(
      `delete from edu_plan_documents where classroom_id=${cls.id} and id in (` +
        `select id from edu_day_plans where week_start in (${starts.join(',')}) union ` +
        `select id from edu_week_plans where day_dossier_id is not null and week_start in (${starts.join(',')}))`,
    );
  }
});

const openDay = async (page, { edit = false } = {}) => {
  await login(page, U.tl);
  await spaGo(page, `/education/day-plans/${cls.id}?week=${week.weekStart}`);
  await expect(page.getByRole('tab', { name: /Thứ 2/ })).toBeVisible({ timeout: 30_000 });
  // Trang mở ở chế độ xem; sửa thì bấm Soạn / Chỉnh sửa trên thanh thao tác (gói học kỳ đã ban hành ⇒ EDU-118 cho soạn)
  if (edit) await clickAction(page, /^(Soạn|Chỉnh sửa)$/);
};

test('ST-005-01 giáo án ngày có 4 mục a/b/c, mục học 3 dòng gợi ý; không còn phần đánh giá trẻ và ô điều chỉnh', async ({ page }) => {
  test.skip(!week, 'Không có tuần HK2 chưa dạy');
  await openDay(page);
  // Phần I là một bảng: mỗi mục một dòng tiêu đề
  await expect(page.getByRole('button', { name: 'Kế hoạch giáo dục ngày', exact: true })).toBeVisible();
  for (const s of SECTIONS) await expect(page.getByRole('columnheader', { name: new RegExp(`^${s}`) })).toBeVisible();
  await expect(page.getByText('a) Mục đích, yêu cầu').first()).toBeVisible();
  await expect(page.getByText('b) Chuẩn bị').first()).toBeVisible();
  await expect(page.getByText('c) Tiến hành').first()).toBeVisible();
  // Tiền 25/11/2026: bỏ phần "Đánh giá trẻ trên ngày" khỏi giáo án ngày
  await expect(page.getByText(/Đánh giá trẻ trên ngày/)).toHaveCount(0);
  await expect(page.getByText(/Kế hoạch điều chỉnh/)).toHaveCount(0);
  for (const [i, t] of SUGGESTED.entries()) {
    const cell = page.getByLabel(`1. Hoạt động học – tên bước ${i + 1}`);
    if (await cell.count()) expect(['', t]).toContain(await cell.inputValue());
  }
});

test('ST-005-02 xóa hết dòng gợi ý, thêm "Hoạt động 1", lưu, tải lại: không tạo lại dòng gợi ý', async ({ page }) => {
  test.skip(!week, 'Không có tuần HK2 chưa dạy');
  await openDay(page, { edit: true });
  // Chỉ xóa dòng của mục học: các nút xóa của mục học có nhãn ô tên bước "1. Hoạt động học"
  // Dòng trống cuối ("tên bước mới") luôn có để gõ thêm dòng, không tính là dòng thật (Tiền 11/11/2026)
  const realRows = 'textarea[aria-label^="1. Hoạt động học – tên bước "]:not([aria-label$="mới"])';
  for (let n = await page.locator(realRows).count(); n > 0; n--) {
    await page
      .locator('textarea[aria-label="1. Hoạt động học – tên bước 1"]')
      .locator('xpath=ancestor::tr')
      .getByRole('button', { name: 'Xóa dòng 1' })
      .click();
    const confirm = page.getByRole('dialog');
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: 'Xóa' }).click();
  }
  await expect(page.locator(realRows)).toHaveCount(0);
  // Không còn nút Thêm dòng: gõ vào dòng trống cuối bảng thì thành dòng mới
  await expect(page.getByRole('button', { name: /^Thêm dòng/ })).toHaveCount(0);
  await page.getByLabel('1. Hoạt động học – tên bước mới').fill('Hoạt động 1');
  await expect(page.getByLabel('1. Hoạt động học – tên bước 1')).toHaveValue('Hoạt động 1');
  await page.getByLabel('1. Hoạt động học – hoạt động của cô dòng 1').fill('[E2E] Cô giới thiệu bài');
  const saved = page.waitForResponse((r) => r.url().includes(`${DOCS}/day/`) && r.request().method() === 'PUT');
  // Có thay đổi thì thanh thao tác gom nút Lưu vào menu; Ctrl+S lưu như nút Lưu (EDU-22)
  await page.keyboard.press('Control+s');
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('tab', { name: /Thứ 2/ })).toBeVisible({ timeout: 30_000 });
  // Tải lại thì trang về chế độ xem; bản đã lưu mở sửa bằng Chỉnh sửa
  await clickAction(page, 'Chỉnh sửa');
  await expect(page.locator(realRows)).toHaveCount(1);
  await expect(page.getByLabel('1. Hoạt động học – tên bước 1')).toHaveValue('Hoạt động 1');
  const day = (await classDocsOf(U.tl, DOCS)).data.dayPlans.find(
    (d) => String(d.classId) === String(cls.id) && d.weekStart === week.weekStart,
  );
  expect(day.days[0].sections.hoc.rows.map((r) => r.title)).toEqual(['Hoạt động 1']);
  expect(day.days[0].review).toBeUndefined();
});

// Tiền 11/11/2026: phần a/b/c của một mục không cố định — cô tự xóa được và thêm lại được; BE lưu phần đã xóa
test('ST-005-18 xóa tay phần a) và c) của mục Hoạt động chiều, lưu, tải lại vẫn mất; thêm lại được', async ({ page }) => {
  test.skip(!week, 'Không có tuần HK2 chưa dạy');
  await openDay(page, { edit: true });
  const sec = '4. Hoạt động chiều';
  const confirmIfAsked = async () => {
    const confirm = page.getByRole('dialog');
    if (await confirm.isVisible().catch(() => false)) await confirm.getByRole('button', { name: 'Xóa' }).click();
  };
  await page.getByRole('button', { name: `Xóa phần a) Mục đích, yêu cầu – ${sec}` }).click();
  await confirmIfAsked();
  await page.getByRole('button', { name: `Xóa phần Tiến hành – ${sec}` }).click();
  await confirmIfAsked();
  await expect(page.getByLabel(`${sec} – mục đích, yêu cầu`)).toHaveCount(0);
  await expect(page.getByLabel(`${sec} – tên bước mới`)).toHaveCount(0);
  await expect(page.getByLabel(`${sec} – chuẩn bị`)).toBeVisible();
  let saved = page.waitForResponse((r) => r.url().includes(`${DOCS}/day/`) && r.request().method() === 'PUT');
  // Có thay đổi thì thanh thao tác gom nút Lưu vào menu; Ctrl+S lưu như nút Lưu (EDU-22)
  await page.keyboard.press('Control+s');
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('tab', { name: /Thứ 2/ })).toBeVisible({ timeout: 30_000 });
  // Tải lại thì trang về chế độ xem; bản đã lưu mở sửa bằng Chỉnh sửa
  await clickAction(page, 'Chỉnh sửa');
  await expect(page.getByLabel(`${sec} – mục đích, yêu cầu`)).toHaveCount(0);
  const day = (await classDocsOf(U.tl, DOCS)).data.dayPlans.find(
    (d) => String(d.classId) === String(cls.id) && d.weekStart === week.weekStart,
  );
  expect(day.days[0].sections.chieu.off).toEqual(['aims', 'rows']);
  // Thêm lại để các bước sau của chuỗi dùng đủ khung
  await page.getByRole('button', { name: `Thêm lại a) Mục đích, yêu cầu – ${sec}` }).click();
  await page.getByRole('button', { name: `Thêm lại c) Tiến hành – ${sec}` }).click();
  await expect(page.getByLabel(`${sec} – mục đích, yêu cầu`)).toBeVisible();
  saved = page.waitForResponse((r) => r.url().includes(`${DOCS}/day/`) && r.request().method() === 'PUT');
  // Có thay đổi thì thanh thao tác gom nút Lưu vào menu; Ctrl+S lưu như nút Lưu (EDU-22)
  await page.keyboard.press('Control+s');
  expect((await saved).status()).toBe(200);
});

test('ST-005-03 gửi thiếu hoạt động ⇒ tập trung vào thông báo, bấm liên kết mới mở mục thiếu', async ({ page }) => {
  test.skip(!week, 'Không có tuần HK2 chưa dạy');
  const docs = (await classDocsOf(U.tl, DOCS)).data;
  const dossier = docs.themeDossiers.find((d) => String(d.classId) === String(cls.id) && String(d.themeId) === String(week.themeId));
  test.skip(!dossier || dossier.blockedReason, `Kế hoạch giáo dục ngày chưa gửi được (${dossier?.blockedReason})`);
  // Các tuần khác của chủ đề cần có giáo án ngày (BE chặn 7113 trước); soạn qua API, chừa trống mục Góc để BE trả 7390
  let version = dossier.version;
  for (const w of docs.weekPlans.filter((x) => String(x.classId) === String(cls.id) && String(x.themeId) === String(week.themeId))) {
    if (docs.dayPlans.some((d) => d.weekStart === w.weekStart && String(d.classId) === String(cls.id))) continue;
    const row = (title) => ({ id: crypto.randomUUID(), title, teacher: '', child: '', note: '' });
    const sec = (aims) => ({ aims, prep: '', rows: [row('')] });
    const days = [0, 1, 2, 3, 4].map((i) => {
      const d = new Date(`${w.weekStart}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + i);
      return {
        date: d.toISOString().slice(0, 10),
        sections: { hoc: sec('[E2E] MĐ'), ngoai_troi: sec('[E2E] MĐ'), goc: sec(''), chieu: sec('[E2E] MĐ') },
      };
    });
    const res = await api(U.tl, 'PUT', `${DOCS}/day/dd_${w.id.slice(3)}`, {
      body: {
        id: `dd_${w.id.slice(3)}`,
        classId: String(cls.id),
        yearPlanId: String(w.yearPlanId),
        themeId: String(w.themeId),
        weekStart: w.weekStart,
        days,
        dayGoals: [[], [], [], [], []],
      },
      headers: { 'X-Class-Doc-Version': '-1', 'X-Dossier-Version': String(version) },
    });
    expect(res.status, res.desc).toBe(200);
    version = (await classDocsOf(U.tl, DOCS)).data.themeDossiers.find((d) => d.id === dossier.id).version;
  }
  // Kiểm tra lối gửi duyệt từ thẻ chủ đề ở danh sách.
  await login(page, U.tl);
  await spaGo(page, `/education/day-plans/${cls.id}?hk=2`);
  const card = page
    .locator('.card')
    .filter({ has: page.locator(`a[href*="week=${week.weekStart}"]`) })
    .first();
  await clickAction(page, 'Gửi duyệt', card);
  const sent = page.waitForResponse((r) => r.url().includes(`${DOCS}/dossier/`) && r.url().endsWith('/actions'));
  await page.getByRole('dialog').getByRole('button', { name: 'Gửi duyệt', exact: true }).click();
  const res = await sent;
  expect(res.status()).toBe(400);
  const body = await res.json();
  expect(body.errorCode).toBe(7390);
  expect(body.data.details[0]).toMatchObject({ date: expect.any(String), section: expect.any(String) });
  const first = body.data.details[0];
  const sectionIndex = ['hoc', 'ngoai_troi', 'goc', 'chieu'].indexOf(first.section);
  expect(sectionIndex).toBeGreaterThanOrEqual(0);
  const [, month, day] = first.date.split('-');
  await expect(page.getByRole('tab', { selected: true })).toContainText(`${day}/${month}`);
  const issue = page.getByRole('alert').filter({ hasText: 'Chưa gửi duyệt được' });
  await expect(issue).toContainText(`${day}/${month}`);
  await expect(page.getByText(/Tiến độ chủ đề:|Bấm vào từng mục để mở đúng tuần/)).toHaveCount(0);
  const section = page.locator('.ga-day-activity-tables table').nth(sectionIndex);
  await expect(section).toContainText('Chưa có nội dung');
  await expect(section.locator('th[scope=colgroup]')).toBeInViewport();
  await expect(section.locator('th[scope=colgroup]')).toBeFocused();
  await expect(page.locator('.ga-missing-count, .ga-day-section--empty')).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('tab', { name: /Thứ 2/ })).toBeVisible();
  const weekTab = page.getByRole('tab', { name: 'Kế hoạch tuần' });
  await weekTab.click();
  const submits = [];
  page.on('request', (r) => {
    if (r.url().includes(DOCS + '/dossier/') && r.url().endsWith('/actions')) submits.push(r.url());
  });
  await clickAction(page, 'Gửi duyệt');
  await expect(issue).toContainText(day + '/' + month);
  await expect(issue).toBeFocused();
  await expect(issue).toBeInViewport();
  await expect(weekTab).toHaveAttribute('aria-selected', 'true');
  await issue.getByRole('button').click();
  await expect(page.getByRole('tab', { selected: true })).toContainText(day + '/' + month);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(section.locator('th[scope=colgroup]')).toBeFocused();
  expect(submits).toEqual([]);
});

test('ST-005-04 xuất file ở trang Giáo án ngày: một file cả tuần theo mẫu, không còn ô điều chỉnh', async ({ page }) => {
  test.skip(!week, 'Không có tuần HK2 chưa dạy');
  await openDay(page);
  await clickAction(page, 'Xuất file');
  const preview = page.getByRole('dialog');
  await expect(preview).toBeVisible();
  const frame = preview.frameLocator('iframe').first();
  const root = (await preview.locator('iframe').count()) ? frame.locator('body') : preview;
  // Mẫu "Chủ đề gia đình ký số" (EDU-21, Tiền 13/11/2026): I. Chuẩn bị, II. Tiến hành; bỏ Đánh giá trẻ trên ngày (25/11/2026)
  await expect(root.getByText(/I\. Chuẩn bị/).first()).toBeVisible();
  await expect(root.getByText(/II\. Tiến hành/).first()).toBeVisible();
  await expect(root.getByText(/Đánh giá trẻ trên ngày/)).toHaveCount(0);
  await expect(root.getByText(/Kế hoạch điều chỉnh/)).toHaveCount(0);
});

test('ST-005-05 kế hoạch tuần (chỉ xem trên trang ngày): Chuẩn bị 3 đối tượng, không còn bảng Hoạt động góc riêng', async ({ page }) => {
  test.skip(!week, 'Không có tuần HK2 chưa dạy');
  await openDay(page);
  // Kế hoạch tuần là tab đầu cùng cấp với Thứ 2–6, không còn thẻ riêng phía trên (Tiền 12/11/2026)
  const tabs = page.getByRole('tab');
  await expect(tabs.first()).toHaveText('Kế hoạch tuần');
  await expect(tabs.nth(1)).toContainText('Thứ 2');
  await tabs.first().click();
  for (const t of ['1. Đối với cô', '2. Đối với trẻ', '3. Đối với phụ huynh']) await expect(page.getByText(t).first()).toBeVisible();
  // BE:EDU-119 (Tiền 30/11/2026): Hoạt động góc soạn ở dòng Góc của bảng Thứ 2–6, không còn mục IV riêng
  await expect(page.getByRole('button', { name: 'IV. Hoạt động góc' })).toHaveCount(0);
});

// Tiền 12/11/2026: trang ngoài Kế hoạch giáo dục ngày như trang chủ đề nhưng chỉ có giáo án ngày
test('ST-005-21 trang ngoài Kế hoạch giáo dục ngày: ô chọn học kỳ, mỗi chủ đề có trạng thái + Gửi duyệt riêng, dòng "Nhánh n: …"', async ({
  page,
}) => {
  await login(page, U.tl);
  await spaGo(page, `/education/day-plans/${cls.id}`);
  // Trang ngoài không còn hàng lọc (Tiền 26/11/2026): lọc chỉ ở trang danh sách
  await expect(page.locator('.ga-class-plan-table').first()).toBeVisible({ timeout: 30_000 });
  const firstCard = page
    .locator('section.card')
    .filter({ has: page.locator('.ga-class-plan-table') })
    .first();
  await expect(firstCard.locator('.card__title')).toContainText(/^Chủ đề \d+: /);
  await expect(firstCard.locator('tbody tr').first()).toContainText(/^Nhánh /);
  await expect(page.locator('.ga-class-plan-table').getByText('Kế hoạch giáo dục chủ đề', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Kế hoạch tuần · nhánh/)).toHaveCount(0);
  expect(await actionCount(page, /Gửi duyệt học kỳ/)).toBe(0);
});
