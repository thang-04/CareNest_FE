export const NO_CLASS = 'none';

const hasAccount = (child) => child.guardianCount > 0;

/**
 * Gom trẻ của một điểm trường theo lớp: sĩ số và số bé đã có tài khoản phụ huynh.
 * Lớp lấy từ cấu trúc trường (giữ thứ tự), cộng lớp chỉ thấy qua trẻ; trẻ chưa xếp lớp gom vào "Chưa xếp lớp".
 */
export const groupChildrenByClass = (children = [], classrooms = [], classroomName = (id) => `Lớp #${id}`) => {
  const groups = new Map(classrooms.map((c) => [String(c.id), { id: String(c.id), name: c.name, children: [] }]));
  children.forEach((child) => {
    const key = child.classroomId ? String(child.classroomId) : NO_CLASS;
    if (!groups.has(key)) {
      groups.set(key, { id: key, name: key === NO_CLASS ? 'Chưa xếp lớp' : classroomName(child.classroomId), children: [] });
    }
    groups.get(key).children.push(child);
  });
  return [...groups.values()]
    .filter((g) => g.children.length)
    .map((g) => {
      const withAccount = g.children.filter(hasAccount).length;
      return { ...g, total: g.children.length, withAccount, missing: g.children.length - withAccount };
    });
};

/** Bé chưa có tài khoản phụ huynh lên đầu, rồi theo tên. */
export const sortMissingFirst = (children) =>
  [...children].sort((a, b) => Number(hasAccount(a)) - Number(hasAccount(b)) || a.fullName.localeCompare(b.fullName, 'vi'));

export const missingAccount = (child) => !hasAccount(child);

const sameKey = (a, b) => String(a) === String(b);

/**
 * Gom các lớp (kết quả groupChildrenByClass) theo nhóm tuổi để danh sách lớp dài vẫn dễ tìm.
 * Nhóm theo thứ tự ageGroups; trong nhóm, lớp còn bé chưa có tài khoản lên đầu (giữ thứ tự gốc).
 * Lớp không rõ nhóm tuổi và "Chưa xếp lớp" vào nhóm "Khác" ở cuối.
 */
export const sectionClassesByAgeGroup = (groups = [], classrooms = [], ageGroups = []) => {
  const ageOf = (g) => classrooms.find((c) => sameKey(c.id, g.id))?.ageGroupId;
  const byMissing = (list) => [...list].sort((a, b) => Number(b.missing > 0) - Number(a.missing > 0));
  const sections = ageGroups
    .map((ag) => ({ id: String(ag.id), name: ag.shortName || ag.name, classes: byMissing(groups.filter((g) => sameKey(ageOf(g), ag.id))) }))
    .filter((s) => s.classes.length);
  const placed = new Set(sections.flatMap((s) => s.classes.map((g) => g.id)));
  const rest = groups.filter((g) => !placed.has(g.id));
  if (rest.length) sections.push({ id: 'other', name: 'Khác', classes: byMissing(rest) });
  return sections.map((s) => ({ ...s, missing: s.classes.reduce((n, g) => n + g.missing, 0) }));
};
