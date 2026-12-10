// Dữ liệu seed kế hoạch giáo dục: năm học 2026-2027 (đang hoạt động), nhóm Mẫu giáo 4–5 tuổi (id 3).
// Lịch dựng theo bản chuẩn: chủ đề 2–4 tuần học, nhánh 1–2 tuần (EDU-56), bắt đầu Thứ 2 – kết thúc Thứ 6 (EDU-40, EDU-59),
// chủ đề nối liền trừ tuần nghỉ (EDU-39), ít nhất 9 chủ đề (EDU-69), không vắt qua học kỳ (EDU-74 gói theo học kỳ).
export const SEED = {
  schoolYearName: '2026-2027',
  ageGroupDbId: 3,
  classes: ['Lớp Chồi 1', 'Lớp Chồi 2'],
  yearTitle: 'Kế hoạch giáo dục năm học 2026-2027 – Mẫu giáo 4–5 tuổi',
};

// [tên chủ đề, viết tắt, các nhánh (mỗi tuần một nhánh)]
const THEME_NAMES = [
  ['Trường mầm non', 'TMN', ['Bé vui đến trường', 'Lớp học của bé', 'Đồ dùng đồ chơi của lớp']],
  ['Bản thân', 'BT', ['Tôi là ai', 'Cơ thể của tôi', 'Tôi cần gì để lớn lên']],
  ['Gia đình', 'GĐ', ['Gia đình thân yêu', 'Ngôi nhà gia đình ở', 'Đồ dùng trong gia đình']],
  ['Nghề nghiệp', 'NN', ['Nghề dạy học', 'Nghề nông', 'Nghề xây dựng']],
  ['Thế giới động vật', 'ĐV', ['Động vật nuôi trong gia đình', 'Động vật sống trong rừng', 'Động vật sống dưới nước']],
  ['Thế giới thực vật', 'TV', ['Cây xanh quanh bé', 'Rau củ quả', 'Hoa trong ngày lễ']],
  ['Mùa xuân và Tết', 'MX', ['Mùa xuân của bé', 'Tết cổ truyền', 'Lễ hội mùa xuân']],
  ['Giao thông', 'GT', ['Giao thông đường bộ', 'Giao thông đường thủy và hàng không', 'Luật lệ an toàn giao thông']],
  ['Nước và hiện tượng tự nhiên', 'NƯ', ['Nước quanh bé', 'Các mùa trong năm', 'Hiện tượng tự nhiên']],
  ['Quê hương – Đất nước – Bác Hồ', 'QH', ['Quê hương của bé', 'Thủ đô Hà Nội', 'Bác Hồ kính yêu']],
  ['Thế giới quanh bé', 'TGQB', ['Thế giới đồ vật', 'Đồ chơi của bé', 'Bé khám phá bầu trời']],
  ['Trường tiểu học', 'TTH', ['Trường tiểu học', 'Đồ dùng học sinh', 'Bé chuẩn bị vào lớp 1']],
];

// Các đoạn tuần học liền nhau (không vắt qua học kỳ, không chứa tuần nghỉ Tết)
const SEGMENTS = [
  ['2026-09-07', '2027-01-15'],
  ['2027-01-18', '2027-01-29'],
  ['2027-02-15', '2027-05-28'],
];

/**
 * Lịch chủ đề bắt đầu từ Thứ 2 sau hôm nay: không thêm chủ đề có ngày bắt đầu trước hôm nay (bản chuẩn 29/11/2026),
 * phần trống đầu HK1 chỉ cảnh báo (EDU-122 phương án A). Mỗi chủ đề 2 tuần, tuần lẻ cuối đoạn gộp vào chủ đề trước (3 tuần).
 * Trả [tên, viết tắt, Thứ 2 đầu, Thứ 6 cuối, tên nhánh từng tuần].
 */
export function buildThemes(today = todayIso()) {
  let monday = addDays(today, ((8 - new Date(`${today}T00:00:00Z`).getUTCDay()) % 7) || 7);
  const chunks = [];
  for (const [from, to] of SEGMENTS) {
    const weeks = [];
    for (let m = from; m <= to; m = addDays(m, 7)) if (m >= monday) weeks.push(m);
    if (weeks.length < 2) continue; // một tuần lẻ không đủ một chủ đề (EDU-56: 2–4 tuần)
    for (let i = 0; i < weeks.length; i += 2) {
      const size = weeks.length - i === 3 ? 3 : 2;
      chunks.push(weeks.slice(i, i + size));
      if (size === 3) break;
    }
  }
  const names = THEME_NAMES.slice(Math.max(0, THEME_NAMES.length - chunks.length));
  return chunks.map((weeks, i) => {
    const [name, abbr, branches] = names[i] || [`Chủ đề ${i + 1}`, `CĐ${i + 1}`, []];
    return [name, abbr, weeks[0], addDays(weeks.at(-1), 4), weeks.map((_, j) => branches[j] || `${name} – tuần ${j + 1}`)];
  });
}

export const BREAKS = [
  { label: 'Nghỉ Tết Dương lịch', startDate: '2027-01-01', endDate: null },
  { label: 'Nghỉ Tết Nguyên đán', startDate: '2027-02-01', endDate: '2027-02-12' },
];

export const addDays = (iso, n) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

export const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Thân request kế hoạch năm học (YearPlanRequest) từ danh mục Chương trình GDMN của Bộ cho nhóm tuổi (EDU-28). */
export function yearPlanRequest({ schoolYearId, ageGroupId, curriculum, themes: THEMES }) {
  const themes = THEMES.map(([name, abbr, startDate, endDate], i) => ({
    key: `t${i + 1}`,
    name,
    abbr,
    startDate,
    endDate,
    festivals: '',
    note: '',
  }));
  const branchTemplates = THEMES.flatMap(([, , start, , branches], i) =>
    branches.map((name, j) => ({
      key: `b${i + 1}_${j + 1}`,
      themeKey: `t${i + 1}`,
      name,
      startDate: addDays(start, 7 * j),
      endDate: addDays(start, 7 * j + 4),
    })),
  );
  // Mỗi nội dung tích vào một chủ đề, lần lượt vòng qua 12 chủ đề ⇒ mọi chủ đề, mọi mục tiêu đều có nội dung (EDU-69, EDU-120)
  let tick = 0;
  const nextTheme = () => `t${(tick++ % THEMES.length) + 1}`;
  const domains = new Map();
  for (const g of curriculum) {
    if (!domains.has(g.domainId)) domains.set(g.domainId, { domainId: g.domainId, rows: [], seen: new Set(), subs: new Set(), groups: new Set() });
    const d = domains.get(g.domainId);
    if (g.subDomainId != null && !d.subs.has(g.subDomainId)) {
      d.subs.add(g.subDomainId);
      d.rows.push({ kind: 'sub', text: g.subDomain, contents: [], curriculumSubDomainId: g.subDomainId });
    }
    if (!d.groups.has(g.expectedResultId)) {
      d.groups.add(g.expectedResultId);
      d.rows.push({ kind: 'group', text: g.groupText, contents: [], curriculumExpectedResultId: g.expectedResultId });
    }
    let text = g.goalText.trim();
    while (d.seen.has(`${g.subDomainId}|${text.toLowerCase()}`)) text += ' (bổ sung)';
    d.seen.add(`${g.subDomainId}|${text.toLowerCase()}`);
    const list = [...new Set((g.contents || []).map((c) => c.trim()).filter(Boolean))];
    if (!list.length) list.push(`Luyện tập: ${text.replace(/:$/, '')}`);
    d.rows.push({
      kind: 'goal',
      text,
      curriculumGoalId: g.id,
      contents: list.map((c) => ({ text: c, themeKeys: [nextTheme()] })),
    });
  }
  return {
    planLevel: 'SCHOOL_YEAR',
    planType: 'SCHOOL_YEAR',
    schoolYearId,
    ageGroupId,
    title: SEED.yearTitle,
    description: 'Kế hoạch năm học dựng từ Chương trình GDMN của Bộ (dữ liệu seed).',
    domains: [...domains.values()].map(({ domainId, rows }) => ({ domainId, rows })),
    themes,
    breaks: BREAKS,
    branchTemplates,
  };
}

/**
 * Bản chi tiết kế hoạch (YearPlanDetailResponse) → request lưu, tích từng nội dung vòng qua các chủ đề.
 * EDU-09: năm học không tích; tổ tích từng nội dung vào chủ đề (EDU-69: mỗi MT ≥1 nội dung đã tích).
 */
export function tickedTeamRequest(detail) {
  const themeIds = (detail.themes || []).map((t) => String(t.id));
  let tick = 0;
  return {
    planLevel: 'TEAM',
    planType: 'TEAM',
    ...(detail.curriculumSourcePlanId ? { curriculumSourcePlanId: detail.curriculumSourcePlanId } : {}),
    schoolYearId: detail.schoolYearId,
    ageGroupId: detail.ageGroupId,
    title: detail.title,
    description: detail.description || '',
    branchTemplates: (detail.branchTemplates || []).map((t) => ({
      key: String(t.id),
      id: t.id,
      themeKey: String(t.themeId),
      name: t.name,
      startDate: t.startDate || null,
      endDate: t.endDate || null,
    })),
    domains: (detail.domains || []).map((d) => ({
      domainId: d.domainId,
      rows: d.rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        text: r.text,
        ...(r.kind === 'goal' && r.displayLabel != null ? { displayLabel: r.displayLabel } : {}),
        contents: (r.contents || []).map((c) => ({ id: c.id, text: c.text, themeKeys: [themeIds[tick++ % themeIds.length]] })),
        curriculumGoalId: r.kind === 'goal' ? (r.curriculumGoalId ?? null) : null,
        curriculumSubDomainId: r.kind === 'sub' ? (r.curriculumSubDomainId ?? null) : null,
        curriculumExpectedResultId: r.kind === 'group' ? (r.curriculumExpectedResultId ?? null) : null,
      })),
    })),
    themes: (detail.themes || []).map((t) => ({
      key: String(t.id),
      id: t.id,
      name: t.name,
      abbr: t.abbr,
      startDate: t.startDate || null,
      endDate: t.endDate || null,
      festivals: t.festivals || '',
      note: t.note || '',
    })),
    breaks: (detail.breaks || []).map((b) => ({ id: b.id, label: b.label, startDate: b.startDate || null, endDate: b.endDate || null })),
  };
}
