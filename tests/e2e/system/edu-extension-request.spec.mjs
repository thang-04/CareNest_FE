import { test, expect } from '@playwright/test';
import { api, beReachable, sql, classDocsOf } from '../support/realBe.mjs';
import { login, spaGo } from '../support/ui.mjs';

// EDU-109 (10), BE thật: người soạn gửi "Đề nghị mở hạn" cho hồ sơ quá hạn ⇒ Hiệu trưởng nhận thông báo; mỗi hồ sơ một
// đề nghị mỗi ngày; hồ sơ chưa quá hạn bị từ chối. Đề nghị chỉ là lời nhắn, không đổi hồ sơ.
test.describe.configure({ mode: 'serial' });

const U = { ht: 'principal', author: 'teacher1' };
const DOCS = '/education-plans/class-docs';
const NOTE = `[E2E] Đợi dữ liệu từ tổ ${Date.now() % 100000}`;
let target; // hồ sơ quá hạn mà người soạn đề nghị được
let notOverdue; // hồ sơ Nháp/Chờ duyệt chưa quá hạn
let before;

const kindOf = (d) => (d.semesterNo ? 'semester' : 'dossier');
const actions = (d, body) =>
  api(U.author, 'POST', `${DOCS}/${kindOf(d)}/${d.id}/actions`, {
    body,
    headers: { 'Idempotency-Key': crypto.randomUUID(), 'X-Class-Doc-Version': String(d.version) },
  });

// Dữ liệu dev không sẵn hồ sơ quá hạn ⇒ đặt tạm mốc học kỳ của năm đang hoạt động về quá khứ để kế hoạch giáo dục chủ đề học kỳ 2
// quá hạn; trả lại đúng giá trị cũ ở afterAll (ràng buộc DB: học kỳ 1 kết thúc trước ngày học kỳ 2 bắt đầu).
let restoreYear = null;

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy');
  // Chạy lại được: bỏ thông báo đề nghị của các lần chạy trước
  sql(`delete from notifications where type = 'EDU_EXTEND_REQUEST'`);
  const year = sql(
    `select id || '|' || semester1_end || '|' || semester2_start from school_years where status = 'ACTIVE' order by id limit 1`,
  );
  if (year) {
    const [id, end1, start2] = year.split('|');
    restoreYear = `update school_years set semester1_end = '${end1}', semester2_start = '${start2}' where id = ${id}`;
    sql(`update school_years set semester1_end = current_date - 8, semester2_start = current_date - 3 where id = ${id}`);
  }
  const docs = (await classDocsOf(U.author, DOCS)).data;
  const roots = [...(docs.semesterPackages || []), ...(docs.themeDossiers || [])];
  target = roots.find((d) => d.canRequestExtension);
  notOverdue = roots.find((d) => ['DRAFT', 'REVIEW'].includes(d.status) && !d.canRequestExtension && d.deadlineState !== 'OVERDUE');
  before = target ? JSON.stringify({ status: target.status, version: target.version }) : null;
});

test.afterAll(() => {
  if (restoreYear) sql(restoreYear);
});

test('ST-EXT-01 người soạn bấm "Đề nghị mở hạn", ghi lý do ⇒ báo đã gửi tới Hiệu trưởng', async ({ page }) => {
  test.skip(!target, 'Không có hồ sơ quá hạn mà tài khoản soạn đề nghị được (cần dữ liệu quá hạn)');
  await login(page, U.author);
  const path =
    kindOf(target) === 'semester'
      ? `/education/theme-plans/${target.classId}?hk=${target.semesterNo}`
      : `/education/day-plans/${target.classId}?theme=${target.themeId}`;
  await spaGo(page, path);
  await expect(page.locator('.ga-page').first()).toBeVisible({ timeout: 30_000 });
  // Thanh thao tác tự thu gọn thành nút "Mở thao tác …" khi hẹp ⇒ mở bảng trước
  const toolbar = page.getByRole('button', { name: /^Mở thao tác/ });
  if (await toolbar.isVisible()) await toolbar.click();
  const open = page.getByRole('button', { name: 'Đề nghị mở hạn' }).first();
  await expect(open).toBeVisible({ timeout: 30_000 });
  await open.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByText('Hiệu trưởng sẽ nhận thông báo')).toBeVisible();
  await dialog.getByLabel(/Lý do/).fill(NOTE);
  await expect(dialog.getByText(`${NOTE.length}/300`)).toBeVisible();
  await dialog.getByRole('button', { name: 'Gửi đề nghị' }).click();
  await expect(dialog).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText('Đã gửi đề nghị mở hạn tới Hiệu trưởng')).toBeVisible();
});

test('ST-EXT-02 Hiệu trưởng nhận thông báo kèm lý do và đường dẫn tới chi tiết ở Kế hoạch quá hạn', async () => {
  test.skip(!target, 'Không có hồ sơ quá hạn');
  const res = await api(U.ht, 'GET', '/me/notifications?limit=50');
  expect(res.status, res.desc).toBe(200);
  const list = res.data?.items || res.data || [];
  const hit = list.find((n) => n.type === 'EDU_EXTEND_REQUEST');
  expect(hit, 'Hiệu trưởng phải có thông báo EDU_EXTEND_REQUEST').toBeTruthy();
  expect(hit.title).toContain('Đề nghị mở hạn');
  expect(hit.body).toContain(NOTE);
  expect(hit.link).toContain('overdue=1');
  expect(hit.link).toContain(`deadlineDoc=${target.id}`);
});

test('ST-EXT-03 bấm lại trong ngày: BE báo ALREADY_SENT, không tạo thông báo thứ hai', async () => {
  test.skip(!target, 'Không có hồ sơ quá hạn');
  const res = await actions(target, { action: 'request_extension', note: '[E2E] lần hai' });
  expect(res.status, res.desc).toBe(200);
  expect(res.data.extensionRequest).toBe('ALREADY_SENT');
  expect(sql(`select count(*) from notifications where type = 'EDU_EXTEND_REQUEST' and title like 'Đề nghị mở hạn:%'`)).toBe(
    sql(`select count(distinct user_id) from notifications where type = 'EDU_EXTEND_REQUEST'`),
  );
});

test('ST-EXT-04 đề nghị không đổi hồ sơ và không phải Hiệu trưởng mở hạn', async () => {
  test.skip(!target, 'Không có hồ sơ quá hạn');
  const docs = (await classDocsOf(U.author, DOCS)).data;
  const now = [...(docs.semesterPackages || []), ...(docs.themeDossiers || [])].find((d) => d.id === target.id);
  expect(JSON.stringify({ status: now.status, version: now.version })).toBe(before);
  expect(now.deadlineState).toBe('OVERDUE');
});

test('ST-EXT-05 hồ sơ chưa quá hạn: BE từ chối đề nghị', async () => {
  test.skip(!notOverdue, 'Không có hồ sơ Nháp/Chờ duyệt chưa quá hạn');
  const res = await actions(notOverdue, { action: 'request_extension', note: '[E2E] chưa quá hạn' });
  expect(res.status).toBeGreaterThanOrEqual(400);
  expect(sql(`select count(*) from notifications where type = 'EDU_EXTEND_REQUEST' and body like '%chưa quá hạn%'`)).toBe('0');
});

test('ST-EXT-06 lý do quá 300 ký tự bị từ chối', async () => {
  test.skip(!target, 'Không có hồ sơ quá hạn');
  const res = await actions(target, { action: 'request_extension', note: 'a'.repeat(301) });
  expect(res.status).toBeGreaterThanOrEqual(400);
});
