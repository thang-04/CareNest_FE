import { childNameWithHistory } from '@/utils/childHistory';
import { useEffect, useMemo, useState } from 'react';
import { useYearCampuses } from '@/hooks/useYearCampuses';
import { CampusFilter } from '@/components/ui/CampusFilter';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Download, Printer, Save } from '@/components/ui/icons';
import ThemeEvaluationPreviewModal from '@/components/assessment/ThemeEvaluationPreviewModal';
import { ThemeDailyCrossCheck } from '@/components/assessment/ThemeDailyCrossCheck';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { LeaveConfirmModal } from '@/components/ui/LeaveConfirmModal';
import { EmptyState, ErrorState, LoadingState, Spinner } from '@/components/ui/States';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { AssessmentFormHeading } from '@/components/assessment/AssessmentFormHeading';
import { useToast } from '@/contexts/ToastContext';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useThemeClasses, useThemeEvaluation, useThemeList } from '@/hooks/assessment/useAssessment';
import { confirmThemeEvaluation, getThemeRevision, saveThemeEvaluation } from '@/services/assessment/assessmentService';
import { Button } from '@/components/ui/Button';
import { assessmentCrumbs, SECTIONS } from '@/utils/assessment/breadcrumbs';
import { goalColumnLabel, themeEvaluationFile } from '@/utils/assessment/themeEvaluationDoc';
import { exportWithPreview } from '@/components/ui/ExportPreview';
import { formatDate, formatDateTime } from '@/utils/format';
import { PERMISSIONS } from '@/models/bePermissions';
import { hasBePermission } from '@/utils/bePermissions';
import '@/styles/modules/assessment.css';

const NOTE_MAX = 1000;
const STATUS_LABELS = { NONE: 'Chưa đánh giá', DRAFT: 'Đang đánh giá', CONFIRMED: 'Đã xác nhận' };
const PERIOD_LABELS = { UPCOMING: 'Chưa bắt đầu', ONGOING: 'Đang diễn ra', ENDED: 'Đã kết thúc' };
const mark = (met) => (met === true ? '+' : met === false ? '−' : '');
// Bấm ô: Đạt ↔ Chưa đạt (chưa chấm ⇒ Đạt); ô hệ thống chưa chấm thì Chưa đạt ⇒ về trống. Giá trị trùng kết quả hệ
// thống tính (cell.auto, BE trả) thì không còn là sửa tay
const nextValue = (met, auto) => (met === true ? false : met === false ? (auto == null ? null : true) : true);

/**
 * Đánh giá cuối chủ đề của lớp mọi nhóm tuổi (BE OBS-27), theo mẫu "Bảng đánh giá sự phát triển của trẻ": hàng là trẻ, cột là
 * MT của chủ đề; hệ thống điền từ Kiến thức kỹ năng hằng ngày, GV sửa ô, ghi lưu ý, xác nhận. Số Đ/KĐ, tỷ lệ do BE tính.
 */
export default function ThemeEvaluationPage() {
  const { user } = useAuth();
  const { schoolYear, schoolYears } = useSchoolYear();
  const yearLabel = schoolYears.find((y) => String(y.id) === String(schoolYear))?.label;
  const toast = useToast();
  const { classes, loading: classesLoading, error: classesError } = useThemeClasses();
  // Mở từ thông báo nhắc việc: điền sẵn lớp, chủ đề (?classId=&period=)
  const [search] = useSearchParams();
  const [classId, setClassId] = useState(search.get('classId') || '');
  const [themeId, setThemeId] = useState(search.get('period') || '');
  // Lọc điểm trường (HT: điểm trường của năm đang chọn; PHT: theo phạm vi quyền được cấp); lớp theo điểm trường đang chọn
  const yearCampuses = useYearCampuses(PERMISSIONS.ASSESSMENT_VIEW);
  const [campusId, setCampusId] = useState('');
  const campusClasses = classes.filter((c) => !campusId || String(c.campusId) === String(campusId));
  const currentClassId = campusClasses.some((c) => String(c.classId) === String(classId)) ? classId : campusClasses[0]?.classId || '';
  const { themes, loading: themesLoading, error: themesError, reload: reloadThemes } = useThemeList(currentClassId);
  // Mặc định chủ đề đã kết thúc gần nhất, chưa có thì chủ đề đang diễn ra
  const defaultTheme = [...themes].reverse().find((t) => t.period === 'ENDED') || themes.find((t) => t.period === 'ONGOING') || themes[0];
  const currentThemeId = themeId || defaultTheme?.themeId || '';
  const { evaluation: ev, loading, error, reload, setEvaluation } = useThemeEvaluation(currentClassId, currentThemeId);
  const canEdit = !!ev?.canEdit && hasBePermission(user, PERMISSIONS.ASSESSMENT_RECORD);
  const canConfirm = !!ev?.canConfirm && hasBePermission(user, PERMISSIONS.ASSESSMENT_CONFIRM);

  // Ô sửa trên màn: key `${childId}:${goalId}` → true / false / null (null = bỏ sửa tay, về hệ thống tính khi lưu)
  const [edits, setEdits] = useState({});
  const [note, setNote] = useState('');
  const [loadedFrom, setLoadedFrom] = useState(null);
  const [busy, setBusy] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [preview, setPreview] = useState(null);
  useEffect(() => {
    setEdits({});
    setNote(ev?.note || '');
    setLoadedFrom(ev || null);
  }, [ev]);

  const changed = !!ev && loadedFrom === ev && (Object.keys(edits).length > 0 || (note || '') !== (ev.note || ''));
  const guard = useLeaveGuard({ when: changed, onSave: () => save() });

  const valueOf = (childId, cell) => {
    const key = `${childId}:${cell.goalId}`;
    if (!(key in edits)) return cell.met;
    return edits[key] === null ? (cell.auto ?? null) : edits[key];
  };
  const manualOf = (childId, cell) => {
    const key = `${childId}:${cell.goalId}`;
    return key in edits ? edits[key] !== null : cell.manual;
  };
  const toggle = (childId, cell) =>
    setEdits((all) => {
      const key = `${childId}:${cell.goalId}`;
      const current = key in all ? (all[key] === null ? (cell.auto ?? null) : all[key]) : cell.met;
      const next = nextValue(current, cell.auto);
      const { [key]: _omit, ...rest } = all;
      if (next !== (cell.auto ?? null)) return { ...all, [key]: next };
      // Về đúng kết quả hệ thống: ô đã lưu sửa tay thì gửi null (bỏ sửa tay), ô chưa sửa thì không còn thay đổi
      return cell.manual ? { ...all, [key]: null } : rest;
    });
  // Chưa ô nào Đạt: hỏi lại để cô không xác nhận nhầm một bảng toàn Chưa đạt
  const nothingMet = !!ev?.rows.length && !ev.rows.some((r) => r.cells.some((c) => valueOf(r.childId, c) === true));
  const cellsBody = () =>
    Object.entries(edits).map(([key, met]) => {
      const [childId, goalId] = key.split(':').map(Number);
      return { childId, goalId, met };
    });

  const run = async (kind, fn, message) => {
    // Quá dài: lỗi đỏ ngay dưới ô (không chặn gõ), không gửi BE
    if (note.length > NOTE_MAX) return false;
    setBusy(kind);
    try {
      const saved = await fn({ classId: Number(currentClassId), themeId: Number(currentThemeId), note, cells: cellsBody() }, user);
      // Response lưu/xác nhận là nguồn trạng thái mới; không chờ GET rồi mới khóa phiếu.
      setEvaluation(saved);
      setEdits({});
      setNote(saved.note || '');
      await reloadThemes({ silent: true });
      toast.success(message);
      return true;
    } catch (err) {
      toast.error(err, 'Chưa lưu được đánh giá cuối chủ đề');
      return false;
    } finally {
      setBusy('');
      setConfirmOpen(false);
    }
  };
  // Đang sửa bản đã xác nhận thì không có lưu nháp
  const save = () => {
    if (ev?.revising) {
      toast.warning('Bấm Xác nhận lại để lưu bản sửa, hoặc bỏ thay đổi để rời trang.', 'Đang sửa bản đã xác nhận');
      return false;
    }
    return run('save', saveThemeEvaluation, 'Đã lưu đánh giá cuối chủ đề.');
  };
  // OBS-30: sửa bản đã xác nhận; phụ huynh vẫn thấy bản cũ cho tới khi cô xác nhận lại
  const revising = !!ev?.revising;
  const startRevision = async () => {
    setBusy('revise');
    try {
      const draft = await getThemeRevision({ classId: Number(currentClassId), themeId: Number(currentThemeId) });
      setEvaluation({ ...draft, revising: true });
    } catch (err) {
      toast.error(err, 'Chưa sửa lại được đánh giá');
    } finally {
      setBusy('');
    }
  };

  const exportExcel = () => {
    if (!ev) return;
    const head = ['STT', 'Họ và tên', ...ev.goals.map(goalColumnLabel), 'Đ', 'KĐ'];
    exportWithPreview(
      [
        ['BẢNG ĐÁNH GIÁ SỰ PHÁT TRIỂN CỦA TRẺ'],
        [`Chủ đề: ${ev.themeName}`],
        [`(Từ ngày ${formatDate(ev.startDate)} đến ngày ${formatDate(ev.endDate)}) – ${ev.className}`],
        head,
        ...ev.rows.map((r, i) => [
          i + 1,
          childNameWithHistory(r.fullName, r.historyStatus),
          ...r.cells.map((c) => mark(c.met)),
          r.met,
          r.notMet,
        ]),
        ['', 'Tổng số trẻ đạt', ...ev.goals.map((g) => g.metChildren)],
        ['', 'Tỷ lệ (%)', ...ev.goals.map((g) => (g.rate == null ? '' : g.rate))],
        [],
        [`Tổng số trẻ được đánh giá: ${ev.assessedChildren}`],
        [`Số trẻ đạt ${ev.passPercent}% trở lên: ${ev.passedChildren} trẻ`],
        [`Số trẻ đạt dưới ${ev.passPercent}%: ${ev.notPassedChildren} trẻ`],
        [`Một số lưu ý: ${ev.note || ''}`],
      ],
      `danh-gia-cuoi-chu-de-${ev.className}-${ev.themeName}.xlsx`.replace(/\s+/g, '-'),
      { headerRow: 3, title: 'Đánh giá cuối chủ đề' },
    );
  };

  // Bấm tên trẻ: mở đối chiếu đánh giá hằng ngày trong thời gian chủ đề (Cần yêu cầu 10/11/2026)
  const [xcheck, setXcheck] = useState(null);
  const goalTitle = useMemo(() => Object.fromEntries((ev?.goals || []).map((g) => [g.goalId, g.text])), [ev]);

  return (
    <div className="page">
      <Breadcrumb items={assessmentCrumbs(SECTIONS.themes)} />
      <h1 className="page__title">Đánh giá cuối chủ đề</h1>
      <div className="card">
        <div className="filter-bar">
          <CampusFilter
            campuses={yearCampuses || []}
            value={campusId}
            onChange={(next) =>
              guard.leave(() => {
                setCampusId(next);
                setThemeId('');
              })
            }
          />
          {campusClasses.length > 1 && (
            <div className="field">
              <span className="field__label">Lớp</span>
              <select
                className="select"
                aria-label="Lớp"
                value={currentClassId}
                disabled={!!busy}
                onChange={(e) =>
                  guard.leave(() => {
                    setClassId(e.target.value);
                    setThemeId('');
                  })
                }
              >
                {campusClasses.map((c) => (
                  <option key={c.classId} value={c.classId}>
                    {c.name}
                    {classes.some((x) => x.teaches) && !c.teaches ? ' (chỉ xem)' : ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          {themes.length > 0 && (
            <div className="field">
              <span className="field__label">Chủ đề</span>
              <select
                className="select"
                aria-label="Chủ đề"
                value={currentThemeId}
                disabled={!!busy}
                onChange={(e) => guard.leave(() => setThemeId(e.target.value))}
              >
                {themes.map((t) => (
                  <option key={t.themeId} value={t.themeId}>
                    {t.name} ({formatDate(t.startDate)} – {formatDate(t.endDate)}) · {STATUS_LABELS[t.status] || ''}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="spacer" />
          {ev && (
            <>
              <button
                className="btn"
                disabled={changed || !!busy}
                title={changed ? 'Lưu thay đổi trước khi in' : undefined}
                onClick={() => setPreview(themeEvaluationFile(ev))}
              >
                <Printer size={16} /> Xem trước & In
              </button>
              <button
                className="btn"
                disabled={changed || !!busy}
                title={changed ? 'Lưu thay đổi trước khi xuất' : undefined}
                onClick={exportExcel}
              >
                <Download size={16} /> Xuất Excel
              </button>
            </>
          )}
        </div>

        {classesError || themesError ? (
          <ErrorState error={classesError || themesError} />
        ) : classesLoading || themesLoading ? (
          <LoadingState />
        ) : !currentClassId ? (
          <EmptyState
            title="Chưa có lớp để đánh giá"
            description="Đánh giá cuối chủ đề theo lớp giáo viên phụ trách, lớp trong nhóm tuổi (tổ trưởng) hoặc lớp trong phạm vi Ban giám hiệu."
          />
        ) : themes.length === 0 ? (
          <EmptyState
            title="Chưa có chủ đề để đánh giá"
            description="Lớp cần kế hoạch năm học đã duyệt có chủ đề (từ ngày – đến ngày) và mục tiêu tích cho chủ đề."
          />
        ) : error ? (
          <ErrorState error={error} onRetry={reload} />
        ) : loading || !ev ? (
          <LoadingState />
        ) : (
          <>
            <div className="card__body">
              <div className="row row--wrap gap-2">
                <span className="chip">{PERIOD_LABELS[ev.period]}</span>
                <span className={`chip ${ev.status === 'CONFIRMED' ? 'chip--green' : ''}`}>{STATUS_LABELS[ev.status]}</span>
                {ev.confirmedAt && (
                  <span className="muted text-sm">
                    Xác nhận bởi {ev.confirmedByName || '—'} · {formatDateTime(ev.confirmedAt)}
                  </span>
                )}
              </div>
            </div>
            {ev.goals.length === 0 ? (
              <EmptyState title="Chủ đề chưa có mục tiêu" description="Kế hoạch năm học chưa tích mục tiêu nào cho chủ đề này." />
            ) : (
              <>
                <AssessmentFormHeading title="BẢNG ĐÁNH GIÁ SỰ PHÁT TRIỂN CỦA TRẺ CUỐI CHỦ ĐỀ">
                  Chủ đề: {ev.themeName} · {ev.className}
                  {yearLabel ? ` · Năm học ${yearLabel}` : ''}
                </AssessmentFormHeading>
                <div className="table-wrap dg-roll-wrap">
                  <table className="table table--grid table--compact dg-theme-table dg-roll">
                    <thead>
                      <tr>
                        <th className="num">STT</th>
                        <th>Họ và tên</th>
                        {ev.goals.map((g) => (
                          <th key={g.goalId} className="center" title={g.text}>
                            {g.label ?? `MT${g.goalNo}`}
                          </th>
                        ))}
                        <th className="num">Đ</th>
                        <th className="num">KĐ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ev.rows.length === 0 ? (
                        <tr>
                          <td colSpan={ev.goals.length + 4}>
                            <EmptyState title="Chưa có trẻ trong thời gian chủ đề" />
                          </td>
                        </tr>
                      ) : (
                        ev.rows.map((r, i) => (
                          <tr key={r.childId}>
                            <td className="num">{i + 1}</td>
                            <td className="nowrap">
                              <button
                                type="button"
                                className="dg-link-btn"
                                title="Đối chiếu đánh giá hằng ngày trong thời gian chủ đề"
                                onClick={() => setXcheck(r)}
                              >
                                {childNameWithHistory(r.fullName, r.historyStatus)}
                              </button>
                            </td>
                            {r.cells.map((c) => {
                              const value = valueOf(r.childId, c);
                              const manual = manualOf(r.childId, c);
                              // Bỏ sửa tay ô đã lưu: chưa biết kết quả hệ thống tính tới khi lưu
                              // BE cũ chưa trả kết quả tự tính: bỏ sửa tay ô đã lưu thì chưa biết giá trị tới khi lưu
                              const reverting = c.manual && !manual && c.auto === undefined;
                              const label = `${childNameWithHistory(r.fullName, r.historyStatus)} – MT ${goalTitle[c.goalId] || ''}: ${
                                reverting
                                  ? 'về kết quả hệ thống tính khi lưu'
                                  : value === true
                                    ? 'Đạt'
                                    : value === false
                                      ? 'Chưa đạt'
                                      : 'chưa chấm'
                              }`;
                              return (
                                <td key={c.goalId} className="center">
                                  {canEdit && c.canEdit !== false ? (
                                    <button
                                      disabled={!!busy}
                                      type="button"
                                      className={`dg-theme-cell ${manual ? 'is-manual' : ''} ${value === false ? 'is-not-met' : ''}`}
                                      aria-label={label}
                                      title={label}
                                      onClick={() => toggle(r.childId, c)}
                                    >
                                      {reverting ? '↺' : mark(value) || '·'}
                                    </button>
                                  ) : (
                                    <span className={value === false ? 'text-danger' : ''} title={label}>
                                      {mark(value)}
                                    </span>
                                  )}
                                </td>
                              );
                            })}
                            <td className="num">{r.met}</td>
                            <td className="num">{r.notMet}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    <tfoot>
                      <tr>
                        <th colSpan={2}>Tổng số trẻ đạt</th>
                        {ev.goals.map((g) => (
                          <th key={g.goalId} className="center">
                            {g.metChildren}
                          </th>
                        ))}
                        <th />
                        <th />
                      </tr>
                      <tr>
                        <th colSpan={2}>Tỷ lệ (%)</th>
                        {ev.goals.map((g) => (
                          <th key={g.goalId} className="center">
                            {g.rate == null ? '' : g.rate}
                          </th>
                        ))}
                        <th />
                        <th />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </>
            )}
            <div className="card__body dg-theme-summary">
              <p className="text-sm">
                Tổng số trẻ được đánh giá: <strong>{ev.assessedChildren}</strong> trẻ
              </p>
              <p className="text-sm">
                Số trẻ đạt {ev.passPercent}% trở lên: <strong>{ev.passedChildren}</strong> trẻ
              </p>
              <p className="text-sm">
                Số trẻ đạt dưới {ev.passPercent}%: <strong>{ev.notPassedChildren}</strong> trẻ
              </p>
              <label className="field__label" htmlFor="theme-note">
                Một số lưu ý
              </label>
              {canEdit ? (
                <textarea
                  disabled={!!busy}
                  id="theme-note"
                  className="textarea"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Vd. Cô chú ý rèn những trẻ còn hạn chế, động viên khuyến khích trẻ."
                  aria-invalid={note.length > NOTE_MAX}
                />
              ) : (
                <p className="text-sm">{ev.note || <span className="muted">—</span>}</p>
              )}
              {canEdit && note.length > NOTE_MAX && (
                <span className="field__error" role="alert">
                  {`Tối đa ${NOTE_MAX} ký tự (đang ${note.length}).`}
                </span>
              )}
              {ev.canRevise && (
                <div className="row gap-2 mt-12 sc-end">
                  <Button onClick={startRevision} loading={busy === 'revise'} disabled={!!busy}>
                    Sửa lại
                  </Button>
                </div>
              )}
              {/* BE trả cả hai quyền = false khi chủ đề quá hạn: nói lý do, tránh cô tưởng lỗi */}
              {!canEdit &&
                !canConfirm &&
                ev.period === 'ENDED' &&
                ev.status !== 'CONFIRMED' &&
                classes.find((c) => String(c.classId) === String(currentClassId))?.teaches &&
                hasBePermission(user, PERMISSIONS.ASSESSMENT_RECORD) && (
                  <p className="text-muted mt-12">Đã quá hạn đánh giá chủ đề, liên hệ PHT hoặc Hiệu trưởng để mở lại.</p>
                )}
              {(canEdit || canConfirm) && (
                <div className="row gap-2 mt-12 sc-end">
                  {revising && (
                    <Button onClick={() => reload()} disabled={!!busy}>
                      Hủy sửa
                    </Button>
                  )}
                  {canEdit && !revising && (
                    <button className="btn" onClick={save} disabled={!!busy || !changed}>
                      {busy === 'save' ? <Spinner small /> : <Save size={16} />} Lưu
                    </button>
                  )}
                  {hasBePermission(user, PERMISSIONS.ASSESSMENT_CONFIRM) && (
                    <button
                      className="btn btn--primary"
                      onClick={() => setConfirmOpen(true)}
                      disabled={!!busy || !canConfirm}
                      title={
                        ev.canConfirm
                          ? ''
                          : ev.goals.length === 0
                            ? 'Chủ đề chưa có mục tiêu, chưa xác nhận được'
                            : 'Xác nhận được từ ngày kết thúc chủ đề'
                      }
                    >
                      <CheckCircle2 size={16} /> {revising ? 'Xác nhận lại' : 'Xác nhận đánh giá'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <ConfirmationModal
        open={confirmOpen}
        title="Xác nhận đánh giá cuối chủ đề?"
        message={`${nothingMet ? 'Chưa mục tiêu nào được ghi Đạt, trẻ sẽ không đạt mục tiêu nào của chủ đề. ' : ''}${
          revising
            ? 'Bản mới sẽ thay bản đã xác nhận, phụ huynh được thông báo. Bản cũ vẫn được lưu.'
            : 'Bảng sẽ được lưu cố định để in và cho tổ trưởng, Ban giám hiệu xem. Muốn sửa sau đó phải còn hạn hoặc được mở lại.'
        }`}
        confirmLabel="Xác nhận đánh giá"
        onConfirm={() => run('confirm', confirmThemeEvaluation, 'Đã xác nhận đánh giá cuối chủ đề.')}
        onClose={() => setConfirmOpen(false)}
      />
      <LeaveConfirmModal {...guard.modal} canSave message="Đánh giá cuối chủ đề có thay đổi chưa lưu." />
      {preview && <ThemeEvaluationPreviewModal file={preview} onClose={() => setPreview(null)} />}
      {xcheck && ev && <ThemeDailyCrossCheck child={xcheck} theme={ev} onClose={() => setXcheck(null)} />}
    </div>
  );
}
