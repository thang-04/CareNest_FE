import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getMenuForRole } from '@/layouts/menuConfig';
import { ROLES } from '@/models/User';
import { DEMO_DEFAULT_ROLES, PERMISSIONS } from '@/models/bePermissions';
import { canOpenPermissionRoute } from '@/utils/bePermissions';

// Route và menu phải khớp nhau theo vai trò: mục menu mở được trang, trang danh sách mở được thì có trong menu.
// Trang chi tiết/tạo mới (có :param, /new, /edit) vào bằng link trong trang nên không bắt buộc có menu.
const { PRINCIPAL, VICE_PRINCIPAL, TEAM_LEADER, TEACHER, KITCHEN_STAFF, ADMIN } = ROLES;
const ROLE_GROUPS = {
  LEADERS: [PRINCIPAL, VICE_PRINCIPAL],
  CLASS_STAFF: [TEACHER, TEAM_LEADER],
  EDU_VP_TL: [VICE_PRINCIPAL, TEAM_LEADER],
  EDU_ALL: [VICE_PRINCIPAL, TEAM_LEADER, TEACHER],
  EDU_VIEW: [PRINCIPAL, VICE_PRINCIPAL, TEAM_LEADER, TEACHER],
  CATALOG_READERS: [PRINCIPAL, VICE_PRINCIPAL],
  CATALOG_EDITORS: [PRINCIPAL, VICE_PRINCIPAL],
  STOCK_RECEIPT_ROLES: [PRINCIPAL, VICE_PRINCIPAL],
};

const rolesOf = (expr) => {
  if (ROLE_GROUPS[expr]) return ROLE_GROUPS[expr];
  return [...expr.matchAll(/\.\.\.([A-Z_]+)|(?:R|ROLES)\.([A-Z_]+)/g)].flatMap(([, group, role]) => {
    if (role) return [role];
    assert.ok(ROLE_GROUPS[group], `nhóm vai trò chưa khai báo trong test: ${group}`);
    return ROLE_GROUPS[group];
  });
};

/** Đọc AppRoutes.jsx → Map(đường dẫn đầy đủ → { kind: 'roles' | 'custom' | 'open', roles }). */
const readRoutes = () => {
  const src = readFileSync('src/routes/AppRoutes.jsx', 'utf8');
  const body = src.slice(src.indexOf('export function AppRoutes'));
  const marks = [...body.matchAll(/<Route\b|<\/Route>/g)].map((m) => m.index);
  const stack = [];
  const routes = new Map();
  marks.forEach((at, i) => {
    const chunk = body.slice(at, marks[i + 1] ?? body.length);
    if (chunk.startsWith('</Route>')) return void stack.pop();
    // Khung có thể bọc guard (vd edu(EDU_VIEW, <EducationPlanLayout />)): trang con vẫn tự khai báo quyền riêng
    const container = chunk.match(/^<Route(?:\s+path="([^"]*)")?(?:\s+element=\{(?:\w+\([^<]*)?<\w+\s*\/>\)?\})?\s*>/);
    if (container) return void stack.push(container[1] || '');
    const leaf = chunk.match(/^<Route\s+(?:path="([^"]+)"|index)/);
    if (!leaf) return;
    const path = `/${[...stack, leaf[1] || ''].filter(Boolean).join('/')}`;
    const guard = chunk.match(/\b(only|edu|permit|classPermit)\(\s*(\[[^\]]*\]|[A-Z_]+)/);
    let rule = { kind: 'open' };
    if (guard?.[1] === 'permit') {
      const codes = [...guard[2].matchAll(/PERMISSIONS\.([A-Z_]+)/g)].map(([, code]) => code);
      rule = { kind: 'roles', roles: codes.flatMap((code) => DEMO_DEFAULT_ROLES[code] || []) };
    } else if (guard?.[1] === 'classPermit') {
      // Màn theo lớp: mã quyền như permit nhưng chỉ GV, tổ trưởng
      const codes = [...guard[2].matchAll(/PERMISSIONS\.([A-Z_]+)/g)].map(([, code]) => code);
      const roles = new Set(codes.flatMap((code) => DEMO_DEFAULT_ROLES[code] || []));
      rule = { kind: 'roles', roles: ROLE_GROUPS.CLASS_STAFF.filter((role) => roles.has(role)) };
    } else if (guard) rule = { kind: 'roles', roles: rolesOf(guard[2]) };
    else if (/\ballow=\{/.test(chunk)) rule = { kind: 'custom' };
    routes.set(path, rule);
  });
  return routes;
};

const ROUTES = readRoutes();
const menuPaths = (role) =>
  getMenuForRole(role, { id: 'u', role })
    .flatMap((entry) => (entry.children ? entry.children.map((child) => child.to) : [entry.to]))
    .filter(Boolean)
    .map((to) => to.split('?')[0]);
const allows = (rule, role) => rule.kind !== 'roles' || rule.roles.includes(role);

test('đọc được cây route: các trang chính có quyền đúng như khai báo', () => {
  assert.deepEqual(ROUTES.get('/school/classes'), { kind: 'roles', roles: [PRINCIPAL, VICE_PRINCIPAL] });
  assert.deepEqual(ROUTES.get('/school/teachers'), { kind: 'custom' });
  assert.deepEqual(ROUTES.get('/notifications'), { kind: 'open' });
  assert.ok(ROUTES.get('/attendance').roles.includes(TEACHER));
  // HT, PHT xem điểm danh, đánh giá qua màn tổng hợp: không mở màn làm việc theo lớp bằng URL
  assert.ok(!ROUTES.get('/attendance').roles.includes(PRINCIPAL));
  assert.ok(!ROUTES.get('/assessment/daily').roles.includes(VICE_PRINCIPAL));
  assert.ok(ROUTES.size > 150, `chỉ đọc được ${ROUTES.size} route`);
});

test('mọi mục menu của từng vai trò mở được trang (không 403, không thiếu route)', () => {
  for (const role of [PRINCIPAL, VICE_PRINCIPAL, TEAM_LEADER, TEACHER, KITCHEN_STAFF, ADMIN]) {
    for (const path of menuPaths(role)) {
      const rule = ROUTES.get(path);
      assert.ok(rule, `${role}: menu ${path} không có route`);
      assert.ok(allows(rule, role), `${role}: menu ${path} nhưng route chặn vai trò này`);
    }
  }
});

// Trang danh sách mở được nhưng cố ý không có menu: vào từ nút/link trong trang khác
const REACHED_BY_LINK = {
  '/education': 'trang gốc, tự chuyển tới mục kế hoạch đầu tiên',
  '/education/class': 'link cũ, tự chuyển tới kế hoạch lớp',
  '/assessment/daily/skills': 'mở từ Đánh giá hằng ngày',
  '/pickup/result': 'mở sau khi trả trẻ ở Đón trẻ',
};
const isListPage = (path) => !path.includes(':') && !/\/(new|edit)$/.test(path) && path !== '/';

test('GV, Tổ trưởng, Bếp, Admin: trang danh sách mở được thì có trong menu (không lộ trang qua URL)', () => {
  for (const role of [TEAM_LEADER, TEACHER, KITCHEN_STAFF, ADMIN]) {
    const menu = new Set(menuPaths(role));
    const leaked = [...ROUTES]
      .filter(([path, rule]) => rule.kind === 'roles' && rule.roles.includes(role) && isListPage(path))
      .map(([path]) => path)
      .filter((path) => !menu.has(path) && !REACHED_BY_LINK[path]);
    assert.deepEqual(leaked, [], `${role}: trang mở bằng URL nhưng không có trong menu`);
  }
});

test('route theo mã quyền: bản demo xét vai trò BE mặc định, đăng nhập BE xét quyền thật', () => {
  const { ASSESSMENT_VIEW, PICKUP_RECORD } = PERMISSIONS;
  for (const role of [KITCHEN_STAFF, ADMIN]) assert.equal(canOpenPermissionRoute({ role }, ASSESSMENT_VIEW), false, role);
  assert.equal(canOpenPermissionRoute({ role: PRINCIPAL }, PICKUP_RECORD), false);
  assert.equal(canOpenPermissionRoute({ role: TEAM_LEADER }, PICKUP_RECORD), true);
  assert.equal(canOpenPermissionRoute({ role: KITCHEN_STAFF, bePermissions: [ASSESSMENT_VIEW] }, ASSESSMENT_VIEW), true);
  assert.equal(canOpenPermissionRoute({ role: TEACHER, bePermissions: [] }, ASSESSMENT_VIEW), false);
  assert.equal(canOpenPermissionRoute(null, ASSESSMENT_VIEW), false);
});
