import { expect } from '@playwright/test';
import { devPassword } from './realBe.mjs';

export async function login(page, email, pw = devPassword()) {
  await page.goto('/login');
  await page.getByPlaceholder(/SĐT hoặc email|ten@carenest\.edu\.vn/).fill(email);
  await page.getByPlaceholder('Nhập mật khẩu').fill(pw);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30_000 });
}

/** Năm học chọn ở header chỉ giữ trong phiên SPA ⇒ chọn rồi điều hướng trong app (spaGo), không page.goto. */
export async function pickYear(page, name) {
  const text = name.replace('-', ' - ');
  const select = page
    .locator('select')
    .filter({ has: page.locator('option', { hasText: text }) })
    .first();
  const value = await select.locator('option', { hasText: text }).first().getAttribute('value');
  await select.selectOption(value);
}

export async function spaGo(page, path) {
  await page.evaluate((to) => {
    window.history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
  await page.waitForURL((u) => u.pathname + u.search === path);
}

// Trạng thái lưu cạnh nút Lưu (đầu trang)
export const saveStatus = (page) => page.locator('.page__head .muted.text-sm, .ga-sticky-head .muted.text-sm').first();

export async function expectNoAutosaveWording(page) {
  await expect(page.locator('body')).not.toContainText(/Tự động lưu|lưu tạm|trên máy|tự lưu/i);
}

export const storageKeys = (page, part) => page.evaluate((p) => Object.keys(localStorage).filter((k) => k.includes(p)), part);

/** Bấm nút hành động duyệt (ReviewActions) rồi xác nhận trong hộp; note cho Trả lại. */
export async function review(page, button, confirm, note) {
  await clickAction(page, button);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  if (note !== undefined) await dialog.locator('#review-note').fill(note);
  await dialog.getByRole('button', { name: confirm, exact: true }).click();
}

// Hàng nút thiếu chỗ (ResponsiveToolbar) gom các nút vào nút "Mở …"; nút bên trong bị ẩn tới khi mở
const compactTrigger = (scope) => scope.locator('.responsive-toolbar[data-compact] .responsive-toolbar__trigger[aria-expanded="false"]');

/** Bấm thao tác: nút hiện sẵn, không có thì mở hàng nút thu gọn / nút "Thao tác" rồi chọn mục (Tiền 14/11/2026 gom thao tác vào menu). */
export async function clickAction(page, name, scope = page) {
  const exact = typeof name === 'string';
  const btn = scope.getByRole('button', { name, exact });
  const menu = scope.getByRole('button', { name: 'Thao tác', exact: true });
  // Chờ trang hiện nút đích, nút "Thao tác" hoặc hàng nút thu gọn rồi mới chọn (đếm ngay lúc trang chưa tải xong sẽ sai)
  await btn.or(menu).or(compactTrigger(scope)).first().waitFor({ timeout: 30_000 });
  const opened = !(await btn.count()) && (await compactTrigger(scope).count()) > 0;
  if (opened) await compactTrigger(scope).first().click();
  if (await btn.count()) {
    await btn.first().click();
    // Hộp xác nhận lấy focus thì hàng nút thu gọn tự đóng; chờ để `getByRole('dialog')` chỉ còn hộp xác nhận
    if (opened)
      await scope
        .locator('.responsive-toolbar__trigger[aria-expanded="true"]')
        .waitFor({ state: 'detached', timeout: 3_000 })
        .catch(() => {});
    return;
  }
  await menu.first().click();
  await page.getByRole('menuitem', { name, exact }).click();
}

/** Số thao tác tên `name` đang có (nút hiện sẵn, trong hàng nút thu gọn hoặc trong nút "Thao tác"); đóng lại sau khi đếm. */
export async function actionCount(page, name, scope = page) {
  const exact = typeof name === 'string';
  let shown = await scope.getByRole('button', { name, exact }).count();
  const opened = !shown && (await compactTrigger(scope).count()) > 0;
  if (opened) {
    await compactTrigger(scope).first().click();
    shown = await scope.getByRole('button', { name, exact }).count();
  }
  const menu = scope.getByRole('button', { name: 'Thao tác', exact: true }).first();
  let n = shown;
  if (!shown && (await menu.count())) {
    await menu.click();
    n = await page.getByRole('menuitem', { name, exact }).count();
    await page.keyboard.press('Escape');
  }
  if (opened) await page.keyboard.press('Escape');
  return n;
}

/** Ô ngày (DateInput) gõ theo dd/mm/yyyy; test tính ngày theo yyyy-mm-dd. */
export const typedDate = (iso) => iso.split('-').reverse().join('/');
