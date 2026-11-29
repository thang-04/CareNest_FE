import { ROLES } from '@/models/User';

/**
 * BE:EDU-98 ngoại lệ Tổ trưởng (Tiền 29/11/2026): nhóm tuổi cố định theo nhóm được giao; chưa chọn lớp ⇒ mở lớp tổ trưởng
 * đang dạy trong nhóm, không có thì lớp đầu tiên của nhóm. Không phải tổ trưởng ⇒ null.
 */
export function teamLeaderClasses(user, classes) {
  if (user?.role !== ROLES.TEAM_LEADER || !user.ageGroupId) return null;
  const group = classes.filter((c) => String(c.ageGroupId) === String(user.ageGroupId));
  const home = group.find((c) => (c.teacherIds || []).some((id) => String(id) === String(user.id))) || group[0] || null;
  return { ageGroups: [user.ageGroupId], classes: group, home };
}

/** Đường dẫn lớp mặc định của tổ trưởng, giữ tham số khác (học kỳ, tuần…), bỏ `ageGroup` của trang chưa chọn lớp. */
export function teamLeaderHomePath(base, home, params) {
  const rest = new URLSearchParams(params);
  rest.delete('ageGroup');
  const query = rest.toString();
  return `${base}/${home.id}${query ? `?${query}` : ''}`;
}
