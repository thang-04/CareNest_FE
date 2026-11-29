import { useAsync } from '@/hooks/useAsync';
import { getPlanYearAgeGroups } from '@/services/education-plan/educationPlanService';
import { toCatalogGroups } from '@/models/education-plan/yearAgeGroups.mjs';

// ponytail: nhớ theo năm trong phiên trang (danh mục nhóm tuổi, không theo người dùng); HT đổi nhóm tuổi của năm thì
// tải lại trang mới thấy
const cache = new Map();
const load = (key) => {
  if (!cache.has(key))
    cache.set(
      key,
      getPlanYearAgeGroups(key)
        .then(toCatalogGroups)
        .catch((err) => {
          cache.delete(key);
          throw err;
        }),
    );
  return cache.get(key);
};

/**
 * BE:EDU-98 (Tiền 29/11/2026): ô nhóm tuổi trong kế hoạch giáo dục chỉ gồm nhóm đã cấu hình cho năm học.
 * groups: null khi đang tải / chưa có năm; error: lỗi tải (ô chỉ còn giá trị đang chọn, không rơi về toàn bộ danh mục).
 */
export function useYearAgeGroups(schoolYearId) {
  const key = schoolYearId == null || schoolYearId === '' ? null : String(schoolYearId);
  const { data, error } = useAsync(() => load(key), [key], { enabled: key != null });
  return { groups: key == null ? null : data || null, error: key == null ? null : error };
}
