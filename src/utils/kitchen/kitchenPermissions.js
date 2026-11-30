import { ROLES } from '@/models/User';
import { PERMISSIONS } from '@/models/bePermissions';
import { hasBePermission, inBePermissionScope } from '@/utils/bePermissions';

/*
 * Rights follow SRS 4.4 Permission Matrix (footnotes ¹ VP own campus, ⁵ Kitchen Staff own campus kitchen)
 * and the actors of UC 6.23–6.25, which the matrix does not list.
 * Used by the UI to hide actions and re-checked by the mock repository (403).
 */
const is = (user, ...roles) => !!user && roles.includes(user.role);

export const isKitchenStaff = (user) => is(user, ROLES.KITCHEN_STAFF);
export const isVicePrincipal = (user) => is(user, ROLES.VICE_PRINCIPAL);
export const isPrincipal = (user) => is(user, ROLES.PRINCIPAL);

/** Principal sees every campus; everybody else only the assigned campus. */
export const canAccessCampus = (user, campusId) => !!user && (isPrincipal(user) || user.campusId === campusId);

// Matrix rows "Menu – View" and "Meal count by class – View": Principal Full, VP ¹, Kitchen ⁵.
export const canViewPublishedMenu = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL, ROLES.KITCHEN_STAFF);
export const canViewMealCount = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL, ROLES.KITCHEN_STAFF);

// Dự trù & đi chợ theo tuần (S1): HT, PHT, Bếp xem; chỉ PHT của cơ sở sửa dự trù, gửi NCC, đánh dấu đã báo.
export const canViewForecast = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL, ROLES.KITCHEN_STAFF);
export const canEditForecast = (user, campusId) => (isVicePrincipal(user) || isPrincipal(user)) && canAccessCampus(user, campusId);

// Trang Quy trình bếp hôm nay, Sổ lưu mẫu: HT xem mọi cơ sở, PHT và Bếp xem cơ sở mình. Chỉ Bếp của cơ sở ghi lưu mẫu, hủy mẫu.
export const canViewKitchenDay = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL, ROLES.KITCHEN_STAFF);
export const canEditFoodSample = (user, campusId) => isKitchenStaff(user) && canAccessCampus(user, campusId);

// Kiểm thực ba bước M1–M3 (P-27): PHT của cơ sở (và HT) điền và ký; bếp ghi lưu mẫu trên App, không vào màn này.
export const canViewInspection = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL);
export const canFillInspection = (user, campusId) => (isVicePrincipal(user) || isPrincipal(user)) && canAccessCampus(user, campusId);

// Kiểm nhận hàng tươi (S5–S6): bếp cơ sở kiểm và gửi, PHT cơ sở xác nhận; HT xem.
export const canViewFreshReceipt = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL, ROLES.KITCHEN_STAFF);

// BA 01: chỉ HT quản lý danh mục NCC; PHT xem (read-only) và chọn NCC khi lập phiếu nhập.
export const canManageSuppliers = (user) => isPrincipal(user);
export const canViewSuppliers = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL);

// UC 6.23: PHT được HT giao nhập kho (STOCK_MANAGE, AUTH-20) mới thấy nút lập phiếu; HT có sẵn mã này
export const canManageStock = (user) => (isVicePrincipal(user) || isPrincipal(user)) && hasBePermission(user, PERMISSIONS.STOCK_MANAGE);
// Ghi kho, dự trù ở một điểm trường theo dữ liệu quyền BE (AUTH-20, BE CampusAccessPolicy.canEditCampus):
// có STOCK_MANAGE; HT mọi điểm trường; PHT điểm trường được phân công, hoặc mọi điểm trường khi được cấp phạm vi cả trường.
export const canManageStockAt = (user, campusId) =>
  hasBePermission(user, PERMISSIONS.STOCK_MANAGE) &&
  (isPrincipal(user) || (isVicePrincipal(user) && inBePermissionScope(user, PERMISSIONS.STOCK_MANAGE, campusId)));

// NUT-07: PHT dinh dưỡng lập dự trù toàn trường; quyền nhập kho/kiểm nhận vẫn tách riêng.
export const canManageForecastAt = (user, campusId) =>
  ((isPrincipal(user) || isVicePrincipal(user)) && hasBePermission(user, PERMISSIONS.MENU_MANAGE)) || canManageStockAt(user, campusId);
// Kho khô xem chung hai cơ sở (S4): HT và PHT xem; PHT ghi (nhập kho) cho cơ sở BE cho phép — mock: cả hai cơ sở.
export const canViewDryStock = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL);
export const canWriteStock = (user, campusId) => (isVicePrincipal(user) || isPrincipal(user)) && !!campusId;
// Phiếu xuất kho tự sinh lúc chốt suất (S8): HT, PHT, Bếp xem và in.
export const canViewStockIssue = (user) => is(user, ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL, ROLES.KITCHEN_STAFF);
// BA: nhân viên bếp của cơ sở chọn lô cho phiếu xuất; hệ thống ghi xuất khi đủ điều kiện.
export const canAllocateIssueLots = (user, campusId) => isKitchenStaff(user) && canAccessCampus(user, campusId);

/** Roles per route, for the lead to register in AppRoutes. Bếp chỉ dùng App (AUTH-21) nên không có màn Web nào. */
export const KITCHEN_ROUTE_ROLES = {
  kitchenDay: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  foodSamples: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  dryStock: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  stockReceipts: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  suppliers: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  supplierForm: [ROLES.PRINCIPAL],
  publishedMenu: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  mealCount: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  forecast: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
  freshReceipts: [ROLES.PRINCIPAL, ROLES.VICE_PRINCIPAL],
};
