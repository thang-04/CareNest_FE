import { DEMO_DEFAULT_ROLES } from '@/models/bePermissions';
import { ROLES } from '@/models/User';

/**
 * Mã quyền BE (`/accounts/me` → user.bePermissions, ADR-0017) để ẩn/hiện menu, route; BE vẫn kiểm tra mọi thao tác.
 * Chế độ mock không có dữ liệu quyền BE ⇒ không lọc thêm (giữ theo vai trò).
 */
export const hasBePermission = (user, ...codes) =>
  !!user && (!Array.isArray(user.bePermissions) || codes.some((code) => user.bePermissions.includes(code)));

/** Route theo mã quyền: đăng nhập BE theo quyền thật; bản demo theo vai trò BE cấp mặc định (không mở cho mọi vai trò). */
export const canOpenPermissionRoute = (user, ...codes) =>
  !!user &&
  (Array.isArray(user.bePermissions)
    ? hasBePermission(user, ...codes)
    : codes.some((code) => DEMO_DEFAULT_ROLES[code]?.includes(user.role)));

/** Màn làm việc theo lớp (điểm danh, đánh giá hằng ngày): chỉ GV, tổ trưởng như menu; HT/PHT xem qua màn tổng hợp. */
export const canOpenClassWorkPage = (user, ...codes) =>
  [ROLES.TEACHER, ROLES.TEAM_LEADER].includes(user?.role) && canOpenPermissionRoute(user, ...codes);

/** Quyền có phạm vi SCHOOL do HT cấp; thiếu trường này được hiểu là phạm vi campus để không mở rộng quyền ngoài ý muốn. */
export const hasSchoolWideBePermission = (user, code) =>
  !!user && Array.isArray(user.beSchoolWidePermissions) && user.beSchoolWidePermissions.includes(code);

/** Điểm trường người dùng đang được phân công (PHT có thể phụ trách nhiều điểm trường: locationIds từ /accounts/me). */
export const inOwnCampus = (user, campusId) =>
  !!user &&
  campusId != null &&
  (Array.isArray(user.locationIds) && user.locationIds.length ? user.locationIds : [user.campusId])
    .filter((id) => id != null)
    .some((id) => String(id) === String(campusId));

/** Điểm trường HT giao riêng cho mã quyền (AUTH-20); null = theo điểm trường phân công hoặc cả trường. */
export const pinnedBeCampusId = (user, code) => user?.bePinnedCampusPermissions?.[code] ?? null;

/**
 * Phạm vi mã quyền: HT cấp SCHOOL thì mọi điểm trường; giao tại một điểm trường cụ thể thì chỉ điểm trường đó; còn lại
 * các điểm trường được phân công (AUTH-13).
 */
export const inBePermissionScope = (user, code, campusId) => {
  if (hasSchoolWideBePermission(user, code)) return true;
  const pinned = pinnedBeCampusId(user, code);
  if (pinned != null) return campusId != null && String(pinned) === String(campusId);
  return inOwnCampus(user, campusId);
};
