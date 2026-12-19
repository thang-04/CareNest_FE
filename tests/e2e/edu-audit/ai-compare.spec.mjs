import { createServer } from 'node:http';
import { test, expect } from '@playwright/test';
import { api, USERS, sql, editHeaders, newSession } from '../support/realBe.mjs';
import { login, spaGo, clickAction } from '../support/ui.mjs';

// EDU-95. Clone QA 19/12, lớp 6, kế hoạch tổ 66. Cả hai provider AI của BE chỉ tới http://127.0.0.1:19187/v1.
test.skip(!process.env.E2E_PG_DB?.startsWith('eduqa_compare_'), 'Chỉ chạy trên bản sao kiểm tra đối chiếu AI.');
const t = USERS.teacher1;
const docs = '/education-plans/class-docs';
const button = (scope, name) => scope.getByRole('button', { name, exact: typeof name === 'string' });
const dialog = (page) => page.getByRole('dialog').last();
const dayPath = '/education/day-plans/6?week=2027-01-18';
const prep = (page) => page.getByRole('textbox', { name: /Hoạt động học – chuẩn bị/ });
const getDocs = async () => (await api(t, 'GET', docs)).data;
const savedDay = async () => (await getDocs()).dayPlans.find((d) => d.id === 'dd_6_2027-01-18_66');
const prompts = [];
let provider;
let response;
test.beforeAll(async () => {
  expect(process.env.E2E_PG_DB).toMatch(/^eduqa_compare_/);
  expect(sql('select current_database()')).toBe(process.env.E2E_COVERAGE_CLONE);
  expect(+sql("select count(*) from pg_stat_activity where datname=current_database() and application_name like '%JDBC%'")).toBeGreaterThan(
    0,
  );
  provider = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const prompt = JSON.parse(body).messages.at(-1).content;
    prompts.push(prompt);
    const result = await response(prompt);
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(result) } }] }));
  });
  await new Promise((resolve, reject) => provider.on('error', reject).listen(19187, '127.0.0.1', resolve));
});
test.afterAll(() => {
  provider?.close();
  provider?.closeAllConnections();
});
test.beforeEach(async ({ page }) => {
  prompts.length = 0;
  page.setDefaultTimeout(20000);
  page.on('pageerror', (err) => console.log('UI', err.message));
  page.on('response', (r) => {
    if (r.status() >= 400 || r.url().includes('/education-plans/ai/')) console.log(r.status(), new URL(r.url()).pathname);
  });
  await login(page, t);
  page.setDefaultTimeout(9500);
});
async function openDay(page) {
  await spaGo(page, dayPath);
  await page.getByRole('tab', { name: /Thứ 2/ }).click();
  await clickAction(page, /^(Chỉnh sửa|Soạn)$/);
  await expect(button(page, 'AI soạn giáo án')).toBeEnabled();
}
async function compose(page, activity, fillOnly = false) {
  await button(page, 'AI soạn giáo án').click();
  const modal = dialog(page);
  for (const option of await modal.locator('.ga-day-ai__option').all()) {
    const checkbox = option.getByRole('checkbox');
    if (await checkbox.isEnabled()) await checkbox.setChecked((await option.locator('strong').innerText()).includes(activity));
  }
  if (fillOnly) await modal.getByLabel(/Chỉ bổ sung ô trống/).check();
  await modal.locator('summary').click();
  await modal.getByRole('textbox').fill('Dùng lá vàng');
  await button(modal, 'Soạn 1 hoạt động').or(button(modal, 'Bổ sung phần thiếu')).click();
  await expect(modal.locator('.ga-day-ai__change').first()).toBeVisible();
  return modal;
}
const lesson = (color) => ({
  aims: ['Phân loại theo màu'],
  prep: 'Giỏ lá ' + color,
  rows: [{ title: 'Nhặt lá', teacher: 'Cô hướng dẫn', child: 'Trẻ chọn lá' }],
  mediaHints: { imageQuery: 'lá cây', videoQuery: 'trẻ nhặt lá', imagePrompt: 'Vẽ giỏ lá.' },
});
test('AI-D1 đối chiếu hai cột, viết lại, giữ từng ô, lưu và đọc lại', async ({ page }) => {
  await openDay(page);
  await prep(page).fill('Giỏ lá xanh');
  response = () => lesson('vàng');
  const modal = await compose(page, 'Hoạt động học');
  expect(prompts[0]).toContain('Giỏ lá xanh');
  expect(prompts[0]).toContain('đề xuất sửa nội dung hiện có');
  const change = modal.locator('.ga-day-ai__change').filter({ hasText: 'Chuẩn bị' });
  await expect(change.locator('.ga-compare-text')).toHaveText(['Giỏ lá xanh', 'Giỏ lá vàng']);
  await expect(modal.getByText('Gợi ý học liệu')).toHaveCount(0);
  response = () => lesson('đỏ');
  await expect(modal.getByText('Tùy chỉnh khi viết lại')).toHaveCount(0);
  await button(modal, 'Viết lại Hoạt động học').click();
  const retry = modal.getByRole('group', { name: 'Viết lại Hoạt động học', exact: true });
  await retry.getByRole('textbox').fill('Yêu cầu đã hủy');
  await button(retry, 'Hủy').click();
  await expect(retry).toHaveCount(0);
  expect(prompts).toHaveLength(1);
  await button(modal, 'Viết lại Hoạt động học').click();
  await expect(retry.getByRole('textbox')).toHaveValue('');
  await button(retry, 'Viết lại bằng AI').click();
  await expect(change.locator('.ga-compare-text')).toHaveText(['Giỏ lá xanh', 'Giỏ lá đỏ']);
  expect(prompts.at(-1)).not.toMatch(/Dùng lá vàng|Yêu cầu đã hủy/);
  await expect(prep(page)).toHaveValue('Giỏ lá xanh');
  const aims = modal.locator('.ga-day-ai__change').filter({ hasText: 'Mục đích' });
  await aims.getByRole('checkbox').uncheck();
  await button(modal, /Giữ phần đã chọn/).click();
  await expect(prep(page)).toHaveValue('Giỏ lá đỏ');
  expect((await savedDay()).days[0].sections.hoc.prep).not.toBe('Giỏ lá đỏ');
  await page.keyboard.press('Control+s');
  await expect.poll(async () => (await savedDay()).days[0].sections.hoc.prep).toBe('Giỏ lá đỏ');
  const saved = (await savedDay()).days[0].sections.hoc;
  expect((await savedDay()).days[0].mediaHints.hoc.imagePrompt).toBe('Vẽ giỏ lá.');
  const hints = page.getByRole('region', { name: 'Gợi ý học liệu – Hoạt động học' });
  await expect(hints).toHaveCount(0);
  await page.getByRole('button', { name: 'Thêm học liệu cho mục Hoạt động học', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Thêm học liệu · Hoạt động học');
  await hints.getByRole('button', { name: 'Prompt tạo ảnh' }).click();
  await expect(hints).toContainText('Vẽ giỏ lá.');
  await page.getByRole('button', { name: 'Dán link', exact: true }).click();
  await expect(hints).toContainText('Vẽ giỏ lá.');
  await page.keyboard.press('Escape');
  await expect(hints).toHaveCount(0);
  expect(saved.aims).not.toContain('Phân loại theo màu');
  expect(JSON.stringify(saved)).not.toMatch(/Gợi ý lần trước|Vẽ giỏ lá|Dùng lá vàng|ga-compare/);
});

test('AI-D2 chỉ bổ sung, bỏ tất cả và giữ nguyên ô đã có', async ({ page }) => {
  await openDay(page);
  await prep(page).fill('Túi vải');
  const aims = page.getByRole('textbox', { name: /Hoạt động học – mục đích/ });
  await aims.fill('');
  response = () => lesson('xanh');
  const modal = await compose(page, 'Hoạt động học', true);
  expect(prompts[0]).toContain('Chỉ bổ sung phần thiếu');
  await expect(modal.locator('.ga-day-ai__change').filter({ hasText: 'Chuẩn bị' })).toHaveCount(0);
  await button(modal, 'Bỏ tất cả').click();
  await expect(prep(page)).toHaveValue('Túi vải');
  await expect(aims).toHaveValue('');
});
test('AI-D3 bôi chọn, viết lại, thử lại, áp dụng, bỏ sửa cả ô trên màn hình hẹp', async ({ page }) => {
  await openDay(page);
  const input = prep(page);
  await input.fill('Giỏ lá xanh trong sân');
  await input.selectText();
  await input.evaluate((el) => el.setSelectionRange(7, 11));
  const ai = button(page, /Sửa bằng AI – .*Hoạt động học – chuẩn bị/);
  await ai.click();
  const modal = dialog(page);
  await expect(modal).toContainText('đoạn đã chọn');
  await expect(modal).not.toContainText('Giỏ lá');
  response = () => ({ replacement: 'đỏ' });
  await button(modal, 'Tạo gợi ý').click();
  await expect(modal.locator('.ga-compare-text')).toHaveText(['xanh', 'đỏ']);
  await expect(modal).not.toContainText('trong sân');
  response = () => ({ replacement: 'vàng' });
  await button(modal, 'Thử lại').click();
  await expect(modal.locator('.ga-compare-text')).toHaveText(['xanh', 'vàng']);
  await button(modal, 'Áp dụng').click();
  await expect(input).toHaveValue('Giỏ lá vàng trong sân');
  await input.evaluate((el) => el.setSelectionRange(0, 0));
  await ai.click();
  await expect(modal).toContainText('cả ô');
  await page.setViewportSize({ width: 390, height: 844 });
  response = () => ({ replacement: 'Giỏ lá tím trong sân' });
  await modal.getByRole('textbox').fill('Đổi màu');
  await button(modal, 'Tạo gợi ý').click();
  await expect(modal.locator('.ga-compare-text')).toHaveText(['Giỏ lá vàng trong sân', 'Giỏ lá tím trong sân']);
  expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await button(modal, 'Bỏ').click();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(input).toHaveValue('Giỏ lá vàng trong sân');
});
test('AI-D4 giữ tất cả cho hoạt động cả tuần, bảo vệ ngày sửa riêng', async ({ page }) => {
  await openDay(page);
  const shared = page.getByRole('textbox', { name: /Hoạt động góc – chuẩn bị/ });
  const tab = (name) => page.getByRole('tab', { name }).click();
  await tab(/Thứ 3/);
  await shared.fill('Ngày sửa riêng');
  await tab(/Thứ 2/);
  response = () => lesson('cam');
  const modal = await compose(page, 'Hoạt động góc');
  await expect(modal).toContainText('Áp dụng cả tuần');
  await button(modal, /Giữ tất cả/).click();
  await expect(shared).toHaveValue('Giỏ lá cam');
  await tab(/Thứ 3/);
  await expect(shared).toHaveValue('Ngày sửa riêng');
  await tab(/Thứ 4/);
  await expect(shared).toHaveValue('Giỏ lá cam');
  expect(prompts.length).toBe(1);
  await page.keyboard.press('Control+s');
  await expect
    .poll(async () => (await savedDay()).days.slice(0, 3).map((d) => d.sections.goc.prep))
    .toEqual(['Giỏ lá cam', 'Ngày sửa riêng', 'Giỏ lá cam']);
});

const themeDoc = async () => (await getDocs()).classThemePlans.find((x) => x.id === 'tp_6_39');
async function openTheme(page) {
  const semester = (await getDocs()).semesterPackages.find((x) => x.id === 'sp_6_66_2');
  if (semester.status === 'APPROVED') {
    const r = await api(t, 'POST', docs + '/semester/' + semester.id + '/actions', {
      body: { action: 'revise', note: '' },
      headers: { 'Idempotency-Key': newSession(), 'X-Class-Doc-Version': String(semester.version) },
    });
    expect(r.status, r.desc).toBe(200);
  }
  await page.waitForLoadState('networkidle');
  await spaGo(page, '/education/class/6/themes/39');
  await clickAction(page, /^(Chỉnh sửa|Soạn)$/);
  return page
    .locator('.ga-theme-goals-table tbody tr')
    .filter({ has: page.locator('.ga-sug') })
    .filter({ has: button(page, /Viết lại dòng/) })
    .first();
}
test('AI-C1 so sánh dòng thay, gỡ thẻ, mở lại, bỏ và khôi phục', async ({ page }) => {
  const row = await openTheme(page);
  const original = await row.getByRole('textbox', { name: /Nội dung/ }).inputValue();
  const name = await row.locator('.ga-sug__text').first().innerText();
  await button(row, /Viết lại dòng/).click();
  const modal = dialog(page);
  await modal.getByRole('textbox').fill('Phân loại lá');
  response = (p) => ({
    matches: [],
    written: JSON.parse(p).goals.map((g) => ({
      goalId: g.goalId,
      text: 'Phân loại lá theo hình dạng và màu sắc.',
      from: g.text,
    })),
  });
  await button(modal, 'Tạo nội dung').click();
  await expect(modal).toContainText('Đối chiếu gợi ý AI');
  await expect(modal).toContainText('Hoạt động sẽ bị gỡ');
  await expect(modal.locator('.ga-compare-side:first-child').filter({ hasText: name }).first()).toBeVisible();
  await button(modal, 'Về bảng').click();
  await button(page, 'Đối chiếu gợi ý AI').click();
  await button(modal, /Bỏ gợi ý AI/).click();
  await expect(row.getByRole('textbox', { name: /Nội dung/ })).toHaveValue(original);
  await expect(row).toContainText(name);
  await expect(button(page, 'Đối chiếu gợi ý AI')).toHaveCount(0);
});
test('AI-C2 thẻ thêm mới, thay nháp, bỏ tất cả, lưu thẻ đang chờ', async ({ page }) => {
  const row = await openTheme(page);
  const modal = dialog(page);
  const ask = async (name) => {
    await button(row, /Gợi ý hoạt động bằng AI/).click();
    response = (p) => ({ items: [{ goalId: p.match(/- id ([^:]+):/)[1], slot: 'hoc', name, lines: [0], from: '' }] });
    await button(modal, 'Gợi ý hoạt động').click();
    await expect(modal.locator('.ga-compare-side:last-child').filter({ hasText: name })).toBeVisible();
  };
  await ask('QA tìm lá');
  await expect(modal.locator('.ga-compare-side:first-child').first()).toContainText('Nội dung cũ');
  await button(modal, 'Về bảng').click();
  await ask('QA xếp cây');
  await expect(modal).not.toContainText('QA tìm lá');
  await button(modal, 'Bỏ tất cả').click();
  await button(modal, 'Bỏ tất cả').click();
  await expect(row).not.toContainText('QA xếp cây');
  await ask('QA đếm lá');
  await button(modal, 'Về bảng').click();
  await page.keyboard.press('Control+s');
  await expect.poll(async () => (await themeDoc()).activities.some((c) => c.name === 'QA đếm lá')).toBe(true);
  await expect(button(page, 'Đối chiếu gợi ý AI')).toHaveCount(0);
});

test('AI-T1 phân biệt dấu sẵn có, chỉ thêm dấu đã chọn và đọc lại sau lưu', async ({ page }) => {
  const base = '/education-plans/goals';
  const read = async (id) => (await api(t, 'GET', base + '/' + id)).data;
  const plans = (await api(t, 'GET', base + '?planLevel=TEAM&size=100')).data.items;
  let team = plans.find((x) => x.status === 'DRAFT' && x.ageGroupId === 3 && x.permissions.canEdit);
  if (!team) {
    const source = await read(66);
    const r = await api(t, 'POST', base + '/66/versions', { headers: editHeaders(newSession(), source.revision) });
    expect(r.status, r.desc).toBe(201);
    team = r.data;
  }
  const before = await read(team.id);
  const themeId = before.themes[0].id;
  const contents = (plan) => plan.domains.flatMap((d) => d.rows.flatMap((r) => r.contents || []));
  const ticks = (plan) =>
    contents(plan)
      .flatMap((c) => c.themeIds.map((id) => c.text + '|' + id))
      .sort();
  const all = contents(before);
  const old = all.find((c) => c.themeIds.includes(themeId));
  const distinct = all
    .filter((c) => c.text.trim() && !c.themeIds.includes(themeId) && all.filter((x) => x.text === c.text).length === 1)
    .slice(0, 2);
  expect(old).toBeTruthy();
  expect(distinct).toHaveLength(2);
  await spaGo(page, '/education/goals/' + team.id + '/edit');
  await button(page, 'AI gom nội dung vào chủ đề').click();
  const modal = dialog(page);
  await modal.getByRole('textbox').first().fill('Gắn dấu thử nghiệm');
  response = (p) => ({
    matches: JSON.parse(p)
      .contents.filter((c) => [old, ...distinct].some((x) => x.id === c.contentId))
      .map((c) => ({ themeId, contentId: c.contentId, from: 'Gắn dấu thử nghiệm' })),
  });
  await page.getByTestId('ai-theme-content-ask').click();
  await expect(modal.locator('.ga-compare-side:first-child').filter({ hasText: old.text }).first()).toBeVisible();
  await modal.getByLabel('Chọn tất cả dấu AI đề xuất').uncheck();
  await expect(page.getByTestId('ai-theme-content-apply')).toBeDisabled();
  await modal.locator('li').filter({ hasText: distinct[0].text }).getByRole('checkbox').check();
  await expect(page.getByTestId('ai-theme-content-apply')).toContainText('1 tick');
  await page.getByTestId('ai-theme-content-apply').click();
  await expect(modal).toHaveCount(0);
  expect(ticks(await read(team.id))).toEqual(ticks(before));
  await page.keyboard.press('Control+s');
  await expect.poll(async () => ticks(await read(team.id)).length).toBe(ticks(before).length + 1);
  expect(ticks(await read(team.id))).toEqual([...ticks(before), distinct[0].text + '|' + themeId].sort());
});

test('AI-D5 nhiều hoạt động, giữ lựa chọn của nhóm khác khi viết lại', async ({ page }) => {
  await openDay(page);
  const modal = dialog(page);
  await button(page, 'AI soạn giáo án').click();
  for (const option of await modal.locator('.ga-day-ai__option').all()) {
    const checkbox = option.getByRole('checkbox');
    if (await checkbox.isEnabled()) await checkbox.setChecked(/Hoạt động (học|góc)/.test(await option.locator('strong').innerText()));
  }
  response = () => lesson('tím');
  await button(modal, 'Soạn 2 hoạt động').click();
  const groups = modal.locator('.ga-day-ai__group');
  await expect(groups).toHaveCount(2);
  const corners = groups.filter({ hasText: 'Hoạt động góc' });
  const selected = corners.locator('.ga-day-ai__change').filter({ hasText: 'Chuẩn bị' }).getByRole('checkbox');
  await selected.uncheck();
  response = () => lesson('nâu');
  await button(modal, 'Viết lại Hoạt động học').click();
  const retry = modal.getByRole('group', { name: 'Viết lại Hoạt động học', exact: true });
  await retry.getByRole('textbox').fill('Thêm trò chơi phân loại lá');
  await expect(corners.getByRole('textbox')).toHaveCount(0);
  await button(retry, 'Viết lại bằng AI').click();
  await expect(groups.filter({ hasText: 'Hoạt động học' })).toContainText('nâu');
  await expect(selected).not.toBeChecked();
  await expect(corners).toContainText('tím');
  expect(prompts).toHaveLength(3);
  expect(prompts[2]).toContain('Thêm trò chơi phân loại lá');
  await button(modal, /Giữ phần đã chọn/).click();
  await expect(prep(page)).toHaveValue('Giỏ lá nâu');
  await expect(page.getByRole('textbox', { name: /Hoạt động góc – chuẩn bị/ })).not.toHaveValue('Giỏ lá tím');
});

test('AI-D7 nhóm cô trước trẻ và giữ đúng ô khi bỏ bước 2 của trẻ', async ({ page }) => {
  await openDay(page);
  const field = (name) => page.getByRole('textbox', { name: '1. Hoạt động học – ' + name, exact: true });
  for (let i = 2; i <= 3; i++) {
    if (!(await field('tên bước ' + i).count())) await field('tên bước mới').fill('Bước cũ ' + i);
  }
  await field('hoạt động của trẻ dòng 2').fill('Trẻ giữ nguyên');
  response = () => ({
    ...lesson('cam'),
    rows: [1, 2, 3].map((i) => ({ title: 'Tên mới ' + i, teacher: 'Cô làm mẫu ' + i, child: 'Trẻ thực hành ' + i })),
  });
  const modal = await compose(page, 'Hoạt động học');
  await expect(modal.locator('.ga-day-ai__heading')).toHaveText(['Tên các bước', 'Hoạt động của cô', 'Hoạt động của trẻ']);
  for (const [group, text] of [['Hoạt động của cô', 'Cô làm mẫu'], ['Hoạt động của trẻ', 'Trẻ thực hành']]) {
    const list = modal.getByRole('group', { name: group, exact: true });
    await expect(list.locator('.ga-compare-side:last-child .ga-compare-text')).toHaveText([1, 2, 3].map((i) => text + ' ' + i));
  }
  await modal.getByRole('checkbox', { name: 'Bước 2 · Hoạt động của trẻ', exact: true }).uncheck();
  await button(modal, /Giữ phần đã chọn/).click();
  for (const i of [1, 2, 3]) {
    await expect(field('hoạt động của cô dòng ' + i)).toHaveValue('Cô làm mẫu ' + i);
    await expect(field('hoạt động của trẻ dòng ' + i)).toHaveValue(i === 2 ? 'Trẻ giữ nguyên' : 'Trẻ thực hành ' + i);
  }
});

test('AI-D6 bỏ qua phản hồi sau Hủy, chặn áp dụng khi không đổi', async ({ page }) => {
  await openDay(page);
  await prep(page).fill('Đồ dùng cũ');
  await button(page, /Sửa bằng AI – .*Hoạt động học – chuẩn bị/).click();
  const modal = dialog(page);
  const held = Promise.withResolvers();
  response = () => held.promise;
  const received = page.waitForResponse((r) => r.url().endsWith('/ai/lesson-edit'));
  await button(modal, 'Tạo gợi ý').click();
  try {
    await expect.poll(() => prompts.length).toBe(1);
    await button(page.locator('.ai-veil'), 'Hủy').click();
  } finally {
    held.resolve({ replacement: 'Phản hồi muộn' });
  }
  await received;
  await expect(button(modal, 'Tạo gợi ý')).toBeEnabled();
  await expect(modal).not.toContainText('Phản hồi muộn');
  response = () => ({ replacement: 'Đồ dùng cũ' });
  await button(modal, 'Tạo gợi ý').click();
  await expect(modal.locator('.ga-compare-text')).toHaveText(['Đồ dùng cũ', 'Đồ dùng cũ']);
  await expect(button(modal, 'Áp dụng')).toBeDisabled();
  await button(modal, 'Bỏ').click();
  await expect(prep(page)).toHaveValue('Đồ dùng cũ');
});

test('AI-C3 chọn giữ từng thẻ và giữ tất cả gợi ý còn lại', async ({ page }) => {
  await openTheme(page);
  const modal = dialog(page);
  const table = page.locator('.ga-theme-goals-table');
  const names = ['QA xem lá', 'QA tìm hoa', 'QA tìm hạt'];
  for (const [i, name] of names.entries()) {
    await button(table, /Gợi ý hoạt động bằng AI cho .*, dòng/)
      .nth(i)
      .click();
    response = (p) => ({ items: [{ goalId: p.match(/- id ([^:]+):/)[1], slot: 'hoc', name, lines: [0], from: '' }] });
    await button(modal, 'Gợi ý hoạt động').click();
    await expect(modal.locator('.ga-compare-side:last-child')).toHaveCount(i + 1);
    if (i < names.length - 1) await button(modal, 'Về bảng').click();
  }
  await button(modal, /Giữ gợi ý AI.*QA xem lá/).click();
  await button(modal, /Bỏ gợi ý AI.*QA tìm hoa/).click();
  await expect(modal.locator('.ga-compare-side:last-child')).toHaveCount(1);
  await button(modal, 'Giữ tất cả').click();
  await expect(table).toContainText('QA xem lá');
  await expect(table).not.toContainText('QA tìm hoa');
  await expect(table).toContainText('QA tìm hạt');
  await expect(button(page, 'Đối chiếu gợi ý AI')).toHaveCount(0);
});
