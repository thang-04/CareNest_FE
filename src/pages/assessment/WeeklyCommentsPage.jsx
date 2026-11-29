import { childNameWithHistory } from '@/utils/childHistory';
import { DataTable } from '@/components/ui/DataTable';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { PenLine, Save, Send, Sparkles } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useAsync } from '@/hooks/useAsync';
import { useDailyAssessmentClasses } from '@/hooks/assessment/useAssessment';
import { useYearCampuses } from '@/hooks/useYearCampuses';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { useDraftBackup } from '@/hooks/assessment/useDraftBackup';
import { VersionHistory } from '@/components/assessment/VersionHistory';
import { LeaveConfirmModal } from '@/components/ui/LeaveConfirmModal';
import { PERMISSIONS } from '@/models/bePermissions';
import { CampusFilter } from '@/components/ui/CampusFilter';
import { getCampuses } from '@/services/masterDataService';
import { AiDraftTag } from '@/components/ui/AiDraftTag';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { Button } from '@/components/ui/Button';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { EmptyState, ErrorState, Spinner } from '@/components/ui/States';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { StatusPage } from '@/components/ui/StatusPage';
import { SelectField, TextAreaField } from '@/components/form/Field';
import {
  getWeeklyComments,
  saveWeeklyComment,
  sendWeeklyComments,
  writeWeeklyCommentDrafts,
} from '@/services/assessment/assessmentService';
import {
  boardCounts,
  contentError,
  statusChip,
  WEEKLY_COMMENT_MAX,
  WEEKLY_STATUS,
  weekDataCells,
  weekMealRows,
  weekLocked,
  weekOptionLabel,
} from '@/models/assessment/weeklyComments.mjs';
import { assessmentCrumbs, SECTIONS } from '@/utils/assessment/breadcrumbs';
import { formatDate, formatDateTime } from '@/utils/format';
import { TransferredHistoryPanel } from '@/components/TransferredHistoryPanel';
import { weekRange } from '@/utils/assessment/transferredHistory';
import '@/styles/modules/assessment.css';

/** Nhận xét tuần theo trẻ (BE OBS-29): GV viết nháp từ số liệu tuần, sửa, gửi phụ huynh; BGH, tổ trưởng chỉ xem. */
// Bảng ăn uống tuần: số bữa ăn ít / không ăn lớn hơn 0 tô cảnh báo
const countCell = (n) => <span className={n ? 'chip chip--orange' : ''}>{n}</span>;
const MEAL_COLUMNS = [
  { key: 'label', header: 'Bữa', className: 'fw-600' },
  { key: 'finished', header: 'Ăn hết', className: 'center' },
  { key: 'little', header: 'Ăn ít', className: 'center', render: (m) => countCell(m.little) },
  { key: 'none', header: 'Không ăn', className: 'center', render: (m) => countCell(m.none) },
];

export default function WeeklyCommentsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const { classes, loading: classesLoading, error: classesError } = useDailyAssessmentClasses();
  // Mở từ thông báo nhắc việc: điền sẵn lớp, tuần (?classId=&weekStart=)
  const [search] = useSearchParams();
  const [classId, setClassId] = useState(search.get('classId') || '');
  // Trống = tuần hiện tại (BE chọn); danh sách tuần lấy từ BE theo giáo án tuần của lớp
  const [weekStart, setWeekStart] = useState(search.get('weekStart') || '');
  const [childId, setChildId] = useState('');
  // Lọc điểm trường: Hiệu trưởng có đủ điểm trường của năm đang chọn; PHT chỉ điểm trường của lớp trong phạm vi
  const [campusId, setCampusId] = useState('');
  const yearCampuses = useYearCampuses(PERMISSIONS.ASSESSMENT_VIEW);
  const { data: campuses } = useAsync(() => getCampuses(user), [user?.id]);
  const campusOptions = useMemo(
    () => yearCampuses || (campuses || []).filter((c) => classes.some((cls) => cls.campusId === c.id)),
    [yearCampuses, campuses, classes],
  );
  const campusClasses = useMemo(() => classes.filter((c) => !campusId || c.campusId === campusId), [classes, campusId]);
  // Chữ đang gõ gắn với đúng ô (lớp, tuần, trẻ, bản trên hệ thống); khác ô thì ô nhập lấy bản đã lưu
  const [edited, setEdited] = useState(null);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [confirm, setConfirm] = useState(null);
  const currentClassId = campusClasses.some((c) => String(c.id) === String(classId)) ? classId : campusClasses[0]?.id || '';
  const {
    data: board,
    loading,
    error,
    reload,
    setData,
  } = useAsync(() => getWeeklyComments({ classId: currentClassId, weekStart }, user), [currentClassId, weekStart, user?.id], {
    enabled: !!currentClassId,
  });
  const rows = useMemo(() => board?.children || [], [board]);
  const row = rows.find((r) => String(r.childId) === String(childId)) || rows[0];
  const counts = boardCounts(rows);
  // BE OBS-29: trong hạn (hoặc đang mở lại) GV sửa cả bản đã gửi; quá hạn BE trả canEdit=false
  const editable = !!board?.canEdit && !row?.historical;
  const saved = row?.content || '';

  const textKey = `${currentClassId}|${board?.weekStart}|${row?.childId}|${saved}`;
  const text = edited?.key === textKey ? edited.value : saved;
  const setText = (value) => setEdited({ key: textKey, value });

  // Đổi trẻ / tải lại: bỏ lỗi của ô trước
  useEffect(() => {
    setErrors({});
  }, [row?.childId, saved]);

  // Chữ đang gõ khác bản trên hệ thống: hỏi trước khi rời, giữ bản nháp trên máy như màn xếp loại
  const dirty = editable && !!row && text !== saved;
  const savedDoc = useMemo(() => ({ content: saved }), [saved]);
  const currentDoc = useMemo(() => ({ content: text }), [text]);
  const backup = useDraftBackup({
    userId: user?.id,
    docKey: row && board ? `weekly-comment:${currentClassId}:${board.weekStart}:${row.childId}` : null,
    doc: currentDoc,
    saved: savedDoc,
    base: saved,
    enabled: dirty,
  });
  const linesOf = useCallback((doc) => (doc?.content ? [doc.content] : []), []);
  // Đổi trẻ / lớp / tuần / điểm trường khi còn chữ chưa lưu
  const [pendingChange, setPendingChange] = useState(null);
  const confirmChange = (apply) => (dirty ? setPendingChange(() => apply) : apply());

  const run = async (key, fn, success) => {
    setBusy(key);
    setErrors({});
    try {
      const next = await fn();
      setData(next);
      if (next?.aiFallback) toast.warning('AI chưa phản hồi, đã viết nháp theo số liệu tuần.');
      else if (success) toast.success(success);
      return true;
    } catch (err) {
      setErrors({ content: err.details?.content, _form: err.details?.content ? '' : err.message });
      return false;
    } finally {
      setBusy('');
    }
  };
  const base = { classId: currentClassId, weekStart: board?.weekStart || weekStart };
  const draftOne = (overwrite) =>
    run(
      'draft',
      () => writeWeeklyCommentDrafts({ ...base, childId: row.childId, overwrite, ai: !!board?.aiEnabled }, user),
      'Đã viết nháp.',
    );
  const draftAll = () =>
    run(
      'draftAll',
      () => writeWeeklyCommentDrafts({ ...base, ai: !!board?.aiEnabled }, user),
      'Đã viết nháp cho các trẻ chưa có nhận xét.',
    );
  const save = () => {
    const msg = contentError(text);
    if (msg) return setErrors({ content: msg });
    return run('save', () => saveWeeklyComment({ ...base, childId: row.childId, content: text }, user), 'Đã lưu nháp.').then((ok) => {
      if (ok) backup.clear();
      return ok;
    });
  };
  const guard = useLeaveGuard({ when: dirty, onSave: save });
  const askSend = () => {
    const msg = contentError(text, { sending: true });
    if (msg) return setErrors({ content: msg });
    return setConfirm('one');
  };
  const doSend = async () => {
    const one = confirm === 'one';
    const ok = await run(
      'send',
      () => sendWeeklyComments(one ? { ...base, childId: row.childId, content: text } : base, user),
      one ? 'Đã gửi nhận xét cho phụ huynh.' : 'Đã gửi các nhận xét cho phụ huynh.',
    );
    if (ok || !one) setConfirm(null);
  };
  const aiLabel = board?.aiEnabled ? 'AI viết nháp' : 'Viết nháp';

  return (
    <div className="page">
      <Breadcrumb items={assessmentCrumbs(SECTIONS.weeklyComments)} />
      <h1 className="page__title">Nhận xét tuần</h1>
      {classesError ? (
        <ErrorState error={classesError} />
      ) : !classesLoading && classes.length === 0 ? (
        <StatusPage kind="403" title="Bạn chưa được phân công lớp" description="Chỉ giáo viên của lớp mới viết nhận xét tuần." />
      ) : (
        <div className="card">
          <div className="filter-bar wc-bar">
            <CampusFilter
              hideLabel
              campuses={campusOptions}
              value={campusId}
              onChange={(id) =>
                confirmChange(() => {
                  setCampusId(id);
                  setChildId('');
                })
              }
            />
            {campusClasses.length > 1 ? (
              <SelectField
                aria-label="Lớp"
                value={currentClassId}
                onChange={(e) => {
                  const next = e.target.value;
                  confirmChange(() => {
                    setClassId(next);
                    setChildId('');
                  });
                }}
                options={campusClasses.map((c) => ({ value: c.id, label: c.name }))}
              />
            ) : campusClasses.length ? (
              <span className="fw-600">{campusClasses[0].name}</span>
            ) : (
              <span className="text-sm muted">Điểm trường chưa có lớp</span>
            )}
            {board?.weeks?.length > 0 && (
              <SelectField
                aria-label="Tuần"
                value={board.weekStart}
                onChange={(e) => {
                  const next = e.target.value;
                  confirmChange(() => {
                    setWeekStart(next);
                    setChildId('');
                  });
                }}
                options={board.weeks.map((w) => ({ value: w.weekStart, label: weekOptionLabel(w) }))}
              />
            )}
            {board?.week && (
              <span className="text-sm muted">
                {formatDate(board.week.from)} – {formatDate(board.week.to)}
              </span>
            )}
            {board?.week && !board.week.open && <StatusBadge tone="gray" label="Chưa tới cuối tuần" />}
            {board?.week?.unlockedUntil && (
              <StatusBadge tone="purple" label={`Đang mở lại đến ${formatDateTime(board.week.unlockedUntil)}`} />
            )}
            {board?.week && weekLocked(board.week) && <StatusBadge tone="red" label="Đã khóa" />}
            <div className="spacer" />
            {board && (
              <span className="text-sm muted">
                Đã gửi {counts.sent}/{counts.total}
              </span>
            )}
            {board?.canEdit && (
              <>
                <Button icon={board.aiEnabled ? Sparkles : PenLine} loading={busy === 'draftAll'} disabled={!!busy} onClick={draftAll}>
                  {aiLabel} cả lớp
                </Button>
                <Button variant="primary" icon={Send} disabled={!!busy || !counts.ready} onClick={() => setConfirm('all')}>
                  Gửi cả lớp ({counts.ready})
                </Button>
              </>
            )}
          </div>
          {errors._form && (
            <p className="field__error" role="alert">
              {errors._form}
            </p>
          )}
          {!classesLoading && !currentClassId ? (
            <EmptyState title="Điểm trường chưa có lớp trong năm học này" />
          ) : error ? (
            <ErrorState error={error} onRetry={reload} />
          ) : loading || classesLoading || !board ? (
            <Spinner deferred />
          ) : rows.length === 0 ? (
            <EmptyState title="Lớp chưa có trẻ trong tuần này" />
          ) : (
            <div className="wc-layout">
              <nav className="wc-children" aria-label="Danh sách trẻ">
                {rows.map((r) => {
                  const chip = statusChip(r);
                  const active = r.childId === row.childId;
                  return (
                    <Button
                      key={r.childId}
                      variant="ghost"
                      className={`wc-child ${active ? 'is-active' : ''}`}
                      aria-current={active || undefined}
                      onClick={() => !active && confirmChange(() => setChildId(r.childId))}
                    >
                      <span className="wc-child__name">{childNameWithHistory(r.fullName, r.historyStatus)}</span>
                      <StatusBadge tone={chip.tone} label={chip.label} size="sm" />
                    </Button>
                  );
                })}
              </nav>
              <section className="wc-panel" aria-label={`Nhận xét tuần của ${childNameWithHistory(row.fullName, row.historyStatus)}`}>
                <div className="wc-panel__head">
                  <h2 className="section-title">{childNameWithHistory(row.fullName, row.historyStatus)}</h2>
                  {row.status === WEEKLY_STATUS.SENT ? (
                    <StatusBadge tone="green" label={`Đã gửi · ${formatDateTime(row.sentAt)}`} />
                  ) : (
                    row.draftSource === 'AI' && <AiDraftTag />
                  )}
                </div>
                <div className="wc-cells">
                  {weekDataCells(row.data).map((c) => (
                    <div key={c.key} className="wc-cell">
                      <span className="text-sm muted">{c.label}</span>
                      <span className="fw-600">{c.value}</span>
                    </div>
                  ))}
                </div>
                {weekMealRows(row.data).length > 0 && (
                  <DataTable columns={MEAL_COLUMNS} rows={weekMealRows(row.data)} rowKey="session" className="table--compact wc-meals" />
                )}
                {row.data?.unmetGoals?.length > 0 && (
                  <div className="wc-unmet">
                    <span className="text-sm fw-600">Mục tiêu chưa đạt</span>
                    <ul className="wc-unmet__list">
                      {row.data.unmetGoals.map((g) => (
                        <li key={g} className="text-sm">
                          {g}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {editable ? (
                  <>
                    <TextAreaField
                      label="Nhận xét tuần"
                      rows={10}
                      maxLength={WEEKLY_COMMENT_MAX + 200}
                      value={text}
                      error={errors.content}
                      onChange={(e) => {
                        setText(e.target.value);
                        if (errors.content) setErrors((x) => ({ ...x, content: '' }));
                      }}
                    />
                    <div className="row gap-2 sc-end">
                      <VersionHistory
                        drafts={backup.drafts}
                        saved={savedDoc}
                        current={currentDoc}
                        unsaved={dirty}
                        linesOf={linesOf}
                        onUse={(entry, doc) => {
                          setText(doc?.content || '');
                          if (entry) backup.used(entry);
                        }}
                      />
                      <Button
                        icon={board.aiEnabled ? Sparkles : PenLine}
                        loading={busy === 'draft'}
                        disabled={!!busy}
                        onClick={() => draftOne(!!text.trim())}
                      >
                        {aiLabel}
                      </Button>
                      <Button icon={Save} loading={busy === 'save'} disabled={!!busy} onClick={save}>
                        Lưu nháp
                      </Button>
                      <Button variant="primary" icon={Send} disabled={!!busy} onClick={askSend}>
                        Gửi phụ huynh
                      </Button>
                    </div>
                  </>
                ) : row.content ? (
                  <div className="dg-final text-sm wc-text">{row.content}</div>
                ) : (
                  <EmptyState title={row.absentAllWeek ? 'Trẻ nghỉ cả tuần' : 'Chưa có nhận xét tuần'} />
                )}
              </section>
            </div>
          )}
        </div>
      )}
      {/* Trẻ chuyển đến: nhận xét tuần đã gửi và kết quả chủ đề ở lớp cũ, chỉ xem */}
      <TransferredHistoryPanel
        classId={currentClassId}
        range={weekRange(board?.weekStart || weekStart)}
        weekStart={board?.weekStart || weekStart}
        sections={['weekly', 'themes']}
      />
      <LeaveConfirmModal
        {...guard.modal}
        canSave
        message="Nhận xét tuần có thay đổi chưa lưu."
        onDiscard={() => {
          backup.clear({ pause: true });
          guard.modal.onDiscard();
        }}
      />
      <ConfirmationModal
        open={!!pendingChange}
        title="Bỏ các thay đổi chưa lưu?"
        message="Chuyển sang chỗ khác sẽ bỏ phần nhận xét vừa gõ."
        confirmLabel="Bỏ thay đổi và chuyển"
        onClose={() => setPendingChange(null)}
        onConfirm={() => {
          backup.clear();
          setEdited(null);
          pendingChange?.();
          setPendingChange(null);
        }}
      />
      <ConfirmationModal
        open={!!confirm}
        title={confirm === 'all' ? 'Gửi cả lớp cho phụ huynh?' : 'Gửi nhận xét cho phụ huynh?'}
        message={
          confirm === 'all'
            ? `Gửi ${counts.ready} nhận xét đã viết xong. Đã gửi thì không sửa được nữa.`
            : `Gửi nhận xét tuần của ${row?.fullName || 'trẻ'}. Đã gửi thì không sửa được nữa.`
        }
        confirmLabel="Gửi phụ huynh"
        error={confirm ? errors._form || errors.content : ''}
        onConfirm={doSend}
        onClose={() => setConfirm(null)}
      />
    </div>
  );
}
