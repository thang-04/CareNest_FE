#!/usr/bin/env node
// Rà giao diện trên app đang chạy (mock): mọi trang trong menu × mọi vai demo, cộng trang chi tiết dòng đầu, tab và hộp thoại xem/thêm/sửa/in.
// Chỉ mở rồi đóng, không bấm nút ghi dữ liệu. Kết quả: <out>/findings.json + ảnh. Luật L1–L10: docs/plans/active/2026-12-09-ui-ux-full-audit.md.
// Dùng: npm run dev (mock) rồi node scripts/audit-ui-layout.mjs [--url http://localhost:5173] [--out dir] [--only /path] [--roles 0,2] [--viewports 1440]
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require('@playwright/test');

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const BASE = arg('url', 'http://localhost:5173').replace(/\/$/, '');
const OUT = path.resolve(arg('out', 'audit-ui-out'));
const ONLY = arg('only', '');
const ROLE_FILTER = arg('roles', '');
const VIEWPORTS = arg('viewports', '1440,1366')
  .split(',')
  .map(Number)
  .map((w) => ({ width: w, height: w >= 1440 ? 900 : 768 }));
const MAX_EXTRA_BUTTONS = 8;
const MAX_TABS = 6;

// Nút chỉ mở (không ghi dữ liệu); loại trừ mọi nút có thể ghi/xóa/gửi
const OPEN_BTN = /^(Xem|Thêm|Sửa|In|Tạo|Chi tiết|Mở|Lịch sử|Xuất)/i;
const WRITE_BTN = /(Xóa|Duyệt|Gửi|Lưu|Từ chối|Khóa|Hủy|Xác nhận|Kích hoạt|Đăng xuất|Nhập|Tải lên|Chốt|Ban hành|Trả lại|Áp dụng|Đặt lại|Cấp lại|Sao chép|Đồng bộ|Phân công|Chuyển|Bỏ|AI|Gợi ý)/i;

fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
const findings = [];
const visits = [];

const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 80) || 'root';

async function login(page, index) {
  await page.goto(`${BASE}/login`);
  await page.locator('details.demo-switch summary').click();
  const chip = page.locator('.demo-chip').nth(index);
  const label = (await chip.innerText()).replace(/\s+/g, ' ').trim();
  await chip.click();
  await page.locator('form button[type=submit]').click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 });
  return label;
}

// Điều hướng trong app (không tải lại trang): tải lại làm mock dựng lại dữ liệu, rất chậm
async function go(page, route) {
  await page.evaluate((r) => {
    window.__auditLen = -1;
    history.pushState({}, '', r);
    dispatchEvent(new PopStateEvent('popstate'));
  }, route);
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 8000 }).catch(() => {});
  await page
    .waitForFunction(() => !document.querySelector('.skeleton, .state--loading, [aria-busy=true], .spinner:not(.spinner--deferred)'), null, { timeout: 20000 })
    .catch(() => {});
  // Một số bảng chờ dữ liệu bằng dòng trống (không có .skeleton): đợi nội dung đứng yên 1,2 giây
  await page
    .waitForFunction(
      () => {
        const main = document.querySelector('main, .page');
        // Trang đang chuyển cảnh (mờ dần) chưa tính là xong
        let op = 1;
        for (let e = main?.firstElementChild; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
        const n = op < 0.99 ? -2 : (main?.innerText || '').length;
        const now = Date.now();
        const w = window;
        if (w.__auditLen !== n) {
          w.__auditLen = n;
          w.__auditAt = now;
        }
        return now - w.__auditAt > 1200;
      },
      null,
      { timeout: 15000, polling: 200 },
    )
    .catch(() => {});
}

// Chạy trong trình duyệt. scope: document hoặc hộp thoại đang mở.
function inspect(scopeSel) {
  const out = [];
  const root = scopeSel ? document.querySelector(scopeSel) : document;
  if (!root) return out;
  const vis = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none';
  };
  const txt = (el) => (el?.innerText || el?.textContent || '').replace(/\s+/g, ' ').trim();
  const where = (el) => {
    const card = el.closest('.card, section, .modal');
    const title = card?.querySelector('.card__title, h2, h3, .modal__title');
    return txt(title).slice(0, 60);
  };
  const add = (rule, el, detail, key) =>
    out.push({ rule, where: where(el), detail, key: `${rule}|${where(el)}|${key ?? detail}`.slice(0, 220) });

  const tables = [...root.querySelectorAll('table')].filter(vis);
  tables.forEach((table, ti) => {
    const ths = [...(table.tHead?.rows[table.tHead.rows.length - 1]?.cells || [])];
    const rows = [...(table.tBodies[0]?.rows || [])].filter((r) => r.cells.length === ths.length).slice(0, 12);
    const tableKey = `${ti}:${ths.map(txt).join('/').slice(0, 60)}`;
    ths.forEach((th, ci) => {
      const head = txt(th);
      const isActions = th.classList.contains('cell--actions') || /^Thao tác$/i.test(head);
      // L1: cột Thao tác căn giữa (tiêu đề + nội dung) — user chốt 2026-12-09
      if (isActions) {
        if (getComputedStyle(th).textAlign !== 'center') add('L1', th, `Tiêu đề "${head}" không căn giữa`, `${tableKey}|head`);
        const offs = [];
        rows.forEach((tr) => {
          const td = tr.cells[ci];
          const items = [...td.querySelectorAll('button, a, .row-actions, .badge')].filter(vis);
          if (!items.length) return;
          const rs = items.map((e) => e.getBoundingClientRect());
          const left = Math.min(...rs.map((r) => r.left));
          const right = Math.max(...rs.map((r) => r.right));
          const c = td.getBoundingClientRect();
          offs.push(Math.round((left + right) / 2 - (c.left + c.right) / 2));
        });
        // L11: cột Thao tác trống ở mọi dòng — cột thừa, người dùng tưởng thiếu nút
        if (rows.length && !offs.length && rows.every((tr) => !txt(tr.cells[ci]))) add('L11', th, `Cột "${head}" trống ở mọi dòng`, `${tableKey}|empty`);
        // L12: cùng bảng, dòng thì hiện icon thẳng, dòng thì gom "…" — người dùng tìm thao tác ở chỗ khác nhau
        const withMenu = rows.filter((tr) => tr.cells[ci].querySelector('.row-menu__btn')).length;
        const withIcons = rows.filter((tr) => !tr.cells[ci].querySelector('.row-menu__btn') && tr.cells[ci].querySelector('.icon-btn')).length;
        if (withMenu && withIcons) add('L12', th, `Cột "${head}": ${withIcons} dòng hiện icon thẳng, ${withMenu} dòng gom "…"`, `${tableKey}|mixed`);
        const bad = offs.filter((o) => Math.abs(o) > 6);
        if (bad.length) add('L1', th, `Nội dung cột "${head}" lệch tâm ${Math.min(...bad)}..${Math.max(...bad)}px (${bad.length}/${offs.length} dòng)`, `${tableKey}|body`);
        return;
      }
      // L2: tiêu đề và ô cùng cột căn khác nhau
      const thAlign = getComputedStyle(th).textAlign;
      const aligns = new Set();
      let shortValues = 0;
      let shortNotCenter = 0;
      rows.forEach((tr) => {
        const td = tr.cells[ci];
        const t = txt(td);
        if (!t) return;
        const a = getComputedStyle(td).textAlign;
        aligns.add(a === 'start' ? 'left' : a);
        // L9b: giá trị ngắn (ngày, số, tiền, trạng thái) phải căn giữa
        const short = /^[\d\s.,:/%→+-]+(đ|kg|g|ml|tuổi|tháng|trẻ|bé|suất|lớp)?$/i.test(t) || (td.querySelector('.badge') && t.length < 30);
        if (short) {
          shortValues++;
          if (a !== 'center') shortNotCenter++;
        }
      });
      const norm = thAlign === 'start' ? 'left' : thAlign;
      if (aligns.size && ![...aligns].every((a) => a === norm)) add('L2', th, `Cột "${head}": tiêu đề ${norm}, ô ${[...aligns].join('/')}`, `${tableKey}|${head}`);
      if (shortValues >= 2 && shortNotCenter / shortValues > 0.5) add('L9', th, `Cột "${head}" là giá trị ngắn nhưng không căn giữa`, `${tableKey}|${head}|short`);
    });
    // L9: chữ ngắn bẻ ≥3 dòng
    rows.forEach((tr) =>
      [...tr.cells].forEach((td, ci) => {
        // Đếm dòng theo từng đoạn chữ: ô có nhiều dòng con (tên + ngày) là thiết kế, không phải bẻ dòng
        const walker = document.createTreeWalker(td, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
          const t = walker.currentNode.textContent.replace(/\s+/g, ' ').trim();
          if (!t || t.length > 40) continue;
          const range = document.createRange();
          range.selectNodeContents(walker.currentNode);
          const tops = new Set([...range.getClientRects()].map((r) => Math.round(r.top)));
          if (tops.size >= 3) {
            add('L9', td, `"${t}" bẻ ${tops.size} dòng (cột ${txt(ths[ci])})`, `${tableKey}|${txt(ths[ci])}|wrap`);
            break;
          }
        }
      }),
    );
    // L6: bảng lưới thiếu viền ô
    if (table.classList.contains('table--grid')) {
      const missing = new Set();
      [...table.querySelectorAll('th, td')].filter(vis).slice(0, 200).forEach((cell) => {
        const r = cell.getBoundingClientRect();
        const cs = getComputedStyle(cell);
        const sides = [
          ['left', r.left - 2, (r.top + r.bottom) / 2, 'right'],
          ['right', r.right + 2, (r.top + r.bottom) / 2, 'left'],
          ['top', (r.left + r.right) / 2, r.top - 2, 'bottom'],
          ['bottom', (r.left + r.right) / 2, r.bottom + 2, 'top'],
        ];
        sides.forEach(([side, x, y, opp]) => {
          if (parseFloat(cs[`border-${side}-width`]) > 0 && cs[`border-${side}-style`] !== 'none') return;
          const n = document.elementFromPoint(x, y)?.closest('td, th');
          if (n && n !== cell && table.contains(n)) {
            const ns = getComputedStyle(n);
            if (parseFloat(ns[`border-${opp}-width`]) > 0 && ns[`border-${opp}-style`] !== 'none') return;
          } else {
            // Cạnh ngoài bảng: viền thường nằm ở khung bọc, chỉ xét cạnh giữa hai ô
            return;
          }
          missing.add(`${txt(cell).slice(0, 20)}:${side}`);
        });
      });
      if (missing.size) add('L6', table, `Thiếu viền ${missing.size} cạnh ô, vd. ${[...missing].slice(0, 3).join(', ')}`, `${tableKey}|grid`);
    }
  });

  // L3: hai card chồng dọc sát nhau; L4: nội dung chạm mép card
  const cards = [...root.querySelectorAll('.card')].filter(vis).filter((c) => !c.parentElement.closest('.card'));
  cards.forEach((a) => {
    const ra = a.getBoundingClientRect();
    cards.forEach((b) => {
      if (a === b) return;
      const rb = b.getBoundingClientRect();
      const overlap = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const gap = rb.top - ra.bottom;
      if (overlap > Math.min(ra.width, rb.width) * 0.5 && gap >= -1 && gap < 12) {
        const between = cards.some((c) => c !== a && c !== b && c.getBoundingClientRect().top >= ra.bottom - 1 && c.getBoundingClientRect().bottom <= rb.top + 1);
        if (!between) add('L3', b, `Cách card trên ${Math.round(gap)}px (<12px)`, `gap`);
      }
    });
  });
  [...root.querySelectorAll('.card')].filter(vis).forEach((card) => {
    const rc = card.getBoundingClientRect();
    const walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
    let worst = null;
    while (walker.nextNode()) {
      const n = walker.currentNode;
      if (!n.textContent.trim()) continue;
      const host = n.parentElement;
      if (!vis(host) || host.closest('table, .notif-item, .tabs, .card__header + .table-wrap')) continue;
      if (host.closest('.card') !== card) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) {
        const d = Math.min(r.left - rc.left, rc.right - r.right, r.top - rc.top, rc.bottom - r.bottom);
        if (d < 8 && (!worst || d < worst.d)) worst = { d, t: n.textContent.trim().slice(0, 30) };
      }
    }
    if (worst) add('L4', card, `Chữ "${worst.t}" cách mép card ${Math.round(worst.d)}px`, `edge`);
  });

  // L5: tràn
  [...root.querySelectorAll('.table-wrap, .modal__body')].filter(vis).forEach((el) => {
    if (el.scrollWidth > el.clientWidth + 1) add('L5', el, `Cuộn ngang ${el.scrollWidth - el.clientWidth}px`, `scroll|${el.className}`);
  });
  if (!scopeSel && document.scrollingElement.scrollWidth > innerWidth + 1) add('L5', document.body, `Trang tràn ngang ${document.scrollingElement.scrollWidth - innerWidth}px`, 'page');
  [...root.querySelectorAll('td .btn, td .badge')].filter(vis).forEach((el) => {
    const td = el.closest('td');
    const r = el.getBoundingClientRect();
    const c = td.getBoundingClientRect();
    if (r.right > c.right + 1 || r.left < c.left - 1) add('L5', td, `"${txt(el)}" tràn khỏi ô`, `cell|${txt(el)}`);
  });

  // L7: nút duyệt/từ chối/xóa đúng màu và có icon như nút cùng nhóm
  const btns = [...root.querySelectorAll('button.btn, a.btn')].filter(vis);
  btns.forEach((b) => {
    const t = txt(b);
    const cls = b.className;
    if (/^(Duyệt|Phê duyệt|Chấp nhận)\b/i.test(t) && !/btn--(primary|success)/.test(cls)) add('L7', b, `Nút "${t}" không có màu duyệt`, `approve|${t}`);
    if (/^(Từ chối|Xóa|Khóa tài khoản|Trả lại|Hủy duyệt)\b/i.test(t) && !/btn--(danger|outline-danger)/.test(cls) && !b.closest('.modal__footer')) add('L7', b, `Nút "${t}" không có màu cảnh báo`, `reject|${t}`);
    const group = b.parentElement;
    const siblings = [...group.children].filter((c) => c.matches('.btn') && vis(c));
    // Chỉ so icon giữa các nút thao tác trong cùng ô bảng; nút Hủy/Đóng ở chân hộp không icon là quy ước
    if (b.closest('td') && siblings.length > 1 && !b.querySelector('svg') && siblings.some((s) => s.querySelector('svg'))) add('L7', b, `Nút "${t}" thiếu icon so với nút cùng nhóm`, `icon|${t}`);
  });

  // L8: trống bằng chữ trơn thay EmptyState
  [...root.querySelectorAll('p, td, div, span')].filter(vis).forEach((el) => {
    if (el.children.length) return;
    const t = txt(el);
    if (!/^(Không có|Chưa có)\b/.test(t) || t.length > 90) return;
    if (el.closest('.state, .badge, .alert, .hint, label, .field, .chip, option, .text-xs')) return;
    const td = el.closest('td');
    const blockEmpty = (td && td.colSpan > 1) || el.matches('p');
    if (blockEmpty) add('L8', el, `Trống hiển thị chữ trơn: "${t}"`, `empty|${t}`);
  });

  // L10: trang lỗi hoặc trắng
  if (!scopeSel) {
    const main = document.querySelector('main, .main, .page');
    if (!main || txt(main).length < 20) add('L10', document.body, 'Trang trắng / gần như không có nội dung', 'blank');
    document.querySelectorAll('.state .state__icon').forEach((el) => add('L10', el, `Trang hiện trạng thái lỗi: ${txt(el.closest('.state'))}`.slice(0, 140), 'errorstate'));
  }
  return out;
}

async function record(page, ctx, scopeSel, shotName) {
  const items = await page.evaluate(inspect, scopeSel || null).catch((e) => [{ rule: 'ERR', where: '', detail: String(e).slice(0, 200), key: 'eval' }]);
  let shot = null;
  if (shotName) {
    shot = `shots/${shotName}.png`;
    const target = scopeSel ? page.locator(scopeSel).first() : page;
    await target.screenshot({ path: path.join(OUT, shot), fullPage: !scopeSel }).catch(() => (shot = null));
  }
  for (const i of items) {
    findings.push({ ...ctx, ...i, shot, fp: `${i.rule}|${ctx.route}|${ctx.role}|${ctx.state}|${i.key}` });
  }
  return items.length;
}

async function closeModal(page) {
  for (let k = 0; k < 3 && (await page.locator('.modal-backdrop').count()); k++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
  }
}

async function extras(page, role, route, vp) {
  const base = { role, route, viewport: vp.width };
  // Tab
  const tabs = page.locator('main [role=tab]:not([aria-selected=true]), .page [role=tab]:not([aria-selected=true])');
  const tabNames = (await tabs.allInnerTexts()).slice(0, MAX_TABS);
  for (const name of tabNames) {
    const tab = page.locator('[role=tab]', { hasText: name }).first();
    if (!(await tab.isVisible().catch(() => false))) continue;
    await tab.click().catch(() => {});
    await settle(page);
    const state = `tab:${name.replace(/\s+/g, ' ').trim()}`;
    visits.push({ ...base, state });
    await record(page, { ...base, state }, null, vp.width === 1440 ? `${slug(role)}__${slug(route)}__${slug(state)}` : null);
  }
  if (tabNames.length) {
    await go(page, route);
    await settle(page);
  }
  // Hộp thoại / trang mở từ nút chỉ-xem
  const names = (await page.locator('main button.btn, main a.btn, .page button.btn, .page a.btn').allInnerTexts())
    .map((t) => t.replace(/\s+/g, ' ').trim())
    .filter((t) => OPEN_BTN.test(t) && !WRITE_BTN.test(t));
  const uniq = [...new Set(names)].slice(0, MAX_EXTRA_BUTTONS);
  for (const name of uniq) {
    const btn = page.locator('main .btn, .page .btn').filter({ hasText: name }).first();
    if (!(await btn.isVisible().catch(() => false)) || (await btn.isDisabled().catch(() => true))) continue;
    const before = page.url();
    await btn.click().catch(() => {});
    await page.waitForTimeout(400);
    const state = `btn:${name}`;
    if (await page.locator('.modal-backdrop .modal').count()) {
      await settle(page);
      visits.push({ ...base, state });
      await record(page, { ...base, state }, '.modal-backdrop .modal', vp.width === 1440 ? `${slug(role)}__${slug(route)}__${slug(state)}` : null);
      await closeModal(page);
    } else if (page.url() !== before) {
      await settle(page);
      visits.push({ ...base, state, to: new URL(page.url()).pathname });
      await record(page, { ...base, state, to: new URL(page.url()).pathname }, null, vp.width === 1440 ? `${slug(role)}__${slug(route)}__${slug(state)}` : null);
      await go(page, new URL(before).pathname + new URL(before).search);
      await settle(page);
    }
  }
  // Trang chi tiết: dòng đầu danh sách (link trong dòng hoặc dòng bấm được)
  let row = page.locator('main table tbody tr, .page table tbody tr').first();
  if (!(await row.count())) row = page.locator('main button:not(.btn):not([role=tab]):not(.chip):not(.icon-btn):not(.stat-card)').filter({ hasText: /\S{3,}/ }).first();
  if (await row.count()) {
    const before = page.url();
    const link = row.locator('a[href^="/"]:not(.btn)').first();
    let clicked = false;
    if (await link.count()) clicked = await link.click().then(() => true, () => false);
    else if ((await row.getAttribute('tabindex')) === '0' || (await row.evaluate((e) => e.tagName === 'BUTTON'))) clicked = await row.click().then(() => true, () => false);
    if (!clicked) return;
    await page.waitForTimeout(400);
    const state = 'row:first';
    if (await page.locator('.modal-backdrop .modal').count()) {
      await settle(page);
      visits.push({ ...base, state });
      await record(page, { ...base, state }, '.modal-backdrop .modal', vp.width === 1440 ? `${slug(role)}__${slug(route)}__row` : null);
      await closeModal(page);
    } else {
      await settle(page);
      const to = new URL(page.url()).pathname;
      visits.push({ ...base, state, to });
      await record(page, { ...base, state, to }, null, vp.width === 1440 ? `${slug(role)}__${slug(route)}__row` : null);
    }
  }
}

const browser = await chromium.launch();
try {
  const probe = await browser.newPage();
  await probe.goto(`${BASE}/login`);
  await probe.locator('details.demo-switch summary').click();
  const roleCount = await probe.locator('.demo-chip').count();
  await probe.close();
  const roleIdx = ROLE_FILTER ? ROLE_FILTER.split(',').map(Number) : [...Array(roleCount).keys()];

  for (const ri of roleIdx) {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({ viewport: vp });
      const page = await context.newPage();
      const errors = [];
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
      page.on('pageerror', (e) => errors.push(String(e).slice(0, 200)));
      const role = await login(page, ri);
      await settle(page);
      const routes = ONLY
        ? [ONLY]
        : [...new Set(await page.$$eval('.sidebar a[href]', (as) => as.map((a) => new URL(a.href).pathname)))].filter((p) => p !== '/login');
      console.log(`[${role}] ${vp.width}px: ${routes.length} trang`);
      for (const route of routes) {
        errors.length = 0;
        await go(page, route).catch(() => {});
        await settle(page);
        const ctx = { role, route, viewport: vp.width, state: 'page' };
        visits.push(ctx);
        await record(page, ctx, null, vp.width === 1440 ? `${slug(role)}__${slug(route)}` : null);
        if (vp.width === 1440) await extras(page, role, route, vp).catch((e) => findings.push({ ...ctx, rule: 'ERR', detail: String(e).slice(0, 200), fp: `ERR|${route}|${role}` }));
        for (const e of new Set(errors)) findings.push({ ...ctx, rule: 'L10', where: '', detail: `Console: ${e}`, fp: `L10|${route}|${role}|console|${e.slice(0, 80)}` });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
}

// Trùng vân tay (cùng lỗi ở 2 cỡ màn) chỉ giữ một, ghi các cỡ màn gặp
const byFp = new Map();
for (const f of findings) {
  const k = f.fp;
  if (byFp.has(k)) byFp.get(k).viewports.add(f.viewport);
  else byFp.set(k, { ...f, viewports: new Set([f.viewport]) });
}
const result = [...byFp.values()].map((f) => ({ ...f, viewports: [...f.viewports] }));
fs.writeFileSync(path.join(OUT, 'findings.json'), JSON.stringify({ base: BASE, at: new Date().toISOString(), visits: visits.length, findings: result }, null, 1));
const count = result.reduce((m, f) => ((m[f.rule] = (m[f.rule] || 0) + 1), m), {});
console.log(`Đã mở ${visits.length} trạng thái. Lỗi theo luật:`, count);
