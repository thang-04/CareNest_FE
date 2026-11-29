import { AGE_GROUPS, sameAgeRange } from '@/models/education-plan/educationPlanConstants';

/** GET /age-groups?schoolYearId= (nhóm tuổi đã cấu hình cho năm, tên riêng của năm) → cùng dạng AGE_GROUPS (id = mã nhóm). */
export const toCatalogGroups = (groups = []) => groups.map((group) => ({ ...group, databaseId: group.id, id: group.code }));

/**
 * Nhóm tuổi của năm cộng giá trị đang chọn chưa thuộc năm (đường dẫn cũ, nhãn học liệu cũ) để ô chọn không mất dữ liệu.
 * groups = null (đang tải) ⇒ chỉ còn giá trị đang chọn.
 */
export const withSelected = (groups, ...selected) => {
  const base = groups || [];
  const extra = selected
    .filter((id) => id != null && id !== '')
    .filter((id) => !base.some((group) => sameAgeRange(group.id, id)))
    .map((id) => AGE_GROUPS.find((group) => String(group.id) === String(id)))
    .filter(Boolean);
  return [...base, ...extra];
};
