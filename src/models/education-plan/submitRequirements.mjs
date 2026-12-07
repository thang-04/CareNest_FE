import { themeGapIssue } from './goalTable.js';
import { BranchLabel } from './branchTemplateSchedule.mjs';

// EDU-66/69/71/120: hỗ trợ người soạn; backend vẫn quyết định gửi duyệt.
// year: năm học có ngày học kỳ (BE:EDU-122), thiếu thì chỉ dò trống giữa các chủ đề
export function submissionRequirementsIssue(plan, year = null) {
  const annual = (plan.planType || plan.planLevel) === 'SCHOOL_YEAR';
  const themes = plan.themes || [];
  const goals = (plan.domains || []).flatMap((domain) => (domain.rows || []).filter((row) => row.kind === 'goal' && row.text?.trim()));
  if (annual) {
    const named = themes.filter((theme) => theme.name?.trim() && theme.abbr?.trim()).length;
    if (named < 9) return 'Cần tối thiểu 9 chủ đề.';
    const missing = themes.find((theme) => !theme.start || !theme.end);
    if (missing) return `Chủ đề "${missing.name || missing.abbr}" cần đủ ngày bắt đầu và kết thúc.`;
    const gap = themeGapIssue(themes, plan.breaks || [], year);
    if (gap) return gap;
    const branch = (plan.branchTemplates || []).find((item) => !item.startDate || !item.endDate);
    if (branch) return `${BranchLabel(branch)} cần đủ ngày bắt đầu và kết thúc.`;
    const empty = goals.filter((goal) => !(goal.contents || []).some((content) => content.text?.trim()));
    if (empty.length)
      return empty.length === 1
        ? `Mục tiêu "${empty[0].text}" cần ít nhất một nội dung.`
        : `Còn ${empty.length} mục tiêu chưa có nội dung, đầu tiên: "${empty[0].text}".`;
    const missingGoal = (group) => `Nhóm kết quả mong đợi "${group}" cần ít nhất một mục tiêu.`;
    let hasChain = false;
    for (const domain of plan.domains || []) {
      let groupWithoutGoal = null;
      for (const row of domain.rows || []) {
        const text = row.text?.trim();
        if (!text) continue;
        if (row.kind === 'sub' || row.kind === 'group') {
          if (groupWithoutGoal) return missingGoal(groupWithoutGoal);
          groupWithoutGoal = row.kind === 'group' ? text : null;
        } else if (row.kind === 'goal' && groupWithoutGoal) {
          hasChain = true;
          groupWithoutGoal = null;
        }
      }
      if (groupWithoutGoal) return missingGoal(groupWithoutGoal);
    }
    if (!hasChain) return 'Cần ít nhất một nhóm kết quả có mục tiêu và nội dung.';
  } else {
    const validThemes = themes.filter((theme) => theme.name?.trim() && theme.start && theme.end && theme.end >= theme.start);
    const validIds = new Set(validThemes.map((theme) => String(theme.id)));
    const allocated = new Set();
    for (const goal of goals) {
      const ticks = (goal.contents || [])
        .filter((content) => content.text?.trim())
        .flatMap((content) => content.themes || [])
        .map(String)
        .filter((id) => validIds.has(id));
      if (!ticks.length) return `Mục tiêu "${goal.text}" cần chọn nội dung vào ít nhất một chủ đề.`;
      ticks.forEach((id) => allocated.add(id));
    }
    const missing = validThemes.find((theme) => !allocated.has(String(theme.id)));
    if (missing) return `Chủ đề "${missing.name}" cần được tích ít nhất một nội dung.`;
  }
  return null;
}
