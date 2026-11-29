import { ROLES } from '@/models/User';

const teaches = (cls, user) => (cls.teacherIds || []).some((id) => String(id) === String(user.id));

/**
 * BE:EDU-98 ngoại lệ Tổ trưởng / Giáo viên (Tiền 29/11/2026): không chọn nhóm tuổi.
 * Tổ trưởng: nhóm được giao; chưa chọn lớp ⇒ lớp đang dạy trong nhóm, không có thì lớp đầu tiên của nhóm.
 * Giáo viên: nhóm tuổi của các lớp đang dạy; chưa chọn lớp ⇒ lớp đầu tiên. Vai trò khác / chưa có lớp ⇒ null.
 */
export function fixedAgeScope(user, classes) {
  if (user?.role === ROLES.TEAM_LEADER && user.ageGroupId) {
    const group = classes.filter((c) => String(c.ageGroupId) === String(user.ageGroupId));
    const home = group.find((c) => teaches(c, user)) || group[0] || null;
    return { ageGroups: [user.ageGroupId], classes: group, home };
  }
  if (user?.role === ROLES.TEACHER) {
    const own = classes.filter((c) => teaches(c, user) && c.ageGroupId != null);
    if (!own.length) return null;
    return { ageGroups: [...new Set(own.map((c) => c.ageGroupId))], classes: own, home: own[0] };
  }
  return null;
}

/** Đường dẫn lớp mặc định, giữ tham số khác (học kỳ, tuần…), bỏ `ageGroup` của trang chưa chọn lớp. */
export function fixedAgeHomePath(base, home, params) {
  const rest = new URLSearchParams(params);
  rest.delete('ageGroup');
  const query = rest.toString();
  return `${base}/${home.id}${query ? `?${query}` : ''}`;
}
