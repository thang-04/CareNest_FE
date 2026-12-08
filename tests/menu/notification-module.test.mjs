import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { getMenuForRole } from '@/layouts/menuConfig';
import { activeSettingsTab, settingsTabsFor } from '@/pages/announcement/notificationSettingsTabs.mjs';
import { ROLES } from '@/models/User';
import { alignCrumbs, menuEntryFor } from '@/utils/menuBreadcrumb';

const personal = ['/notifications'];
const management = ['/announcements', '/notification-settings'];
// Ba danh sách cấu hình đã gộp vào /notification-settings; đường dẫn cũ chỉ còn là chuyển hướng, không còn là mục menu.
const retired = ['/announcement-templates', '/notification-rules', '/announcement-schedules'];

// Admin quản trị kỹ thuật chỉ có mục Tài khoản (BUG-005), không có Thông báo
const BUSINESS_ROLES = Object.values(ROLES).filter((role) => role !== ROLES.ADMIN);

test('Admin không có nhóm Thông báo nghiệp vụ', () => {
  assert.ok(!getMenuForRole(ROLES.ADMIN, { role: ROLES.ADMIN }).some((entry) => entry.key === 'notifications'));
});

// Một lối vào "Thông báo" cho mỗi vai trò: HT, PHT là nhóm (của tôi + nhà trường); vai trò chỉ có một mục thì bấm thẳng.
// Cấu hình thông báo dùng ít, nằm trong nhóm Cấu hình trường ở khu Thiết lập.
const pathsOf = (menu) => menu.flatMap((entry) => (entry.children ? entry.children.map((child) => child.to) : [entry.to]));
const isLeader = (role) => [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL].includes(role);

test('mọi role có đúng một lối vào Thông báo, các trang con giữ đúng quyền hiện có', () => {
  for (const role of BUSINESS_ROLES) {
    const menu = getMenuForRole(role, { role });
    const entries = menu.filter((entry) => entry.key === 'notifications');
    assert.equal(entries.length, 1, role);
    assert.equal(entries[0].label, 'Thông báo');
    if (isLeader(role)) {
      assert.deepEqual(
        entries[0].children.map((child) => child.to),
        ['/notifications', '/announcements'],
        role,
      );
      assert.equal(entries[0].children[0].label, 'Thông báo của tôi');
      const school = menu.find((entry) => entry.key === 'school');
      assert.ok(
        school.children.some((child) => child.to === '/notification-settings'),
        role,
      );
    } else {
      assert.equal(entries[0].to, '/notifications', role);
      assert.equal(entries[0].children, undefined, role);
    }
    const expected = isLeader(role) ? [...personal, ...management] : personal;
    const paths = pathsOf(menu);
    for (const path of [...personal, ...management, ...retired]) {
      assert.equal(paths.filter((value) => value === path).length, expected.includes(path) ? 1 : 0, `${role}: ${path}`);
    }
  }
});

test('lối vào Thông báo giữ mục cá nhân khi tài khoản BE không có quyền quản trị nghiệp vụ', () => {
  for (const role of BUSINESS_ROLES) {
    const paths = pathsOf(getMenuForRole(role, { role, bePermissions: [] }));
    assert.ok(paths.includes('/notifications'), role);
    if (!isLeader(role))
      assert.deepEqual(
        paths.filter((to) => [...personal, ...management].includes(to)),
        personal,
        role,
      );
  }
});

test('trang chi tiết, soạn, sửa chọn đúng mục con; Cấu hình thông báo thuộc nhóm Cấu hình trường', () => {
  const menu = getMenuForRole(ROLES.PRINCIPAL, { role: ROLES.PRINCIPAL });
  const cases = [
    ['/notifications/42', 'notifications', 'notifications'],
    ['/announcements/new', 'notifications', 'announcements'],
    ['/announcements/42/edit', 'notifications', 'announcements'],
    ['/notification-settings', 'school', 'notificationSettings'],
    ['/announcement-schedules/new', 'school', 'notificationSettings'],
    ['/announcement-schedules/42', 'school', 'notificationSettings'],
    ['/announcement-schedules/42/edit', 'school', 'notificationSettings'],
  ];
  for (const [path, groupKey, key] of cases) {
    const hit = menuEntryFor(menu, path);
    assert.equal(hit.group.key, groupKey, path);
    assert.equal(hit.item.key, key, path);
  }
  const crumbs = alignCrumbs(
    [{ label: 'Trang chủ', to: '/' }, { label: 'Thông báo nhà trường', to: '/announcements' }, { label: 'Sửa thông báo' }],
    menu,
    '/announcements/42/edit',
  );
  assert.deepEqual(
    crumbs.map((item) => item.label),
    ['Trang chủ', 'Thông báo', 'Thông báo nhà trường', 'Sửa thông báo'],
  );
  assert.equal(crumbs[2].to, '/announcements');
  const scheduleCrumbs = alignCrumbs(
    [
      { label: 'Trang chủ', to: '/' },
      { label: 'Cấu hình thông báo', to: '/notification-settings' },
      { label: 'Lịch gửi thông báo', to: '/notification-settings?tab=schedules' },
      { label: 'Sửa lịch gửi' },
    ],
    menu,
    '/announcement-schedules/42/edit',
  );
  assert.deepEqual(
    scheduleCrumbs.map((item) => item.label),
    ['Trang chủ', 'Cấu hình trường', 'Cấu hình thông báo', 'Lịch gửi thông báo', 'Sửa lịch gửi'],
  );
});

test('trang Cấu hình thông báo: Hiệu trưởng thấy 3 tab, Phó hiệu trưởng chỉ tab Mẫu, tab lạ rơi về tab đầu', () => {
  const keys = (role) => settingsTabsFor(role).map((tab) => tab.key);
  assert.deepEqual(keys(ROLES.PRINCIPAL), ['templates', 'rules', 'schedules']);
  assert.deepEqual(keys(ROLES.VICE_PRINCIPAL), ['templates']);
  assert.deepEqual(keys(ROLES.TEACHER), []);
  assert.equal(activeSettingsTab(ROLES.PRINCIPAL, 'schedules').key, 'schedules');
  assert.equal(activeSettingsTab(ROLES.PRINCIPAL, 'khong-co').key, 'templates');
  assert.equal(activeSettingsTab(ROLES.VICE_PRINCIPAL, 'schedules').key, 'templates');
  assert.equal(activeSettingsTab(ROLES.TEACHER, 'rules'), null);
});

test('route cũ của ba danh sách chuyển về đúng tab, trang tạo/sửa/chi tiết lịch gửi giữ route riêng', () => {
  const routes = readFileSync('src/routes/AppRoutes.jsx', 'utf8');
  assert.match(routes, /path="notification-settings" element=\{only\(LEADERS, <NotificationSettingsPage \/>\)\}/);
  assert.match(routes, /path="announcement-templates" element=\{<Navigate to="\/notification-settings" replace \/>\}/);
  assert.match(routes, /path="notification-rules" element=\{<Navigate to="\/notification-settings\?tab=rules" replace \/>\}/);
  assert.match(routes, /path="announcement-schedules" element=\{<Navigate to="\/notification-settings\?tab=schedules" replace \/>\}/);
  for (const path of ['announcement-schedules/new', 'announcement-schedules/:id', 'announcement-schedules/:id/edit']) {
    assert.match(routes, new RegExp(`path="${path}" element=\\{only\\(\\[R.PRINCIPAL\\]`));
  }
});
