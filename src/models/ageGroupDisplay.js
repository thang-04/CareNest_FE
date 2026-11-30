// Khối và nhãn tuổi dùng chung cho Cấu hình trường và Định mức dinh dưỡng; BE kiểm tra bữa khi lưu.
export const AGE_BLOCKS = [
  { key: 'NURSERY', label: 'Khối nhà trẻ', sessions: ['MORNING', 'LUNCH', 'AFTERNOON'] },
  { key: 'KINDERGARTEN', label: 'Khối mẫu giáo', sessions: ['LUNCH', 'AFTERNOON'] },
];
export const ageBlockOf = (g) => (g?.ageFromMonths !== '' && Number(g?.ageFromMonths) < 36 ? AGE_BLOCKS[0] : AGE_BLOCKS[1]);

/** Bỏ khối trống, giữ thứ tự nhóm tuổi trong mỗi khối. */
export const groupByAgeBlock = (groups) =>
  AGE_BLOCKS.map((block) => ({ ...block, groups: groups.filter((g) => ageBlockOf(g).key === block.key) })).filter(
    (block) => block.groups.length > 0,
  );

// Mốc kết thúc không bao gồm chính tháng đó (ví dụ 3–12 tháng lưu 3 đến dưới 13).
export const ageRangeLabel = (g) => (g && g.ageFromMonths != null ? `Từ ${g.ageFromMonths} đến dưới ${g.ageToMonths} tháng` : '—');
