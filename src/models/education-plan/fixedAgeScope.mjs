import { ROLES } from '@/models/User';

const teaches = (cls, user) => (cls.teacherIds || []).some((id) => String(id) === String(user.id));

/**
 * BE:EDU-98 ngoại lệ Tổ trưởng / Giáo viên (Tiền 29/11/2026): không chọn nhóm tuổi.
 * Tổ trưởng: nhóm được giao + lớp mình dạy ở nhóm khác; chưa chọn lớp ⇒ lớp đang dạy trong nhóm, rồi lớp mình dạy, rồi lớp đầu của nhóm.
 * Giáo viên: nhóm tuổi của các lớp đang dạy; chưa chọn lớp ⇒ lớp đầu tiên. Vai trò khác / chưa có lớp ⇒ null.
 */
export function fixedAgeScope(user, classes) {
  if (user?.role === ROLES.TEAM_LEADER && user.ageGroupId) {
    const inGroup = (c) => String(c.ageGroupId) === String(user.ageGroupId);
    // Tiền 30/11/2026: Tổ trưởng dạy lớp ở nhóm tuổi khác vẫn thấy lớp mình; nhóm cố định gồm cả nhóm của lớp đó
    const scoped = classes.filter((c) => inGroup(c) || teaches(c, user));
    const home = scoped.find((c) => inGroup(c) && teaches(c, user)) || scoped.find((c) => teaches(c, user)) || scoped.find(inGroup) || null;
    const ageGroups = [user.ageGroupId];
    scoped.forEach(
      (c) => c.ageGroupId != null && !ageGroups.some((id) => String(id) === String(c.ageGroupId)) && ageGroups.push(c.ageGroupId),
    );
    return { ageGroups, classes: scoped, home };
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
