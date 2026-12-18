import { planLevel, planRoute } from './planLevel.mjs';
// Trang chủ: kế hoạch giáo dục chủ đề / ngày của lớp cần người xem chú ý. Trạng thái và hạn do BE trả (EDU-05, EDU-109);
// FE chỉ gom và sắp thứ tự hiển thị: quá hạn → gần đến hạn → còn Nháp (kể cả bị trả lại).

export function classPlanTarget(doc, review = false) {
  const semester = doc.kind === 'semester';
  const page = semester ? 'theme-plans' : 'day-plans';
  const query = new URLSearchParams(semester ? { hk: doc.semesterNo } : { theme: doc.themeId });
  query.set('plan', doc.yearPlanId);
  if (review) query.set('review', '1');
  return '/education/' + page + '/' + doc.classId + '?' + query;
}

export function progressText(doc) {
  const parts = [];
  if (Array.isArray(doc.missing) && doc.missing.length) parts.push('Thiếu ' + doc.missing.length + ' mục');
  if (Number.isInteger(doc.unplacedCount)) {
    parts.push(doc.unplacedCount ? doc.unplacedCount + ' MT chưa được xếp' : 'Đã xếp đủ MT chủ đề');
  }
  return parts.join(' · ');
}

const ISSUED = new Set(['APPROVED', 'SENT', 'REPLACED']);
const RANK = { OVERDUE: 0, NEAR: 1 };

export const ALERT_KIND_LABEL = { SCHOOL_YEAR: 'Kế hoạch năm học', TEAM: 'Kế hoạch tổ', semester: 'Kế hoạch giáo dục chủ đề', dossier: 'Kế hoạch giáo dục ngày' };

/** docs: [{ kind, ...tài liệu gọn của BE }]; classNameOf(classId) → tên lớp. Chỉ bản chưa ban hành. */
export function eduAlertRows(docs, classNameOf = () => '', { deadlineOnly = false } = {}) {
  return docs
    .filter((d) => {
      const dueSoon = d.deadlineState === 'OVERDUE' || d.deadlineState === 'NEAR';
      return !d.releasedView && !d.unreleased && !ISSUED.has(d.status) && (dueSoon || (!deadlineOnly && d.status === 'DRAFT'));
    })
    .map((d) => ({
      key: `${d.kind}-${d.id}`,
      kind: d.kind,
      classId: d.classId,
      className: classNameOf(d.classId),
      title: d.kind === 'semester' ? `Học kỳ ${d.semesterNo}` : `Chủ đề ${d.themeNo || ''}: ${d.themeName || '—'}`,
      rank: RANK[d.deadlineState] ?? 2,
      to: classPlanTarget(d),
      doc: d,
    }))
    .sort((a, b) => a.rank - b.rank || String(a.className).localeCompare(String(b.className), 'vi'));
}

export function planAlerts(plans) {
  return plans.filter((p) => p.status === 'DRAFT' && !p.disabled && !p.superseded).map((p) => ({
    key: 'plan-' + p.id,
    kind: planLevel(p),
    title: p.title,
    className: p.code,
    to: planRoute(p) + '/' + p.id,
    rank: RANK[p.timeLock?.deadlineState] ?? 2,
    doc: { ...p, ...p.timeLock },
  }));
}
