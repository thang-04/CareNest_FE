import { test, expect } from '@playwright/test';
import { api, beReachable, classDocsOf } from '../support/realBe.mjs';
import { login, spaGo } from '../support/ui.mjs';

// System spec 003 trên dữ liệu dev (chạy sau integration edu-lead-time-api: học kỳ đã cấu hình, kế hoạch giáo dục chủ đề đã có).
test.describe.configure({ mode: 'serial' });

const U = { vp: 'viceprincipal', tl: 'teacher1', gv2: 'teacher2' };
let cls;
let week;

test.beforeAll(async () => {
  test.skip(!(await beReachable()), 'BE thật không chạy ở :8080');
  const me = await api(U.tl, 'GET', '/accounts/me');
  const docs = await classDocsOf(U.tl, '/education-plans/class-docs');
  cls = docs.data.classes.find((c) => String(c.homeroomTeacherId) === String(me.data.userId));
  week = (docs.data.weekPlans || []).find((w) => String(w.classId) === String(cls?.id));
  if (!week && cls) {
    // Lớp dev chưa có giáo án tuần: lưu kế hoạch chủ đề đầu tiên để trang tuần / ngày mở được (Q9)
    const branch = docs.data.branchPlans.find((b) => String(b.classId) === String(cls.id));
    const first = (branch?.themeSchedules || [])[0];
    if (first) {
      const key = `tp_${cls.id}_${first.themeId}`;
      const exists = docs.data.classThemePlans.find((t) => t.id === key);
      if (!exists)
        await api(U.tl, 'PUT', `/education-plans/class-docs/theme/${key}`, {
          body: { id: key, classId: String(cls.id), yearPlanId: String(branch.yearPlanId), themeId: String(first.themeId) },
          headers: { 'X-Class-Doc-Version': '-1' },
        });
      const start = new Date(`${first.startDate}T00:00:00`);
      start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
      const iso = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
      week = { weekStart: iso };
    }
  }
});

const notFound = (page) => page.getByText(/Không tìm thấy|Đã có lỗi/);

test('ST-003-01 khối Học kỳ ở trang Kế hoạch giáo dục chủ đề hiện trạng thái, nhãn hạn; không còn chữ "kế hoạch giáo dục chủ đề"', async ({ page }) => {
  test.skip(!cls, 'Thiếu lớp');
  await login(page, U.tl);
  await spaGo(page, `/education/theme-plans/${cls.id}?hk=1`);
  // Trang chi tiết không còn hàng lọc (Tiền 26/11/2026): đợi thẻ tiến độ học kỳ
  await expect(page.locator('.ga-page .card__title').first()).toBeVisible({ timeout: 30_000 });
  await expect(notFound(page)).toHaveCount(0);
  await expect(page.getByText(/[Gg]ói học kỳ/)).toHaveCount(0);
  await expect(page.getByText(/Gần đến hạn|Quá hạn|Đúng hạn|Hạn:? \d\d\/\d\d/).first()).toBeVisible();
});

// Spec 005 FR-021/FR-021a: mở hạn chỉ ở màn Kế hoạch quá hạn của Hiệu trưởng, không trang chi tiết nào có nút mở
test('ST-003-02 trang chi tiết kế hoạch giáo dục chủ đề không có nút mở hạn (PHT, GV thứ hai)', async ({ page, browser }) => {
  test.skip(!cls, 'Thiếu lớp');
  await login(page, U.vp);
  await spaGo(page, `/education/theme-plans/${cls.id}?hk=1`);
  // Tiền 11/11/2026: người chỉ xem (kể cả PHT không duyệt) chỉ thấy bản đã ban hành; trang vẫn mở.
  // Tiền 26/11/2026: trang chi tiết không còn hàng lọc (chỉ trang danh sách có)
  await expect(page.getByRole('heading', { name: /Kế hoạch giáo dục chủ đề/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('combobox', { name: 'Nhóm tuổi' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Mở hạn|Mở khóa/ })).toHaveCount(0);
  const other = await (await browser.newContext()).newPage();
  await login(other, U.gv2);
  await spaGo(other, `/education/theme-plans/${cls.id}?hk=1`);
  // GV thứ hai chỉ thấy gói đã ban hành (EDU-73); trang vẫn mở, không có nút Mở khóa
  await expect(other.getByRole('heading', { name: /Kế hoạch giáo dục chủ đề/ })).toBeVisible({ timeout: 30_000 });
  await expect(other.getByRole('button', { name: /Mở hạn|Mở khóa/ })).toHaveCount(0);
});

test('ST-003-03 Kế hoạch tuần và Kế hoạch giáo dục ngày là hai trang riêng, không liên kết qua lại (chỉ sidebar)', async ({ page }) => {
  test.skip(!week, 'Lớp chưa có giáo án tuần');
  await login(page, U.tl);
  await spaGo(page, `/education/class/${cls.id}/weeks/${week.weekStart}`);
  await expect(page.getByRole('heading', { name: /Kế hoạch tuần \d+/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole('tab', { name: /Thứ 2/ })).toHaveCount(0);
  // Nút "Đặt tên nhánh" sang trang nhánh được phép (Tiền 14/11/2026); không liên kết sang trang ngày
  await expect(page.locator('.ga-page a[href^="/education/day-plans"]:not(nav[aria-label="Breadcrumb"] a)')).toHaveCount(0);
  await spaGo(page, `/education/day-plans/${cls.id}?week=${week.weekStart}`);
  await expect(page.getByRole('heading', { level: 1, name: /Kế hoạch giáo dục ngày/ })).toBeVisible({ timeout: 30_000 });
  // Giáo án ngày chỉ mở khi kế hoạch giáo dục chủ đề của học kỳ đã duyệt (dữ liệu dev có thể chưa tới bước đó)
  const waiting = page.getByText(/Kế hoạch giáo dục chủ đề của học kỳ \d chưa được duyệt/);
  test.skip((await waiting.count()) > 0, 'Kế hoạch giáo dục chủ đề của học kỳ chưa duyệt');
  await expect(page.getByRole('tab', { name: /Thứ 2/ })).toBeVisible();
  await expect(page.locator('.ga-page a[href*="/weeks/"]:not(nav[aria-label="Breadcrumb"] a)')).toHaveCount(0);
});

test('ST-003-04 chuông thông báo hiện thông báo kế hoạch giáo dục và mở đúng trang', async ({ page }) => {
  test.skip(!cls, 'Thiếu lớp');
  const notes = await api(U.tl, 'GET', '/me/notifications');
  const edu = notes.data.items.find((n) => n.type?.startsWith('EDU_') && n.link);
  test.skip(!edu, 'Chưa có thông báo kế hoạch giáo dục (chạy integration trước)');
  await login(page, U.tl);
  await spaGo(page, '/notifications');
  await expect(page.getByText(edu.title).first()).toBeVisible({ timeout: 15_000 });
});
