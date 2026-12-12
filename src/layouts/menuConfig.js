import {
  House,
  Baby,
  CalendarDots,
  ForkKnife,
  ChefHat,
  Carrot,
  Boxes,
  Bell,
  BookOpenText,
  ClipboardText,
  Star,
  ListChecks,
  CalendarCheck,
  ShieldCheck,
  UserCheck,
  ClipboardCheck,
  Backpack,
  BarChart3,
} from '@/components/ui/icons';
import { ROLES } from '@/models/User';
import { areaAccess, canOpenTeacherAssignment } from '@/utils/school-config/schoolConfigPermissions';
import { accountDutyTags, hasBePermission } from '@/utils/account/accountPermissions';
import { PERMISSIONS } from '@/models/account/permissionConstants';
import { USE_MOCK } from '@/config/env';
import { INTEGRATION_MODULES } from '@/config/integrationModules';
import { MEAL_COUNT_TITLE } from '@/models/attendance/attendanceConstants';

/*
 * Sidebar menu – single source of truth.
 * - Every entry is declared ONCE (label, route) in ITEMS / GROUPS, so a feature has the same name for every role.
 * - MENUS lists, per role, which entries it sees and in which khu (section): việc hằng ngày trên cùng,
 *   rồi nghiệp vụ, Bán trú, Thiết lập (plan docs/plans/active/2026-12-08-sidebar-theo-viec-hang-ngay.md).
 * Add a feature: add it to ITEMS, then put its key in the groups of the roles that use it.
 */

/** Top-level links. */
const LINKS = {
  home: {
    label: 'Trang chủ',
    icon: House,
    to: '/',
  },
  adminAccounts: {
    label: 'Tài khoản',
    icon: ShieldCheck,
    to: '/school/staff',
  },
  approvals: {
    label: 'Chờ duyệt',
    keywords: ['phê duyệt', 'duyệt'],
    icon: ListChecks,
    to: '/approvals',
  },
  // BE meal-management-permissions.md mục 1: "Bán trú hôm nay" là một trang, không có mục con
  boardingToday: {
    label: 'Bán trú hôm nay',
    keywords: ['bữa ăn', 'ăn trưa'],
    icon: CalendarCheck,
    to: '/boarding/today',
  },
};

/** Groups: same label + icon for every role. */
const GROUPS = {
  notifications: { label: 'Thông báo', icon: Bell },
  school: {
    label: 'Cấu hình trường',
    icon: CalendarDots,
  },
  children: {
    label: 'Quản lý trẻ',
    icon: Baby,
  },
  attendance: {
    label: 'Điểm danh',
    icon: ClipboardText,
  },
  education: {
    label: 'Kế hoạch giáo dục',
    icon: BookOpenText,
  },
  assessment: {
    label: 'Đánh giá trẻ',
    icon: Star,
  },
  // Nhóm bán trú theo việc của PHT dinh dưỡng (BE docs/business/flows/meal-management-permissions.md mục 1)
  nutrition: {
    label: 'Thực đơn & đặt hàng',
    icon: ForkKnife,
  },
  kitchenOps: {
    label: 'Vận hành bếp',
    icon: ChefHat,
  },
  stock: {
    label: 'Kho khô',
    icon: Boxes,
  },
  foodSafety: {
    label: 'An toàn thực phẩm',
    icon: ShieldCheck,
  },
  catalog: {
    label: 'Danh mục & thiết lập',
    icon: Carrot,
  },
};

// Không import demoSource ở đây: nó kéo mockDatabase (cần window) vào menu
const MENU_TEMPLATE_API = !USE_MOCK && INTEGRATION_MODULES['menu-template']?.source === 'api';

/** Sub-menu items. */
const ITEMS = {
  notifications: { label: 'Thông báo của tôi', to: '/notifications' },
  announcements: { label: 'Thông báo nhà trường', to: '/announcements' },
  // `also`: tạo/sửa/chi tiết lịch gửi nằm ở đường dẫn riêng nhưng vẫn thuộc mục này
  notificationSettings: { label: 'Cấu hình thông báo', to: '/notification-settings', also: ['/announcement-schedules/'] },
  schoolYears: {
    label: 'Năm học',
    to: '/school/years',
  },
  schoolPlacement: {
    label: 'Xếp lớp năm học mới',
    keywords: ['chia lớp', 'chuyển lớp', 'lên lớp'],
    to: '/school/placement',
  },
  schoolClasses: {
    label: 'Nhóm tuổi & lớp',
    to: '/school/classes',
  },
  schoolRooms: {
    label: 'Phòng ban',
    to: '/school/rooms',
  },
  schoolStaff: {
    label: 'Tài khoản nhân sự',
    keywords: ['user', 'người dùng', 'đăng nhập', 'mật khẩu'],
    to: '/school/staff',
  },
  schoolStaffView: {
    label: 'Nhân sự điểm trường',
    to: '/school/staff',
  },
  schoolCutoff: {
    label: 'Cấu hình thời gian',
    to: '/school/cutoff',
  },
  schoolCampuses: {
    label: 'Điểm trường',
    to: '/school/campuses',
  },
  schoolVps: {
    label: 'Phân công Phó hiệu trưởng',
    to: '/school/vice-principals',
  },
  schoolTeachers: {
    label: 'Phân công giáo viên',
    keywords: ['gán giáo viên', 'phụ trách lớp'],
    to: '/school/teachers',
  },
  schoolRoles: {
    label: 'Vai trò & quyền',
    keywords: ['phân quyền', 'permission'],
    to: '/school/roles',
  },
  childList: {
    label: 'Danh sách trẻ',
    keywords: ['học sinh', 'bé', 'hồ sơ trẻ'],
    to: '/children',
  },
  // CFG-YR-05: GV xem lớp, trẻ năm đang chuẩn bị (chỉ xem)
  childNewYearClass: {
    label: 'Lớp năm học mới',
    to: '/children/new-year-class',
  },
  childEnroll: {
    label: 'Tiếp nhận trẻ',
    keywords: ['nhập học', 'thêm trẻ'],
    to: '/children/new',
  },
  childPlacement: {
    label: 'Xếp lớp',
    keywords: ['chia lớp', 'chuyển lớp', 'lên lớp'],
    to: '/children/placement',
  },
  parentActivation: {
    label: 'Tài khoản phụ huynh',
    keywords: ['user', 'người dùng', 'đăng nhập', 'mật khẩu'],
    to: '/children/activation',
  },
  healthChecks: {
    label: 'Đợt khám, kỳ cân đo',
    to: '/children/health-checks',
  },
  healthTrends: {
    label: 'Xu hướng sức khỏe',
    to: '/children/health-trends',
  },
  growthReport: {
    label: 'Tổng hợp cân đo',
    keywords: ['cân nặng', 'chiều cao', 'bmi', 'suy dinh dưỡng'],
    to: '/children/growth-report',
  },
  attendance: {
    label: 'Điểm danh & báo ăn',
    keywords: ['có mặt', 'vắng', 'nghỉ', 'suất ăn'],
    to: '/attendance',
    // Chỉ sáng ở màn điểm danh, không sáng cùng các màn con /attendance/*
    exact: true,
  },
  attendanceSummary: {
    label: 'Tổng hợp điểm danh',
    keywords: ['báo cáo điểm danh', 'chuyên cần'],
    to: '/attendance/summary',
  },
  attendanceDayUnlocks: {
    label: 'Mở lại điểm danh',
    to: '/attendance/day-unlocks',
  },
  mealCount: {
    label: MEAL_COUNT_TITLE,
    to: '/attendance/meal-count',
  },
  dailyHealthOverview: {
    label: 'Sức khỏe trong ngày',
    keywords: ['ốm', 'sốt', 'khám'],
    to: '/attendance/health',
  },
  leaveRequests: {
    label: 'Đơn nghỉ của phụ huynh',
    to: '/attendance/leave-requests',
  },
  pickup: {
    label: 'Đón trẻ',
    to: '/pickup',
  },
  eduSchool: {
    label: 'Kế hoạch toàn trường',
    to: '/education/school',
  },
  eduSchoolYear: { label: 'Kế hoạch năm học', icon: BookOpenText, to: '/education/school-year-plans' },
  // Tên mục rút gọn: tên nhóm "Kế hoạch giáo dục" đã đứng trước trong breadcrumb; tiêu đề trang giữ tên đầy đủ
  eduGoals: {
    label: 'Kế hoạch tổ',
    keywords: ['giáo án', 'soạn bài', 'kế hoạch giáo dục'],
    to: '/education/goals',
  },
  eduBranch: {
    label: 'Chủ đề & chủ đề nhánh',
    to: '/education/branches',
  },
  eduThemePlans: {
    label: 'Kế hoạch chủ đề',
    keywords: ['giáo án', 'soạn bài', 'kế hoạch giáo dục'],
    to: '/education/theme-plans',
    also: ['/education/class/'],
  },
  eduDayPlans: {
    label: 'Kế hoạch ngày',
    keywords: ['giáo án', 'soạn bài', 'kế hoạch giáo dục'],
    to: '/education/day-plans',
  },
  // Spec 900 (EDU-88): kho học liệu dùng lại cho giáo án ngày
  eduResources: {
    label: 'Kho học liệu',
    to: '/education/resources',
  },
  eduPlanReviews: {
    label: 'Duyệt kế hoạch',
    keywords: ['phê duyệt', 'kế hoạch giáo dục'],
    to: '/education/plan-reviews',
  },
  eduOverdue: {
    label: 'Kế hoạch quá hạn',
    to: '/education/overdue',
  },
  eduSettings: {
    label: 'Cấu hình kế hoạch',
    to: '/education/settings',
  },
  eduCurriculum: {
    label: 'Nguồn chương trình của Bộ',
    to: '/education/curriculum-sources',
  },
  assessDaily: {
    label: 'Đánh giá hằng ngày',
    keywords: ['nhận xét', 'đánh giá trẻ'],
    to: '/assessment/daily',
  },
  assessOverview: {
    label: 'Tổng quan đánh giá lớp',
    to: '/assessment/overview',
  },
  assessQuality: {
    label: 'Chất lượng tháng',
    to: '/assessment/quality-report',
  },
  assessClassRatings: {
    label: 'Xếp loại nhóm lớp',
    to: '/assessment/class-ratings',
  },
  assessThemes: {
    label: 'Đánh giá cuối chủ đề',
    to: '/assessment/themes',
  },
  assessDayUnlocks: {
    label: 'Mở lại đánh giá',
    to: '/assessment/day-unlocks',
  },
  assessProfiles: {
    label: 'Hồ sơ phát triển',
    to: '/assessment/children',
  },
  assessProgress: {
    label: 'Tiến độ phát triển',
    to: '/assessment/children',
  },
  assessSemester: {
    label: 'Đánh giá học kỳ',
    keywords: ['nhận xét', 'đánh giá trẻ'],
    to: '/assessment/semester',
  },
  assessYearEnd: {
    label: 'Đánh giá cuối năm',
    keywords: ['nhận xét', 'đánh giá trẻ'],
    to: '/assessment/year-end',
  },
  assessTickets: {
    label: 'Phiếu bé ngoan',
    keywords: ['khen thưởng'],
    to: '/assessment/tickets',
  },
  assessWeeklyComments: {
    label: 'Nhận xét tuần',
    to: '/assessment/weekly-comments',
  },
  assessRewards: {
    label: 'Đề xuất khen thưởng',
    keywords: ['bé ngoan'],
    to: '/assessment/rewards',
  },
  nutritionSetup: {
    label: 'Định mức dinh dưỡng',
    to: '/menu/setup',
  },
  foods: {
    label: 'Thực phẩm',
    keywords: ['nguyên liệu'],
    to: '/menu/foods',
  },
  dishes: {
    label: 'Món ăn',
    keywords: ['công thức', 'nguyên liệu'],
    to: '/menu/dishes',
  },
  menus: {
    label: 'Mẫu thực đơn',
    keywords: ['menu', 'khẩu phần'],
    // Bản nối BE: /menu/menus chuyển hướng sang /menu/templates ⇒ trỏ thẳng để mục sáng đúng và breadcrumb khớp
    to: MENU_TEMPLATE_API ? '/menu/templates' : '/menu/menus',
  },
  weeklyMenus: {
    label: 'Thực đơn tuần',
    keywords: ['menu', 'khẩu phần', 'lên thực đơn'],
    to: '/menu/weekly',
  },
  nutrition: {
    label: 'Cân đối khẩu phần',
    keywords: ['dinh dưỡng', 'calo', 'kcal', 'định mức'],
    to: '/menu/nutrition',
  },
  publishedMenu: {
    label: 'Bếp hôm nay',
    to: '/kitchen/published-menu',
  },
  mealPhotos: {
    label: 'Ảnh bữa ăn',
    to: '/kitchen/meal-photos',
  },
  stockReceipts: {
    label: 'Phiếu nhập',
    keywords: ['nhập hàng', 'nhận hàng', 'mua hàng', 'hóa đơn'],
    to: '/kitchen/stock-receipts',
  },
  stockHistory: {
    label: 'Lịch sử nhập/trừ',
    keywords: ['xuất kho', 'trừ kho', 'lịch sử kho'],
    to: '/kitchen/stock-history',
  },
  stockShortfalls: {
    label: 'Kho khô còn thiếu',
    to: '/kitchen/stock-shortfalls',
  },
  suppliers: {
    label: 'Nhà cung cấp',
    keywords: ['ncc', 'đối tác', 'bên giao'],
    to: '/menu/suppliers',
  },
  dryStock: {
    label: 'Tồn kho khô',
    keywords: ['tồn', 'hàng tồn'],
    to: '/kitchen/dry-stock',
  },
  freshReceipts: {
    label: 'Kiểm nhận hàng tươi',
    keywords: ['kiểm hàng', 'giao hàng', 'nhận thực phẩm'],
    to: '/kitchen/fresh-receipts',
  },
  inspections: {
    label: 'Kiểm thực ba bước',
    keywords: ['an toàn thực phẩm'],
    to: '/kitchen/inspections',
  },
  foodSamples: {
    label: 'Lưu mẫu thực phẩm',
    keywords: ['mẫu lưu', 'an toàn thực phẩm'],
    to: '/kitchen/food-samples',
  },
  forecast: {
    label: 'Bản dự trù',
    keywords: ['đặt hàng', 'mua thực phẩm'],
    to: '/kitchen/forecast',
  },
  dayMarket: {
    label: 'Đi chợ theo ngày',
    to: '/kitchen/market-day',
  },
};
const link = (key) => ({
  ...LINKS[key],
  key,
});
const group = (key, itemKeys) => ({
  ...GROUPS[key],
  key,
  children: itemKeys.map((k) => ({
    ...ITEMS[k],
    key: k,
  })),
});
// Mục con đưa ra làm link cấp 1 (việc hằng ngày): giữ key, route, `exact` của mục, thêm biểu tượng
const top = (key, icon, label) => ({ ...ITEMS[key], key, icon, ...(label ? { label } : {}) });
// Vai trò chỉ có một mục thông báo: bấm thẳng, không phải mở nhóm
const notificationLink = () => top('notifications', Bell, 'Thông báo');

// Khu trên sidebar: các mục liền nhau cùng `section` được Sidebar gom dưới một nhãn.
// Không còn nhóm "Hệ thống": Hồ sơ cá nhân, Đổi mật khẩu nằm ở menu tài khoản (UserMenu).
const DAILY_SECTION = 'Hằng ngày';
const CLASS_SECTION = 'Lớp của tôi';
const ACADEMIC_SECTION = 'Chuyên môn';
const BOARDING_SECTION = 'Bán trú';
const SETUP_SECTION = 'Thiết lập';
const inSection = (label, entries) => entries.map((entry) => ({ ...entry, section: label }));

// Việc hằng ngày của giáo viên, tổ trưởng
const CLASS_DAILY = () => [top('attendance', UserCheck), top('assessDaily', ClipboardCheck), top('pickup', Backpack)];
// Đánh giá theo kỳ: tuần → chủ đề → tháng → học kỳ → cuối năm, rồi khen thưởng, xếp loại, hồ sơ
const CLASS_ASSESSMENT = [
  'assessWeeklyComments',
  'assessTickets',
  'assessThemes',
  'assessQuality',
  'assessSemester',
  'assessYearEnd',
  'assessRewards',
  'assessClassRatings',
  'assessProfiles',
];
const LEAD_DAILY = () => [
  link('home'),
  link('approvals'),
  group('notifications', ['notifications', 'announcements']),
  top('attendanceSummary', BarChart3),
];
// Mục hay dùng đứng trước, mục cuối kỳ/cuối năm và "Mở lại" đứng sau
const leadAcademic = ({ overdue }) => [
  // Tiếp nhận trẻ, Xếp lớp như PHT trên mọi điểm trường (user chốt 2026-10-27)
  group('children', ['childList', 'childEnroll', 'childPlacement', 'parentActivation', 'healthChecks', 'healthTrends', 'growthReport']),
  group('attendance', ['leaveRequests', 'dailyHealthOverview', 'attendanceDayUnlocks']),
  // Thứ tự các trang kế hoạch giáo dục theo luồng soạn: năm học → tổ → chủ đề nhánh → chủ đề → ngày → duyệt (Tiền giữ 10/12/2026)
  group('education', [
    'eduSchoolYear',
    'eduGoals',
    'eduBranch',
    'eduThemePlans',
    'eduDayPlans',
    'eduPlanReviews',
    ...(overdue ? ['eduOverdue'] : []),
    'eduCurriculum',
  ]),
  group('assessment', [
    'assessOverview',
    'assessWeeklyComments',
    'assessTickets',
    'assessThemes',
    'assessQuality',
    'assessSemester',
    'assessYearEnd',
    'assessRewards',
    'assessClassRatings',
    'assessProgress',
    'assessDayUnlocks',
  ]),
];
// Khu bán trú giữ cấu trúc theo BE meal-management-permissions.md mục 1: "Bán trú hôm nay" đứng đầu,
// rồi năm nhóm theo nhịp làm việc (tuần → trong ngày → hồ sơ ATTP → kho → thiết lập)
const boardingSection = () =>
  inSection(BOARDING_SECTION, [
    link('boardingToday'),
    group('nutrition', ['weeklyMenus', 'nutrition', 'forecast', 'menus']),
    group('kitchenOps', ['freshReceipts', 'mealCount', 'dayMarket', 'publishedMenu']),
    group('foodSafety', ['inspections', 'foodSamples', 'mealPhotos']),
    group('stock', ['dryStock', 'stockShortfalls', 'stockReceipts', 'stockHistory']),
    group('catalog', ['nutritionSetup', 'foods', 'dishes', 'suppliers']),
  ]);

// PHT phụ trách bán trú (AUTH-20: có NUTRITION_MANAGE, không có EDU_ACADEMIC_DUTY — EDU-108) thấy khu Bán trú trước Chuyên môn.
// Bản mock chưa có bePermissions: PHT giữ dịch vụ bán trú chung (mảng Thực đơn được sửa) là PHT bán trú.
const isBoardingVp = (user) => {
  if (!user) return false;
  if (!Array.isArray(user.bePermissions)) return areaAccess(user, 'menu').access === 'EDIT';
  const duties = accountDutyTags(user).map((duty) => duty.key);
  return duties.includes('nutrition') && !duties.includes('academic');
};

const MENUS = {
  [ROLES.PRINCIPAL]: () => [
    ...inSection(DAILY_SECTION, LEAD_DAILY()),
    ...inSection(ACADEMIC_SECTION, leadAcademic({ overdue: true })),
    ...boardingSection(),
    ...inSection(SETUP_SECTION, [
      group('school', [
        'schoolYears',
        'schoolPlacement',
        'schoolClasses',
        'schoolRooms',
        'schoolCutoff',
        'schoolCampuses',
        'schoolStaff',
        'schoolVps',
        'schoolRoles',
        'notificationSettings',
        'eduSettings',
      ]),
    ]),
  ],
  [ROLES.VICE_PRINCIPAL]: (user) => {
    const academic = inSection(ACADEMIC_SECTION, leadAcademic({ overdue: false }));
    const boarding = boardingSection();
    return [
      ...inSection(DAILY_SECTION, LEAD_DAILY()),
      ...(isBoardingVp(user) ? [...boarding, ...academic] : [...academic, ...boarding]),
      ...inSection(SETUP_SECTION, [
        group('school', [
          'schoolYears',
          'schoolPlacement',
          'schoolClasses',
          'schoolRooms',
          'schoolCampuses',
          'schoolTeachers',
          'schoolStaffView',
          'notificationSettings',
        ]),
      ]),
    ];
  },
  [ROLES.TEAM_LEADER]: () => [
    ...inSection(DAILY_SECTION, [link('home'), link('approvals'), notificationLink(), ...CLASS_DAILY()]),
    ...inSection(CLASS_SECTION, [
      // CFG-YR-05: tổ trưởng xem lớp năm mới của nhóm tuổi mình như GV
      group('children', ['childList', 'healthChecks', 'healthTrends', 'childNewYearClass']),
      group('attendance', ['attendanceSummary', 'leaveRequests']),
      group('education', [
        'eduSchoolYear',
        'eduGoals',
        'eduBranch',
        'eduThemePlans',
        'eduDayPlans',
        'eduResources',
        'eduPlanReviews',
        'eduCurriculum',
      ]),
      // Tổ trưởng không xem Tổng quan đánh giá lớp (chỉ HT, PHT — user chốt 09/12/2026)
      group('assessment', CLASS_ASSESSMENT),
    ]),
  ],
  [ROLES.TEACHER]: () => [
    ...inSection(DAILY_SECTION, [link('home'), notificationLink(), ...CLASS_DAILY()]),
    ...inSection(CLASS_SECTION, [
      group('children', ['childList', 'healthChecks', 'healthTrends', 'childNewYearClass']),
      group('attendance', ['attendanceSummary', 'leaveRequests']),
      group('education', ['eduSchoolYear', 'eduGoals', 'eduBranch', 'eduThemePlans', 'eduDayPlans', 'eduResources', 'eduCurriculum']),
      group('assessment', CLASS_ASSESSMENT),
    ]),
  ],
  // AUTH-21: bếp chỉ dùng App, Web không có màn bán trú cho bếp
  [ROLES.KITCHEN_STAFF]: () => inSection(DAILY_SECTION, [link('home'), notificationLink()]),
  // BUG-005: Admin quản trị kỹ thuật — chỉ màn tài khoản, không nghiệp vụ trẻ
  [ROLES.ADMIN]: () => [link('adminAccounts')],
};
const FALLBACK_MENU = () => inSection(DAILY_SECTION, [link('home'), notificationLink()]);

/** "Phân công giáo viên" follows the permission of the Role & Permission screen; every other item stays role-based. */
const withTeacherAssignment = (menu, user) => {
  const allowed = canOpenTeacherAssignment(user);
  const items = menu.map((e) =>
    e.children
      ? {
          ...e,
          children: e.children.filter((c) => c.key !== 'schoolTeachers'),
        }
      : e,
  );
  if (!allowed) return items;
  const entry = {
    ...ITEMS.schoolTeachers,
    key: 'schoolTeachers',
  };
  const school = items.find((e) => e.key === 'school');
  if (school)
    return items.map((e) => {
      if (e !== school) return e;
      // Đứng trước các mục cấu hình chung (Cấu hình thông báo, Cấu hình kế hoạch) ở cuối nhóm
      const at = e.children.findIndex((c) => c.key === 'notificationSettings');
      const children = at < 0 ? [...e.children, entry] : [...e.children.slice(0, at), entry, ...e.children.slice(at)];
      return { ...e, children };
    });
  // Vai trò không có nhóm Cấu hình trường (GV, TT được giao quyền): thêm nhóm ở khu Thiết lập, cuối menu
  return [...items, { ...GROUPS.school, key: 'school', section: SETUP_SECTION, children: [entry] }];
};

// Lọc theo key cho cả link cấp 1 (việc hằng ngày đưa ra ngoài nhóm) lẫn mục con; nhóm rỗng bị bỏ ở cuối getMenuForRole
const keepItems = (menu, keep) =>
  menu.filter((e) => e.children || keep(e.key)).map((e) => (e.children ? { ...e, children: e.children.filter((c) => keep(c.key)) } : e));

/** Mảng chưa được thêm cho Phó hiệu trưởng (Không có): ẩn nhóm / mục menu tương ứng. */
const AREA_GROUPS = {
  children: ['children'],
};
const AREA_ITEMS = {
  // Ẩn từng mục thực đơn, không ẩn cả nhóm: Bản dự trù cùng nhóm vẫn hiện như trước; NCC vẫn hiện để PHT lập phiếu nhập kho
  menu: ['weeklyMenus', 'nutrition', 'menus', 'foods', 'dishes', 'nutritionSetup'],
  rooms: ['schoolRooms'],
  staff: ['schoolStaffView'],
  yearPlacement: ['schoolPlacement'],
};
const withVpAreas = (menu, user) => {
  if (user?.role !== 'VICE_PRINCIPAL') return menu;
  const none = (area) => areaAccess(user, area).access === 'NONE';
  const hidden = Object.entries(AREA_GROUPS)
    .filter(([area]) => none(area))
    .flatMap(([, groups]) => groups);
  const hiddenItems = Object.entries(AREA_ITEMS)
    .filter(([area]) => none(area))
    .flatMap(([, items]) => items);
  // Mục tạo mới cần đúng quyền Thêm của mảng; người dùng BE theo mã quyền ở withBePermissions
  const kids = areaAccess(user, 'children').actions || {};
  if (!Array.isArray(user.bePermissions)) {
    if (!kids.create) hiddenItems.push('childEnroll');
    if (!kids.update) hiddenItems.push('childPlacement', 'parentActivation');
  }
  return keepItems(
    menu.filter((e) => !e.children || !hidden.includes(e.key)),
    (key) => !hiddenItems.includes(key),
  );
};

// Mục gắn với mã quyền BE thật: người dùng BE bị thu hồi quyền thì ẩn mục (BE vẫn chặn khi mở thẳng đường dẫn)
const ITEM_BE_PERMISSIONS = {
  parentActivation: [PERMISSIONS.PARENT_ACCOUNT_MANAGE],
  schoolPlacement: [PERMISSIONS.YEAR_PLACEMENT_MANAGE],
  childEnroll: [PERMISSIONS.CHILD_ENROLL],
  childPlacement: [PERMISSIONS.CHILD_PLACEMENT],
  schoolRoles: [PERMISSIONS.PERMISSION_MANAGE],
  attendance: [PERMISSIONS.ATTENDANCE_RECORD, PERMISSIONS.DAILY_HEALTH_RECORD],
  attendanceSummary: [PERMISSIONS.ATTENDANCE_VIEW],
  attendanceDayUnlocks: [PERMISSIONS.ATTENDANCE_UNLOCK],
  dailyHealthOverview: [PERMISSIONS.ATTENDANCE_VIEW],
  leaveRequests: [PERMISSIONS.ATTENDANCE_VIEW],
  pickup: [PERMISSIONS.PICKUP_RECORD],
  assessDaily: [PERMISSIONS.ASSESSMENT_VIEW],
  assessOverview: [PERMISSIONS.ASSESSMENT_VIEW],
  assessQuality: [PERMISSIONS.ASSESSMENT_VIEW],
  assessClassRatings: [PERMISSIONS.ASSESSMENT_VIEW],
  assessThemes: [PERMISSIONS.ASSESSMENT_VIEW],
  assessDayUnlocks: [PERMISSIONS.ASSESSMENT_UNLOCK],
  assessProfiles: [PERMISSIONS.ASSESSMENT_VIEW],
  assessProgress: [PERMISSIONS.ASSESSMENT_VIEW],
  assessSemester: [PERMISSIONS.ASSESSMENT_VIEW],
  assessYearEnd: [PERMISSIONS.ASSESSMENT_VIEW],
  assessTickets: [PERMISSIONS.ASSESSMENT_VIEW],
  assessWeeklyComments: [PERMISSIONS.ASSESSMENT_VIEW],
  assessRewards: [PERMISSIONS.ASSESSMENT_VIEW],
};
// Riêng PHT (NUT-02, AUTH-20): sổ suất ăn hiện khi có quyền xem điểm danh (chỉ xem) hoặc xác nhận số suất, như BE
const VP_ITEM_BE_PERMISSIONS = {
  mealCount: [PERMISSIONS.ATTENDANCE_VIEW, PERMISSIONS.MEAL_COUNT_CONFIRM],
};
const itemBePermissions = (key, user) =>
  ITEM_BE_PERMISSIONS[key] || (user.role === ROLES.VICE_PRINCIPAL ? VP_ITEM_BE_PERMISSIONS[key] : undefined);
const withBePermissions = (menu, user) =>
  !Array.isArray(user?.bePermissions)
    ? menu
    : keepItems(menu, (key) => !itemBePermissions(key, user) || hasBePermission(user, ...itemBePermissions(key, user)));
// Màn chỉ có khi nối BE (build mock không có route) ⇒ ẩn mục ở build demo
// Không import demoSource ở đây: nó kéo mockDatabase (cần window) vào menu
const KITCHEN_RECORDS_API = !USE_MOCK && INTEGRATION_MODULES['kitchen-records']?.source === 'api';
const API_ONLY_ITEMS = !KITCHEN_RECORDS_API ? ['mealPhotos'] : [];
const withApiOnlyItems = (menu) => (API_ONLY_ITEMS.length ? keepItems(menu, (key) => !API_ONLY_ITEMS.includes(key)) : menu);
// hiddenItems: mục cần ẩn theo dữ liệu tải sau (vd. "Duyệt kế hoạch" của Hiệu trưởng khi Hiệu trưởng không ký)
export const getMenuForRole = (role, user, hiddenItems = []) =>
  keepItems(
    withApiOnlyItems(withBePermissions(withVpAreas(withTeacherAssignment((MENUS[role] || FALLBACK_MENU)(user), user), user), user)),
    (key) => !hiddenItems.includes(key),
  ).filter((e) => !e.children || e.children.length > 0);
