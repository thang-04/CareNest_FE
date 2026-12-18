// Trang chủ: kế hoạch giáo dục chủ đề / ngày của lớp cần người xem chú ý. Trạng thái và hạn do BE trả (EDU-05, EDU-109);
// FE chỉ gom và sắp thứ tự hiển thị: quá hạn → gần đến hạn → còn Nháp (kể cả bị trả lại).

const ISSUED = new Set(['APPROVED', 'SENT', 'REPLACED']);
const RANK = { OVERDUE: 0, NEAR: 1 };

export const ALERT_KIND_LABEL = { semester: 'Kế hoạch giáo dục chủ đề', dossier: 'Kế hoạch giáo dục ngày' };

/** docs: [{ kind, ...tài liệu gọn của BE }]; classNameOf(classId) → tên lớp. Chỉ bản chưa ban hành. */
export function eduAlertRows(docs, classNameOf = () => '', { deadlineOnly = false } = {}) {
  return docs
    .filter((d) => {
      const dueSoon = d.deadlineState === 'OVERDUE' || d.deadlineState === 'NEAR';
      return !ISSUED.has(d.status) && (dueSoon || (!deadlineOnly && d.status === 'DRAFT'));
    })
    .map((d) => ({
      key: `${d.kind}-${d.id}`,
      kind: d.kind,
      classId: d.classId,
      className: classNameOf(d.classId),
      title: d.kind === 'semester' ? `Học kỳ ${d.semesterNo}` : `Chủ đề ${d.themeNo || ''}: ${d.themeName || '—'}`,
      rank: RANK[d.deadlineState] ?? 2,
      doc: d,
    }))
    .sort((a, b) => a.rank - b.rank || String(a.className).localeCompare(String(b.className), 'vi'));
}
