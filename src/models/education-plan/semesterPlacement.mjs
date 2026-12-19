// EDU-80 (Tiền 19/12/2026): gói học kỳ chỉ gửi duyệt khi mọi MT của từng chủ đề đã được xếp vào ít nhất một ngày.
// Gom MT chưa được xếp theo chủ đề để báo "chủ đề nào còn MT nào".

/** Hai luồng gửi dùng cùng thứ tự kiểm tra. Không kiểm lại khi người duyệt xử lý hồ sơ. */
export function beforePlanReview(action, principalPublish, { missing, unplaced, checkYear, report }) {
  if (action !== 'submit' && !(principalPublish && action === 'approve')) return true;
  if (missing) report('missing', missing);
  else if (unplaced.length) report('theme', unplaced);
  else {
    const year = checkYear();
    if (!year.length) return true;
    report('year', year);
  }
  return false;
}

/** Chi tiết lỗi 7396 của BE khi gửi gói học kỳ ([{ themeId, themeName, goalId, label }]) → [{ themeId, name, labels }]. */
export function unplacedFromErrorDetails(details) {
  const byTheme = new Map();
  for (const d of Array.isArray(details) ? details : []) {
    if (d?.themeId == null || d?.goalId == null) continue;
    const key = String(d.themeId);
    if (!byTheme.has(key)) byTheme.set(key, { themeId: key, name: d.themeName || '', labels: [] });
    byTheme.get(key).labels.push(d.label || `MT${d.goalNo}`);
  }
  return [...byTheme.values()];
}

/** Kiểm cả thay đổi chưa lưu của trang đang mở trước khi hiện hộp gửi. */
export function placementSources({ themeId, weekStart, draft, docOfTheme, docOfWeek }) {
  return {
    theme: (id) => (draft && !weekStart && String(id) === String(themeId) ? draft : docOfTheme(id)),
    week: (start) => (draft && weekStart && start === weekStart ? draft : docOfWeek(start)),
  };
}

// Lưu và gửi chỉ bổ sung tài liệu đang soạn, không bổ sung tên nhánh hoặc các tuần khác.
export function remainingSemesterParts(missing, { draft, themeId, weekStart }) {
  if (!draft) return missing;
  return missing.filter((part) => {
    if (String(part.themeId) !== String(themeId)) return true;
    if (!weekStart) return part.kind !== 'theme';
    return part.kind !== 'week' || part.weekStart !== weekStart;
  });
}
