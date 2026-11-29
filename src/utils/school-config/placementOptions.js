/**
 * Chia lớp đích theo độ tuổi cho ô chọn lớp: nhóm phù hợp với trẻ (BE CFG-YR-03) đứng đầu, các nhóm còn lại theo thứ tự
 * nhóm tuổi của trường (nhỏ đến lớn). Trong nhóm giữ thứ tự truyền vào; lớp chưa gán nhóm tuổi không chọn được.
 */
export const groupTargetsByAge = (targets, ageGroups = [], suggestedId) => {
  const map = new Map();
  targets
    .filter((t) => t.ageGroupId)
    .forEach((t) => {
      const key = String(t.ageGroupId);
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(t);
    });
  const order = (id) => {
    const i = ageGroups.findIndex((g) => String(g.id) === id);
    return i < 0 ? ageGroups.length : i;
  };
  const suggested = suggestedId ? String(suggestedId) : '';
  return [...map.entries()]
    .sort(([a], [b]) => Number(b === suggested) - Number(a === suggested) || order(a) - order(b))
    .map(([id, list]) => ({ id, suggested: id === suggested, list }));
};
