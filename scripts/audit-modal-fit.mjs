#!/usr/bin/env node
// Đo modal trên app đang chạy (dev server, dữ liệu mẫu): hộp quá bé (nội dung cuộn ngang) và xem trước bản in tự phóng quá 100%.
// Các đợt rà UI trước chỉ đo tràn ngang cả trang nên bỏ sót bảng cuộn trong hộp (plan 2026-12-09-modal-size-print-zoom).
// Dùng: npm run dev (chế độ mock) rồi node scripts/audit-modal-fit.mjs [--url http://localhost:5173]
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const urlArg = process.argv.indexOf('--url');
const BASE = (urlArg >= 0 ? process.argv[urlArg + 1] : 'http://localhost:5173').replace(/\/$/, '');
const VIEWPORTS = [1366, 1920];

// Mỗi tình huống: trang + nút mở hộp. Thêm tình huống khi làm modal mới.
const SCENARIOS = [
  { name: 'UiKit size="table"', path: '/ui-kit', open: (p) => p.getByRole('button', { name: 'Mở Modal size="table"' }) },
  { name: 'UiKit size="print"', path: '/ui-kit', open: (p) => p.getByRole('button', { name: 'Mở Modal size="print"' }) },
  { name: 'Bảng đi chợ — xem trước in', path: '/kitchen/market-day', open: (p) => p.getByRole('button', { name: 'In bảng đi chợ' }) },
  {
    name: 'Phụ huynh của bé',
    path: '/children/activation',
    open: (p) => p.locator('tr', { hasText: 'Đang hoạt động' }).locator('button.pa-kid'),
  },
  { name: 'Thêm lớp', path: '/school/classes', open: (p) => p.getByRole('button', { name: 'Thêm lớp' }) },
  { name: 'Thêm phòng', path: '/school/rooms', open: (p) => p.getByRole('button', { name: 'Thêm phòng' }) },
  { name: "Phụ huynh của bé (kích hoạt)", path: "/children/activation", open: (p) => p.getByRole("button", { name: "Kích hoạt tài khoản" }) },
];

async function login(page) {
  await page.goto(`${BASE}/login`);
  await page.locator('details.demo-switch summary').click();
  // Hiệu trưởng thấy đủ các màn cần đo
  await page.locator('.demo-chip', { hasText: 'Hiệu trưởng' }).first().click();
  await page.locator('form button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
}

// Chạy trong trình duyệt: phần tử cuộn ngang trong hộp, mức phóng của tờ giấy
function inspectModal(modal) {
  const overflow = [...modal.querySelectorAll('.modal__body, .table-wrap')]
    .filter((el) => el.scrollWidth > el.clientWidth + 1)
    .map((el) => `${el.className.split(' ')[0]} +${el.scrollWidth - el.clientWidth}px`);
  const scaleEl = modal.querySelector('.print-preview__scale');
  const scale = scaleEl ? Number(/scale\(([\d.]+)\)/.exec(scaleEl.style.transform)?.[1] || 1) : null;
  return { width: modal.offsetWidth, size: [...modal.classList].find((c) => c.startsWith('modal--')), overflow, scale };
}

async function main() {
  const browser = await chromium.launch();
  const problems = [];
  let measured = 0;
  try {
    for (const width of VIEWPORTS) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await login(page);
      for (const s of SCENARIOS) {
        await page.goto(`${BASE}${s.path}`);
        const trigger = s.open(page);
        const found = await trigger
          .first()
          .waitFor({ state: 'visible', timeout: 8000 })
          .then(
            () => true,
            () => false,
          );
        if (!found) {
          console.log(`SKIP  ${s.name} @${width}: không thấy nút mở hộp (thiếu dữ liệu mẫu hoặc quyền)`);
          continue;
        }
        await trigger.first().click();
        const modal = page.locator('[role="dialog"].modal').last();
        await modal.waitFor();
        await page.waitForTimeout(400);
        const r = await modal.evaluate(inspectModal);
        measured++;
        const issues = [];
        if (r.overflow.length) issues.push(`quá bé, cuộn ngang: ${r.overflow.join(', ')}`);
        if (r.scale !== null && r.scale > 1) issues.push(`tờ in tự phóng ${Math.round(r.scale * 100)}%`);
        if (r.scale !== null && r.size !== 'modal--print') issues.push(`hộp in dùng ${r.size}, cần modal--print`);
        console.log(
          `${issues.length ? 'FAIL' : 'OK  '}  ${s.name} @${width}: ${r.size} ${r.width}px${issues.length ? ` — ${issues.join('; ')}` : ''}`,
        );
        issues.forEach((i) => problems.push(`${s.name} @${width}: ${i}`));
        await page.keyboard.press('Escape');
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
  console.log(`audit-modal-fit: đo ${measured} hộp, ${problems.length} lỗi`);
  // Không đo được hộp nào (sai URL, chưa đăng nhập được) ⇒ không coi là đạt
  return problems.length || !measured ? 1 : 0;
}

main().then(
  (code) => (process.exitCode = code),
  (err) => {
    console.error(`audit-modal-fit: ${err.message}`);
    process.exitCode = 1;
  },
);
