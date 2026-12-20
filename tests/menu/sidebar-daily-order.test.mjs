import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getMenuForRole } from '@/layouts/menuConfig';
import { ROLES } from '@/models/User';
import { alignCrumbs, menuEntryFor } from '@/utils/menuBreadcrumb';

// Sidebar theo việc hằng ngày (docs/plans/active/2026-12-08-sidebar-theo-viec-hang-ngay.md)
const menuOf = (role, extra = {}) => getMenuForRole(role, { id: 'u', role, ...extra });
const sectionsOf = (menu) =>
  menu.reduce((acc, entry) => (acc.at(-1) === (entry.section || 'Menu') ? acc : [...acc, entry.section || 'Menu']), []);
const topKeys = (menu, section) => menu.filter((entry) => entry.section === section && !entry.children).map((entry) => entry.key);
const childKeys = (menu) => menu.flatMap((entry) => (entry.children || []).map((child) => child.key));
const pathsOf = (menu) => menu.flatMap((entry) => (entry.children ? entry.children.map((child) => child.to) : [entry.to]));
const CLASS_DAILY = ['attendance', 'assessDaily', 'pickup'];

test('giáo viên, tổ trưởng: ba việc hằng ngày là link cấp 1 có biểu tượng, không lặp lại trong nhóm', () => {
  for (const role of [ROLES.TEACHER, ROLES.TEAM_LEADER]) {
    const menu = menuOf(role);
    const daily = topKeys(menu, 'Hằng ngày');
    assert.deepEqual(daily.slice(-3), CLASS_DAILY, role);
    // Kế hoạch ngày ở lại trong nhóm Kế hoạch giáo dục, sau Kế hoạch chủ đề (Tiền giữ 10/12/2026)
    assert.ok(childKeys(menu).indexOf('eduDayPlans') === childKeys(menu).indexOf('eduThemePlans') + 1, `${role}: Kế hoạch ngày trong nhóm`);
    for (const key of CLASS_DAILY) {
      assert.ok(menu.find((entry) => entry.key === key).icon, `${role}: ${key} có biểu tượng`);
      assert.ok(!childKeys(menu).includes(key), `${role}: ${key} không lặp trong nhóm`);
    }
    assert.deepEqual(sectionsOf(menu), ['Hằng ngày', 'Lớp của tôi'], role);
  }
  assert.deepEqual(topKeys(menuOf(ROLES.TEAM_LEADER), 'Hằng ngày').slice(0, 3), ['home', 'approvals', 'notifications']);
});

test('HT, PHT: Tổng hợp điểm danh lên khu Hằng ngày; Cấu hình trường ở khu Thiết lập cuối menu', () => {
  for (const role of [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL]) {
    const menu = menuOf(role);
    assert.ok(topKeys(menu, 'Hằng ngày').includes('attendanceSummary'), role);
    assert.ok(!childKeys(menu).includes('attendanceSummary'), role);
    assert.equal(sectionsOf(menu).at(-1), 'Thiết lập', role);
    assert.equal(menu.at(-1).key, 'school', role);
    assert.ok(
      menu
        .at(-1)
        .children.map((child) => child.key)
        .includes('notificationSettings'),
      role,
    );
  }
  assert.deepEqual(sectionsOf(menuOf(ROLES.PRINCIPAL)), ['Hằng ngày', 'Chuyên môn', 'Bán trú', 'Thiết lập']);
  const school = menuOf(ROLES.PRINCIPAL)
    .at(-1)
    .children.map((child) => child.key);
  assert.deepEqual(school.slice(-2), ['notificationSettings', 'eduSettings']);
  const edu = menuOf(ROLES.PRINCIPAL).find((entry) => entry.key === 'education');
  // Thứ tự theo luồng soạn của nhánh (Tiền giữ 10/12/2026): năm học → tổ → chủ đề nhánh → chủ đề → ngày → duyệt
  assert.deepEqual(
    edu.children.map((child) => child.key),
    ['eduSchoolYear', 'eduGoals', 'eduBranch', 'eduThemePlans', 'eduDayPlans', 'eduPlanReviews', 'eduOverdue', 'eduCurriculum'],
  );
});

test('PHT: khu Bán trú đứng trước Chuyên môn khi phụ trách bán trú (AUTH-20, EDU-108)', () => {
  const order = (extra) => sectionsOf(menuOf(ROLES.VICE_PRINCIPAL, { campusId: 'c1', ...extra })).slice(1, 3);
  const BOARDING_FIRST = ['Bán trú', 'Chuyên môn'];
  const ACADEMIC_FIRST = ['Chuyên môn', 'Bán trú'];
  // Đăng nhập BE: mảng phụ trách suy từ mã quyền
  // PHT dinh dưỡng = được giao đủ 5 việc bán trú, đã thu hồi chuyên môn (cùng quy tắc màn Phân công PHT)
  const meals = ['MENU_MANAGE', 'NUTRITION_MANAGE', 'MEAL_COUNT_CONFIRM', 'STOCK_MANAGE', 'FOOD_SAFETY_APPROVE'];
  assert.deepEqual(order({ bePermissions: [...meals, 'ATTENDANCE_VIEW'] }), BOARDING_FIRST);
  // Có lẻ NUTRITION_MANAGE chưa phải được giao dinh dưỡng
  assert.deepEqual(order({ bePermissions: ['NUTRITION_MANAGE', 'ATTENDANCE_VIEW'] }), ACADEMIC_FIRST);
  assert.deepEqual(order({ bePermissions: ['EDU_ACADEMIC_DUTY', 'ATTENDANCE_VIEW'] }), ACADEMIC_FIRST);
  assert.deepEqual(order({ bePermissions: ['NUTRITION_MANAGE', 'EDU_ACADEMIC_DUTY', 'ATTENDANCE_VIEW'] }), ACADEMIC_FIRST);
  assert.deepEqual(order({ bePermissions: ['ATTENDANCE_VIEW'] }), ACADEMIC_FIRST);
  // Bản mock: PHT giữ dịch vụ bán trú chung (mảng Thực đơn được sửa toàn trường)
  assert.deepEqual(order({ areas: { menu: 'FULL' } }), BOARDING_FIRST);
  assert.deepEqual(order({ areas: { menu: 'VIEW_FULL' } }), ACADEMIC_FIRST);
  assert.deepEqual(sectionsOf(getMenuForRole(ROLES.VICE_PRINCIPAL)).slice(1, 3), ACADEMIC_FIRST, 'không có người dùng');
});

test('link cấp 1 bị ẩn như mục con khi BE thu hồi quyền hoặc màn chưa mở', () => {
  const teacher = (bePermissions) => menuOf(ROLES.TEACHER, { bePermissions });
  const full = teacher(['ATTENDANCE_RECORD', 'ATTENDANCE_VIEW', 'PICKUP_RECORD', 'ASSESSMENT_VIEW']);
  for (const key of CLASS_DAILY)
    assert.ok(
      full.some((entry) => entry.key === key),
      key,
    );
  const none = teacher([]);
  for (const key of ['attendance', 'assessDaily', 'pickup']) assert.ok(!none.some((entry) => entry.key === key), key);
  assert.ok(childKeys(none).includes('eduDayPlans'), 'Kế hoạch ngày không gắn mã quyền riêng');
  const vp = menuOf(ROLES.VICE_PRINCIPAL, { campusId: 'c1', bePermissions: [] });
  assert.ok(!vp.some((entry) => entry.key === 'attendanceSummary'));
  const hidden = getMenuForRole(ROLES.TEACHER, { role: ROLES.TEACHER }, ['pickup']);
  assert.ok(!hidden.some((entry) => entry.key === 'pickup'), 'hiddenItems áp cho link cấp 1');
});

test('không còn nhóm Hệ thống; Hồ sơ, Đổi mật khẩu ở menu tài khoản', () => {
  for (const role of Object.values(ROLES)) {
    const menu = menuOf(role);
    assert.ok(!menu.some((entry) => entry.key === 'system'), role);
    assert.ok(!pathsOf(menu).some((to) => to.startsWith('/account/')), role);
  }
  const userMenu = readFileSync('src/layouts/UserMenu.jsx', 'utf8');
  assert.match(userMenu, /navigate\('\/account\/profile'\)/);
  assert.match(userMenu, /navigate\('\/account\/password'\)/);
});

test('không mất màn nào: mỗi vai trò giữ đúng tập đường dẫn như trước (trừ Hồ sơ, Đổi mật khẩu), khu Bán trú liền khối', () => {
  const BEFORE = {
    [ROLES.TEACHER]: [
      '/',
      '/assessment/children',
      '/assessment/class-ratings',
      '/assessment/daily',
      '/assessment/quality-report',
      '/assessment/rewards',
      '/assessment/semester',
      '/assessment/themes',
      '/assessment/tickets',
      '/assessment/weekly-comments',
      '/assessment/year-end',
      '/attendance',
      '/attendance/leave-requests',
      '/attendance/summary',
      '/children',
      '/children/health-checks',
      '/children/health-trends',
      '/children/new-year-class',
      '/education/branches',
      '/education/curriculum-sources',
      '/education/day-plans',
      '/education/goals',
      '/education/resources',
      '/education/school-year-plans',
      '/education/theme-plans',
      '/notifications',
      '/pickup',
    ],
    [ROLES.TEAM_LEADER]: [
      '/',
      '/approvals',
      '/assessment/children',
      '/assessment/class-ratings',
      '/assessment/daily',
      '/assessment/quality-report',
      '/assessment/rewards',
      '/assessment/semester',
      '/assessment/themes',
      '/assessment/tickets',
      '/assessment/weekly-comments',
      '/assessment/year-end',
      '/attendance',
      '/attendance/leave-requests',
      '/attendance/summary',
      '/children',
      '/children/health-checks',
      '/children/health-trends',
      '/children/new-year-class',
      '/education/branches',
      '/education/curriculum-sources',
      '/education/day-plans',
      '/education/goals',
      '/education/plan-reviews',
      '/education/resources',
      '/education/school-year-plans',
      '/education/theme-plans',
      '/notifications',
      '/pickup',
    ],
    [ROLES.KITCHEN_STAFF]: ['/', '/notifications'],
    [ROLES.ADMIN]: ['/school/staff'],
  };
  for (const [role, expected] of Object.entries(BEFORE)) {
    const paths = pathsOf(menuOf(role));
    assert.deepEqual([...paths].sort(), expected, role);
  }
  const LEAD_SIZE = { [ROLES.PRINCIPAL]: 65, [ROLES.VICE_PRINCIPAL]: 59 };
  for (const [role, size] of Object.entries(LEAD_SIZE)) {
    const menu = menuOf(role);
    const paths = pathsOf(menu);
    assert.equal(new Set(paths).size, paths.length, `${role}: không trùng mục`);
    assert.equal(paths.length, size, role);
    const boarding = menu.filter((entry) => entry.section === 'Bán trú');
    const start = menu.indexOf(boarding[0]);
    assert.deepEqual(menu.slice(start, start + boarding.length), boarding, `${role}: khu Bán trú liền khối`);
  }
});

test('breadcrumb theo menu thật: link cấp 1 không có tên nhóm, mục trong nhóm dùng tên mới', () => {
  const teacher = menuOf(ROLES.TEACHER);
  const pickup = teacher.find((entry) => entry.key === 'pickup');
  const top = alignCrumbs([{ label: 'Trang chủ', to: '/' }, { label: 'x' }], teacher, pickup.to);
  assert.deepEqual(
    top.map((crumb) => crumb.label),
    ['Trang chủ', pickup.label],
  );
  const day = alignCrumbs([{ label: 'Trang chủ', to: '/' }, { label: 'x' }], teacher, '/education/day-plans');
  assert.deepEqual(
    day.map((crumb) => crumb.label),
    ['Trang chủ', 'Kế hoạch giáo dục', 'Kế hoạch ngày'],
  );
  const theme = alignCrumbs([{ label: 'Trang chủ', to: '/' }, { label: 'x' }], teacher, '/education/theme-plans');
  assert.deepEqual(
    theme.map((crumb) => crumb.label),
    ['Trang chủ', 'Kế hoạch giáo dục', 'Kế hoạch chủ đề'],
  );
  const leave = alignCrumbs([{ label: 'Trang chủ', to: '/' }, { label: 'x' }], teacher, '/attendance/leave-requests');
  assert.deepEqual(
    leave.map((crumb) => crumb.label),
    ['Trang chủ', 'Điểm danh', 'Đơn nghỉ của phụ huynh'],
  );
});

test('Điểm danh & báo ăn (/attendance, exact) không sáng ở các màn con /attendance/*', () => {
  const teacher = menuOf(ROLES.TEACHER);
  const attendance = teacher.find((entry) => entry.key === 'attendance');
  assert.equal(attendance.exact, true);
  assert.equal(menuEntryFor(teacher, '/attendance/summary').item.key, 'attendanceSummary');
  assert.equal(menuEntryFor(teacher, '/attendance').item.key, 'attendance');
  // Sidebar truyền `exact` của link cấp 1 vào NavLink `end`
  assert.match(readFileSync('src/layouts/Sidebar.jsx', 'utf8'), /end=\{item\.to === '\/' \|\| !!item\.exact\}/);
});

test('EDU-81: Dạy học chọn Kế hoạch ngày ở sidebar và breadcrumb, giữ mục chủ đề cho trang tuần', () => {
  const menu = menuOf(ROLES.TEACHER);
  const theme = '/education/class/c1/themes/t1';
  for (const path of [theme + '/teach', theme + '/teach/']) {
    assert.equal(menuEntryFor(menu, path).item.key, 'eduDayPlans');
    const crumbs = alignCrumbs([{ label: 'Trang chủ', to: '/' }, { label: 'Dạy học ngày 23/12/2026' }], menu, path);
    assert.deepEqual(crumbs.map((c) => c.label), ['Trang chủ', 'Kế hoạch giáo dục', 'Kế hoạch ngày', 'Dạy học ngày 23/12/2026']);
    assert.equal(crumbs[2].to, '/education/day-plans');
  }
  for (const path of [theme, '/education/class/c1/weeks/2026-12-21']) {
    assert.equal(menuEntryFor(menu, path).item.key, 'eduThemePlans');
  }
});
