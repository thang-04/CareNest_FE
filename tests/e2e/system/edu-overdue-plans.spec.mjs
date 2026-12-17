import { test, expect } from '@playwright/test';
import { api, beReachable, sql, classDocsOf } from '../support/realBe.mjs';
import { login, spaGo, typedDate } from '../support/ui.mjs';

// System spec 005 (BE thật): trạng thái duyệt và trạng thái hạn tách rõ; mở hạn chỉ Hiệu trưởng, ở màn riêng "Kế hoạch quá hạn"
// (chọn nhiều dòng, một lý do + hạn mới); bản đã ban hành không mở lại; lọc Nhóm tuổi → Lớp; hàng chờ duyệt có cột Hạn.
test.describe.configure({ mode: 'serial' });

const U = { ht: 'principal', vp: 'viceprincipal', tl: 'teacher1' };
const DOCS = '/education-plans/class-docs';
const run = Date.now() % 100000;
const isoPlus = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
let docs;
let overdue;

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy');
  // Chạy lại được: bỏ các lần mở hạn của bộ test (lý do bắt đầu "[E2E]") để tài liệu quay lại quá hạn
  sql(
    `delete from edu_plan_events where action = 'EXTEND' and note like '[E2E]%' and document_id in ` +
      `(select id from edu_plan_documents where doc_type in ('SEMESTER', 'DOSSIER'))`,
  );
  docs = (await classDocsOf(U.ht, DOCS)).data;
  // EDU-73: bản Nháp quá hạn chỉ ở màn Kế hoạch quá hạn của HT, không ở danh sách chính
  const year = sql(`select id from school_years where status = 'ACTIVE' order by id limit 1`);
  overdue = (await classDocsOf(U.ht, `${DOCS}/overdue?schoolYearId=${year}`)).data;
});

test('ST-005-10 HT: màn Kế hoạch quá hạn có ô chọn trạng thái, lọc Nhóm tuổi → Lớp', async ({ page }) => {
  await login(page, U.ht);
  await spaGo(page, '/education/overdue');
  const status = page.getByRole('combobox', { name: 'Trạng thái hạn' });
  await expect(status).toHaveValue('overdue', { timeout: 30_000 });
  await expect(status.locator('option[value="extended"]')).toHaveText(/Đã mở hạn/);
  const age = page.getByRole('combobox', { name: 'Nhóm tuổi' });
  const cls = page.getByRole('combobox', { name: /^Lớp:?$/ });
  await expect(cls).toBeDisabled();
  const groups = await age.locator('option').allInnerTexts();
  if (groups.length > 1) {
    await age.selectOption({ index: 1 });
    await expect(cls).toBeEnabled();
  }
  // Ô chọn của hàng lọc đủ rộng, không cắt tên (Tiền 12/11/2026, thay "cùng cỡ" của FR-022a): tối thiểu 5 lần chiều cao ô
  const widths = await page.locator('.filter-bar .select:visible').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  expect(Math.min(...widths)).toBeGreaterThanOrEqual(180);
  await page.locator('summary').filter({ hasText: 'Lọc thêm' }).click();
  await expect(page.getByRole('combobox', { name: 'Loại hồ sơ' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Học kỳ' })).toBeVisible();
});

test('ST-005-11 PHT không vào được màn quá hạn và API mở hạn bị từ chối; menu chỉ HT có mục', async ({ page }) => {
  const row = overdue.semesterPackages.find((p) => p.canExtend) || overdue.themeDossiers.find((d) => d.canExtend);
  await login(page, U.vp);
  await spaGo(page, '/education/overdue');
  await expect(page.getByRole('combobox', { name: 'Trạng thái hạn' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Kế hoạch quá hạn' })).toHaveCount(0);
  test.skip(!row, 'Không có tài liệu quá hạn để thử API');
  const kind = row.semesterNo ? 'semester' : 'dossier';
  const res = await api(U.vp, 'POST', `${DOCS}/${kind}/${row.id}/actions`, {
    body: { action: 'extend', note: '[E2E] PHT thử', deadline: isoPlus(3) },
    headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Class-Doc-Version': String(row.version) },
  });
  expect(res.status, res.desc).toBe(403);
});

test('ST-005-12 bản đã ban hành bị khóa từ ngày bắt đầu: HT gọi mở hạn bị từ chối', async () => {
  // HT đọc bản đã ban hành (G94-442): không có timeLocked/canExtend ⇒ chọn gói đã ban hành đã tới ngày bắt đầu học kỳ
  const today = new Date().toISOString().slice(0, 10);
  const locked = docs.semesterPackages.find((p) => p.status === 'APPROVED' && p.deadline && p.deadline <= today);
  test.skip(!locked, 'Không có kế hoạch giáo dục chủ đề đã ban hành bị khóa');
  expect(locked.canExtend).toBeFalsy();
  const res = await api(U.ht, 'POST', `${DOCS}/semester/${locked.id}/actions`, {
    body: { action: 'extend', note: '[E2E] mở bản đã ban hành', deadline: isoPlus(3) },
    headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Class-Doc-Version': String(locked.version) },
  });
  expect(res.status, res.desc).toBe(400);
});

test('ST-005-13 HT tích 2 dòng, Mở hạn một lần (lý do + hạn mới) ⇒ hai dòng sang Đã mở hạn', async ({ page }) => {
  const rows = [...overdue.semesterPackages.filter((p) => p.canExtend), ...overdue.themeDossiers.filter((d) => d.canExtend)];
  test.skip(rows.length < 2, 'Cần ít nhất 2 tài liệu quá hạn');
  await login(page, U.ht);
  await spaGo(page, '/education/overdue');
  const boxes = page.locator('tbody input[type="checkbox"]');
  await expect(boxes.first()).toBeVisible({ timeout: 30_000 });
  // Bảng phân trang 5 dòng (Tiền 25/11/2026) ⇒ đếm theo số trên ô Trạng thái hạn, không đếm ô chọn của trang
  const overdueOption = page.getByRole('combobox', { name: 'Trạng thái hạn' }).locator('option[value="overdue"]');
  const overdueCount = async () => Number((await overdueOption.innerText()).match(/\((\d+)\)/)[1]);
  const before = await overdueCount();
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await page.getByRole('button', { name: 'Mở hạn (2)' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Mở hạn' }).click();
  await expect(dialog.getByText('Vui lòng ghi lý do')).toBeVisible();
  await dialog.getByLabel('Hạn mới').fill(typedDate(isoPlus(7)));
  await dialog.getByLabel('Lý do').fill(`[E2E] Mở hạn hàng loạt ${run}`);
  const calls = [];
  // EDU-109 (9): một thao tác Mở hạn (actions extend / unlock) cho cả quá hạn gửi và duyệt
  page.on('response', (r) => /\/(actions|unlock)$/.test(r.url()) && calls.push(r.status()));
  await dialog.getByRole('button', { name: 'Mở hạn' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 30_000 });
  expect(calls).toEqual([200, 200]);
  await expect.poll(overdueCount, { timeout: 30_000 }).toBe(before - 2);
  await page.getByRole('combobox', { name: 'Trạng thái hạn' }).selectOption('extended');
  await expect(page.getByText(`[E2E] Mở hạn hàng loạt ${run}`).first()).toBeVisible();
});

test('ST-005-14 trang chi tiết không có nút mở hạn; nhãn hạn ("Hạn: …") tách khỏi nhãn trạng thái duyệt', async ({
  page: htPage,
  browser,
}) => {
  const me = await api(U.tl, 'GET', '/accounts/me');
  const cls = docs.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId)) || docs.classes[0];
  await login(htPage, U.ht);
  await spaGo(htPage, `/education/theme-plans/${cls.id}?hk=1`);
  await expect(htPage.locator('.ga-page').first()).toBeVisible({ timeout: 30_000 });
  await expect(htPage.getByRole('button', { name: /Mở hạn|Mở khóa/ })).toHaveCount(0);
  // HT chỉ thấy trạng thái/hạn của gói chưa ban hành khi gói quá hạn hoặc đã mở hạn (BE overdueRootNode, phụ thuộc dữ liệu);
  // nhãn hạn kiểm bằng người soạn (luôn thấy)
  const page = await (await browser.newContext()).newPage();
  await login(page, U.tl);
  await spaGo(page, `/education/theme-plans/${cls.id}?hk=1`);
  const deadline = page.getByText(/^Hạn: /).first();
  await expect(deadline).toBeVisible();
  // Thẻ tiến độ học kỳ (26/11/2026) để nhãn hạn cạnh nhãn trạng thái ở đầu thẻ: không còn kiểm vị trí
});

test('ST-005-15 hàng chờ duyệt: lọc Nhóm tuổi → Lớp và cột Hạn riêng', async ({ page }) => {
  await login(page, U.vp);
  await spaGo(page, '/education/plan-reviews');
  await expect(page.getByRole('heading', { name: 'Duyệt kế hoạch giáo dục' })).toBeVisible({ timeout: 30_000 });
  const hasItems = await page.locator('tbody tr').count();
  test.skip(!hasItems, 'Không có tài liệu chờ duyệt');
  await expect(page.getByRole('combobox', { name: 'Nhóm tuổi' })).toBeVisible();
  // Phó hiệu trưởng lọc thêm theo lớp của năm học đang chọn (Tiền 12/11/2026) ⇒ ô Lớp chọn được ngay
  await expect(page.getByRole('combobox', { name: /^Lớp:?$/ })).toBeEnabled();
  await expect(page.getByRole('columnheader', { name: 'Hạn' })).toBeVisible();
});

// Tiền 11/11/2026: lớp không có thì giữ khung trang, báo trống ở phần nội dung, không thay bằng trang lỗi.
// Trang chủ đề / chủ đề nhánh giữ ô chọn Nhóm tuổi → Lớp để chọn lại lớp; trang ngoài Kế hoạch giáo dục ngày chỉ báo trống.
test('ST-005-16 lớp không có trong phạm vi: trang vẫn mở và báo trống ở phần nội dung', async ({ page }) => {
  await login(page, U.ht);
  await spaGo(page, '/education/day-plans/999999');
  await expect(page.getByText('Không tìm thấy lớp')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('heading', { level: 1, name: /Kế hoạch giáo dục ngày/ })).toBeVisible();
  for (const path of ['/education/theme-plans/999999', '/education/branches/999999']) {
    await spaGo(page, path);
    await expect(page.getByText('Không tìm thấy lớp')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('combobox', { name: 'Nhóm tuổi' })).toBeVisible();
  }
  // Chọn lớp ngay trên trang trống thì mở được lớp đó
  await page.getByRole('combobox', { name: /^Lớp:?$/ }).selectOption({ index: 1 });
  await page.waitForURL((u) => /\/education\/branches\/\d+$/.test(u.pathname) && !u.pathname.endsWith('/999999'));
});

// Tiền 11/11/2026: trang Dự kiến chủ đề - chủ đề nhánh xem được dạng Danh sách hoặc Bảng (cột tuần của tháng, hàng chủ đề lớn)
test('ST-005-17 chủ đề nhánh: chuyển Danh sách / Bảng, bảng có cột Tuần theo tháng', async ({ page }) => {
  // Lớp phụ trách chính của tổ trưởng (có kế hoạch tổ đã ban hành); lớp bất kỳ có thể chưa có kế hoạch tổ ⇒ trang trống
  const me = await api(U.tl, 'GET', '/accounts/me');
  const cls = docs.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId)) || docs.classes[0];
  await login(page, U.ht);
  await spaGo(page, `/education/branches/${cls.id}`);
  // Kiểu hiển thị là ô chọn trong thẻ lọc (13/11/2026)
  const view = page.getByRole('combobox', { name: 'Kiểu hiển thị' });
  await expect(view).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('columnheader', { name: 'Chủ đề nhánh' })).toBeVisible();
  await view.selectOption({ label: 'Bảng' });
  await expect(page.getByRole('combobox', { name: 'Tháng' })).toHaveCount(0);
  await expect(page.getByRole('columnheader', { name: /^Tuần 1/ })).toBeVisible();
  await expect(page.getByRole('columnheader', { name: 'Chủ đề nhánh' })).toHaveCount(0);
  await view.selectOption({ label: 'Danh sách' });
  await expect(page.getByRole('columnheader', { name: 'Chủ đề nhánh' })).toBeVisible();
});

// Tiền 11/11/2026: trang Cấu hình kế hoạch chỉ Hiệu trưởng (Phó hiệu trưởng không xem, không sửa); có nút Khôi phục mặc định
test('ST-005-19 cấu hình kế hoạch: PHT không vào được; HT khôi phục mặc định trên bản đang sửa', async ({ page, browser }) => {
  await login(page, U.vp);
  await expect(page.getByRole('link', { name: 'Cấu hình kế hoạch' })).toHaveCount(0);
  await spaGo(page, '/education/settings');
  await expect(page.getByText('Cấu hình kế hoạch giáo dục dành cho Hiệu trưởng.')).toBeVisible({ timeout: 30_000 });
  const cfg = (await api(U.vp, 'GET', '/education-plans/config')).data;
  const put = await api(U.vp, 'PUT', '/education-plans/config', {
    body: { domainLabels: cfg.domainLabels || {}, extraDomains: cfg.extraDomains || [], signers: cfg.signers, weekRows: cfg.weekRows },
  });
  expect(put.status).toBe(403);
  const htPage = await (await browser.newContext()).newPage();
  await login(htPage, U.ht);
  await spaGo(htPage, '/education/settings');
  await htPage.getByRole('button', { name: 'Chỉnh sửa' }).click({ timeout: 30_000 });
  await htPage.getByRole('button', { name: 'Khôi phục mặc định' }).click();
  await htPage.getByRole('dialog').getByRole('button', { name: 'Khôi phục' }).click();
  await expect(htPage.getByRole('dialog')).toHaveCount(0);
  await htPage.context().close();
});

// Tiền 11/11/2026: có nút Chỉnh sửa thì có nút Hủy cùng chỗ; nút Xuất file nằm trong vùng ghim đầu trang
test('ST-005-20 nút Hủy ở trang Cấu hình; Xuất file của Kế hoạch giáo dục chủ đề ở từng thẻ chủ đề', async ({ page }) => {
  await login(page, U.ht);
  await spaGo(page, '/education/settings');
  await page.getByRole('button', { name: 'Chỉnh sửa' }).click({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Chỉnh sửa' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu', exact: true })).toHaveCount(0);
  await spaGo(page, '/education/theme-plans/999999');
  await page.getByRole('combobox', { name: /^Lớp:?$/ }).selectOption({ index: 1 });
  await page.waitForURL((u) => /\/education\/theme-plans\/\d+$/.test(u.pathname) && !u.pathname.endsWith('/999999'));
  // Xuất file theo từng thẻ chủ đề (vị trí cũ); không còn nút xuất trong hàng lọc
  await expect(page.locator('.ga-sticky-head .filter-bar').getByRole('button', { name: 'Xuất file' })).toHaveCount(0);
});

// Tiền 11/11/2026: người chỉ xem thấy khung cả hai học kỳ ở trang Kế hoạch giáo dục chủ đề; phần chưa ban hành để trống (Tiền 23/11/2026)
test('ST-005-21 PHT xem Kế hoạch giáo dục chủ đề: đủ học kỳ, gói chưa ban hành để trống, không hạn, không nút', async ({ page }) => {
  const me = await api(U.tl, 'GET', '/accounts/me');
  const vpDocs = (await classDocsOf(U.vp, DOCS)).data;
  const cls = vpDocs.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId)) || vpDocs.classes[0];
  const pkgs = vpDocs.semesterPackages.filter((p) => String(p.classId) === String(cls.id));
  test.skip(!pkgs.length, 'Lớp chưa có kế hoạch giáo dục chủ đề');
  for (const p of pkgs.filter((x) => x.unreleased)) {
    expect(p.status).toBeUndefined();
    expect(p.deadlineState).toBeUndefined();
    expect(p.history).toBeUndefined();
  }
  await login(page, U.vp);
  const frame = pkgs.find((p) => p.unreleased);
  await spaGo(page, `/education/theme-plans/${cls.id}${frame ? `?hk=${frame.semesterNo}` : ''}`);
  // Không còn hàng lọc ở trang chi tiết (26/11/2026)
  await expect(page.getByRole('heading', { level: 1, name: /Kế hoạch giáo dục chủ đề/ })).toBeVisible({ timeout: 30_000 });
  if (!frame) return;
  // Học kỳ chưa gửi/ban hành: người chỉ xem thấy trang trống, không trạng thái, không hạn (Tiền 23/11/2026)
  await expect(page.getByText('Chưa có chủ đề trong học kỳ')).toBeVisible();
  await expect(page.getByText('Chưa ban hành')).toHaveCount(0);
  await expect(page.getByText(/^Hạn: /)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Gửi duyệt|Duyệt|Trả lại/ })).toHaveCount(0);
  await expect(page.getByText('Chưa lập')).toHaveCount(0);
  await expect(page.getByText('Chưa thể bắt đầu')).toHaveCount(0);
});
