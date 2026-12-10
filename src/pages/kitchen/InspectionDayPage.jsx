import { Fragment, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ClipboardCheck, Printer } from '@/components/ui/icons';
import { Breadcrumb, Button, EmptyState, ErrorState, LoadingState, LockNote } from '@/components';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { LeaveConfirmModal } from '@/components/ui/LeaveConfirmModal';
import { KbCampusFilter, KbDateFilter } from '@/components/kitchen/KitchenFilters';
import { InspectionStatusBadge } from '@/components/kitchen/inspection/InspectionBadges';
import { InspectionFormModal } from '@/components/kitchen/inspection/InspectionFormModal';
import { InspectionPrintDialog } from '@/components/kitchen/inspection/InspectionPrintDialog';
import { useToast } from '@/contexts/ToastContext';
import { useStockCampus } from '@/hooks/kitchen/useDryStock';
import { useInspectionDay } from '@/hooks/kitchen/useInspectionDay';
import { useFoodSamples } from '@/hooks/kitchen/useKitchenRecords';
import { pendingSampleCount } from '@/utils/kitchen/kitchenRecords';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import {
  INSPECTION_FORMS,
  INSPECTION_TAB,
  INSPECTION_TAB_LABELS,
  INSPECTION_TAB_ORDER,
  INSPECTION_VARIANT_FORMS,
  PAST_EDIT_REASON_MIN,
} from '@/models/kitchen/inspectionConstants';
import { KITCHEN_RECORD_PAGES } from '@/models/kitchen/kitchenRecordConstants';
import {
  applySupplier,
  copyDown,
  fillRange,
  fillRows,
  formToRequest,
  hasValidSignature,
  isFormDirty,
  rowsMissing,
  toForm,
  toggleCell,
  toggleColumn,
  validateForm,
} from '@/utils/kitchen/inspectionForm';
import { actionsMissing } from '@/utils/kitchen/inspectionRules';
import { inspectionLabels, labelPrintBlock, serveLabelData } from '@/utils/kitchen/inspectionExport';
import { kitchenCrumbs } from '@/utils/kitchen/breadcrumbs';
import { formatDateTime, isIsoDate, todayInput } from '@/utils/format';
import '@/styles/modules/kitchen.css';
import '@/styles/modules/kitchen-records.css';
import { devNow } from '@/utils/devClock';

const AUTOSAVE_MS = 20000;
const EMPTY_HINT = {
  fresh: 'Chưa ghi nhận kiểm nhận hàng tươi cho ngày này.',
  dry: 'Ngày này chưa có phiếu xuất kho đồ khô.',
  process: 'Ngày này chưa có thực đơn đã công bố.',
  serve: 'Ngày này chưa có thực đơn đã công bố.',
  sample: 'Bếp chưa ghi lưu mẫu cho ngày này.',
};
const clockOf = () => devNow().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });

function FormCard({ tab, data, date, campusId, onOpen }) {
  const signed = hasValidSignature(data) && data.status === 'SIGNED';
  const sig = data.signature;
  const empty = !data.rows.length;
  return (
    <section className="card kr-card">
      <div className="card__body kr-card__body">
        <div className="kr-card__top">
          <ClipboardCheck size={20} className="muted" />
          <div className="kr-card__name">
            <h2 className="card__title">{INSPECTION_TAB_LABELS[tab]}</h2>
            <div className="text-sm muted">
              {INSPECTION_FORMS[tab].step} · {INSPECTION_FORMS[tab].form}
            </div>
          </div>
          <div className="kr-card__badges">
            <InspectionStatusBadge status={data.status} />
          </div>
        </div>
        <p className="text-sm">{INSPECTION_FORMS[tab].hint}</p>
        {empty ? (
          <LockNote kind="notYet">
            {EMPTY_HINT[tab]}
            {tab === 'fresh' && (
              <>
                {' '}
                <Link to={`/kitchen/fresh-receipts?date=${date}&campusId=${campusId}`}>Đi tới kiểm nhận hàng hôm nay</Link>
              </>
            )}
          </LockNote>
        ) : (
          <div className="text-sm muted">
            {`${data.rows.length} dòng`}
            {signed && ` · Chốt bởi ${sig.signedByName} lúc ${formatDateTime(sig.signedAt)}`}
          </div>
        )}
        <div className="kr-card__actions">
          {/* Mẫu rỗng vẫn xem được ở chế độ chỉ đọc; chỉ khóa khi có quyền sửa mà chưa có dòng nào để điền */}
          <Button variant="primary" disabledReason={empty && data.canEdit ? EMPTY_HINT[tab] : undefined} onClick={() => onOpen(tab)}>
            {data.canEdit ? 'Mở biểu mẫu' : 'Xem biểu mẫu'}
          </Button>
        </div>
      </div>
    </section>
  );
}

// M4 nhãn mẫu: không có biên bản riêng (INS-01), PHT in/xuất; cần thực đơn đã công bố như M2, M3 và không in trước ngày lấy mẫu
function LabelCard({ date, labelData, onPrint }) {
  const count = inspectionLabels(labelData).length;
  const block = labelPrintBlock(date, todayInput());
  const lockReason = count ? block : EMPTY_HINT.serve;
  return (
    <section className="card kr-card">
      <div className="card__body kr-card__body">
        <div className="kr-card__top">
          <Printer size={20} className="muted" />
          <div className="kr-card__name">
            <h2 className="card__title">M4 · Nhãn mẫu thức ăn lưu</h2>
            <div className="text-sm muted">{INSPECTION_VARIANT_FORMS.label.form} · Chỉ in</div>
          </div>
        </div>
        <p className="text-sm">Nhãn dán lên hộp mẫu thức ăn lưu, mỗi bữa một nhãn.</p>
        {lockReason ? (
          <LockNote kind="notYet">{lockReason}</LockNote>
        ) : (
          <div className="text-sm muted">{`${count} bữa theo thực đơn, tờ in đủ 4 nhãn`}</div>
        )}
        <div className="kr-card__actions">
          <Button variant="primary" icon={Printer} disabledReason={lockReason || undefined} onClick={onPrint}>
            In / xuất nhãn
          </Button>
        </div>
      </div>
    </section>
  );
}

/*
 * Kiểm thực ba bước M1–M3 (P-27): PHT điền bốn mẫu theo ngày và điểm trường, mở từng mẫu toàn màn hình như biểu mẫu giấy, lưu nháp
 * (tự lưu sau 20 giây) rồi chốt (ghi tên người ký hoặc để trống để ký tay trên bản in) khi đã chọn đủ Đạt / Không đạt. Mẫu đã ký bị khóa, "Sửa lại" cần lý do.
 * Món, bữa, số suất, nhà cung cấp, hạn dùng do hệ thống điền sẵn; bếp ghi lưu mẫu trên App. Quyền ghi theo cờ `canEdit` BE trả.
 * Ngày đã qua (INS-05): vẫn ghi được, không cần duyệt; lưu nháp phải kèm lý do ghi bù (BE kiểm và ghi vào lịch sử biên bản).
 */
export default function InspectionDayPage() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const campus = useStockCampus();
  // Ngày chưa tới không ghi được biên bản (BE từ chối): kẹp về hôm nay khi đường dẫn mang ngày tương lai
  const today = todayInput();
  const date = isIsoDate(params.get('date')) && params.get('date') <= today ? params.get('date') : today;
  const formParam = (params.get('form') || '').toLowerCase();
  const open = INSPECTION_TAB_ORDER.includes(formParam) ? formParam : null;
  const day = useInspectionDay(campus.campusId, date);
  // Mẫu của ngày để biết còn bản chờ duyệt (khóa nút ký sổ M5)
  const samples = useFoodSamples(campus.campusId, date, date);
  const [forms, setForms] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [labelPrint, setLabelPrint] = useState(false);
  const [conflict, setConflict] = useState(null);
  // Lý do ghi bù theo từng mẫu khi xem ngày đã qua (INS-05); gửi kèm mỗi lần lưu nháp
  const [pastReasons, setPastReasons] = useState({});
  const isPast = date < today;
  const [savedAt, setSavedAt] = useState('');
  const stamps = useRef({});

  const setParam = (key, value) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );

  // Nạp lại ô nhập của một mẫu khi mẫu đó có phiên bản mới từ BE (hoặc đổi ngày, điểm trường); mẫu khác giữ phần đang gõ
  useEffect(() => {
    if (!day.data) return;
    const updates = {};
    INSPECTION_TAB_ORDER.forEach((key) => {
      const stamp = `${day.data.campusId}|${day.data.date}|${day.data.tabs[key].version}`;
      if (stamps.current[key] === stamp) return;
      stamps.current[key] = stamp;
      updates[key] = toForm(key, day.data.tabs[key]);
    });
    if (Object.keys(updates).length) setForms((prev) => ({ ...prev, ...updates }));
  }, [day.data]);

  const dirtyOf = (key) => !!day.data && !!forms[key] && day.data.tabs[key].canEdit && isFormDirty(key, day.data.tabs[key], forms[key]);
  const anyDirty = INSPECTION_TAB_ORDER.some(dirtyOf);

  // `quiet` = lưu ngầm, không báo thành công. `explainInvalid`: lưu ngầm trước thao tác người dùng bấm (In, Ký, Lưu và rời)
  // vẫn phải báo khi ô nhập sai, nếu không nút như không chạy; chỉ tự lưu theo giờ mới im lặng hẳn
  const saveTab = async (key, { quiet = false, explainInvalid = !quiet } = {}) => {
    const found = validateForm(key, forms[key]);
    const reason = isPast ? (pastReasons[key] || '').trim() : undefined;
    if (isPast && reason.length < PAST_EDIT_REASON_MIN) found.reason = 'Nhập lý do ghi bù cho ngày đã qua (ít nhất 3 ký tự).';
    setErrors(found);
    if (Object.keys(found).length) {
      if (explainInvalid) toast.error('Kiểm tra lại các ô được đánh dấu.', 'Chưa lưu được');
      return false;
    }
    setBusy(true);
    try {
      // `version` = phiên bản đang sửa: BE từ chối (409) nếu có người lưu trước thay vì ghi đè
      await day.save(key, { ...formToRequest(key, forms[key]), version: day.data.tabs[key].version, reason });
      await day.reload({ silent: true });
      setSavedAt(clockOf());
      if (!quiet) toast.success('Đã lưu nháp.');
      return true;
    } catch (err) {
      // 409: có người lưu hoặc ký mẫu này trước (BE kiểm phiên bản) — hỏi tải bản mới, không ghi đè và không thử lại liên tục
      if (err.status === 409) setConflict(key);
      else {
        if (err.details) setErrors(err.details);
        toast.error(err, 'Chưa lưu được');
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  // Tải bản mới của mẫu bị xung đột: phiên bản đổi nên ô nhập tự nạp lại từ BE (bỏ phần chưa lưu)
  const reloadConflict = async () => {
    const key = conflict;
    setConflict(null);
    stamps.current[key] = '';
    await day.reload({ silent: true });
  };

  // Tự lưu nháp khi mẫu đang mở có thay đổi và im lặng 20 giây; đang hỏi xung đột thì dừng để không báo lặp
  const autosave = useRef(null);
  autosave.current = () => open && !conflict && dirtyOf(open) && !busy && saveTab(open, { quiet: true });
  useEffect(() => {
    if (!open || !day.data || !forms[open]) return undefined;
    const timer = setTimeout(() => autosave.current(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [open, forms, day.data]);

  const signTab = async (key, signerName) => {
    if (dirtyOf(key) && !(await saveTab(key, { quiet: true, explainInvalid: true }))) return false;
    setBusy(true);
    try {
      await day.sign(key, signerName);
      await day.reload({ silent: true });
      toast.success('Đã chốt mẫu.');
      return true;
    } catch (err) {
      toast.error(err, 'Chưa chốt được');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const reopenTab = async (key, reason) => {
    setBusy(true);
    try {
      await day.reopen(key, reason);
      await day.reload({ silent: true });
      toast.success('Đã mở khóa. Sửa xong thì ký lại.');
      return true;
    } catch (err) {
      toast.error(err, 'Chưa mở khóa được');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveAll = async () => {
    for (const key of INSPECTION_TAB_ORDER) {
      if (dirtyOf(key) && !(await saveTab(key, { quiet: true, explainInvalid: true }))) return false;
    }
    return true;
  };
  const guard = useLeaveGuard({ when: anyDirty && !busy, onSave: saveAll });

  const openForm = (key) => {
    setErrors({});
    setSavedAt('');
    setParam('form', key);
  };
  // Đóng mẫu: còn sửa dở thì thử lưu nháp luôn; lưu không được (ô nhập sai) mới hỏi bỏ thay đổi
  const requestClose = async () => {
    if (open && dirtyOf(open) && !(await saveTab(open, { quiet: true }))) {
      setConfirmClose(true);
      return;
    }
    setParam('form', '');
  };
  const discardAndClose = () => {
    setForms((prev) => ({ ...prev, [open]: toForm(open, day.data.tabs[open]) }));
    setErrors({});
    setConfirmClose(false);
    setParam('form', '');
  };

  const update = (fn) => setForms((prev) => ({ ...prev, [open]: fn(prev[open]) }));
  const clearError = (key) =>
    setErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  const handlers = {
    onField: (rowKey, column, value) => {
      update((form) => ({ ...form, rows: { ...form.rows, [rowKey]: { ...form.rows[rowKey], [column]: value } } }));
      clearError(`${rowKey}.${column}`);
    },
    onHeader: (field, value) => {
      update((form) => ({ ...form, header: { ...form.header, [field]: value } }));
      // Ngày và giờ gõ riêng nhưng báo lỗi chung ở "Thời gian kiểm tra"
      clearError(field.startsWith('checked') ? 'header.checkedAt' : `header.${field}`);
    },
    onCopyDown: (rowKey, column) => rowKey && update((form) => copyDown(form, rowKey, column)),
    onFillRange: (column, fromKey, toKey) => update((form) => fillRange(form, column, fromKey, toKey)),
    onTick: (rowKey, col, value) => update((form) => toggleCell(form, rowKey, col, value)),
    onTickAll: (col, value) => update((form) => toggleColumn(form, col, value)),
    onFillRows: (colKey, value, rowKeys) => update((form) => fillRows(form, colKey, value, rowKeys)),
    onApplySupplier: (supplier, onlyEmpty) => update((form) => applySupplier(form, supplier, onlyEmpty)),
  };

  const campusName = campus.campuses.find((c) => String(c.id) === String(campus.campusId))?.name;
  let body;
  if (campus.error) body = <ErrorState error={campus.error} onRetry={campus.reload} />;
  else if (campus.loading) body = <LoadingState />;
  else if (!campus.campusId) body = <EmptyState title="Chưa có điểm trường" description="Tài khoản chưa được gán điểm trường." />;
  else if (day.error) body = <ErrorState error={day.error} onRetry={day.reload} />;
  else if (day.loading || !day.data || INSPECTION_TAB_ORDER.some((key) => !forms[key])) body = <LoadingState />;
  else
    body = (
      <>
        <div className="kr-cards">
          {INSPECTION_TAB_ORDER.map((key) => (
            <Fragment key={key}>
              <FormCard tab={key} data={day.data.tabs[key]} date={date} campusId={campus.campusId} onOpen={openForm} />
              {/* Thứ tự mẫu theo QĐ 1246: nhãn M4 đứng sau M3, trước sổ M5 */}
              {key === INSPECTION_TAB.SERVE && (
                <LabelCard
                  date={date}
                  labelData={serveLabelData(day.data.tabs.serve, day.data.tabs.sample)}
                  onPrint={() => setLabelPrint(true)}
                />
              )}
            </Fragment>
          ))}
        </div>
      </>
    );

  const openData = open && day.data ? day.data.tabs[open] : null;

  return (
    <div className="page">
      <Breadcrumb items={kitchenCrumbs(KITCHEN_RECORD_PAGES.inspections)} />
      <div className="page__head">
        <div>
          <h1 className="page__title">Kiểm thực ba bước</h1>
          <p className="muted text-sm">
            Chọn một mẫu để điền theo Quyết định 1246/QĐ-BYT. Món, bữa, số suất, nhà cung cấp và hạn dùng được điền sẵn; bếp ghi lưu mẫu
            thức ăn trên App.
          </p>
        </div>
      </div>
      <div className="kb-toolbar">
        <KbDateFilter value={date} max={todayInput()} onChange={(next) => setParam('date', next)} />
        {campus.campusId && <KbCampusFilter campusId={campus.campusId} onChange={campus.setCampusId} canPick={campus.canPick} />}
      </div>
      {body}
      {openData && forms[open] && (
        <InspectionFormModal
          tab={open}
          date={date}
          campusName={campusName}
          data={openData}
          form={forms[open]}
          errors={errors}
          dirty={dirtyOf(open)}
          busy={busy}
          savedAt={savedAt}
          missing={rowsMissing(open, forms[open])}
          missingAction={actionsMissing(open, forms[open])}
          sampleData={day.data.tabs.sample}
          pendingSamples={pendingSampleCount(samples.data)}
          onClose={requestClose}
          onSave={() => saveTab(open)}
          onSaveQuiet={() => saveTab(open, { quiet: true, explainInvalid: true })}
          onSign={(signerName) => signTab(open, signerName)}
          onReopen={(reason) => reopenTab(open, reason)}
          pastReason={isPast ? pastReasons[open] || '' : null}
          onPastReason={(value) => {
            setPastReasons((prev) => ({ ...prev, [open]: value }));
            clearError('reason');
          }}
          {...handlers}
        />
      )}
      <ConfirmationModal
        open={confirmClose}
        title="Bỏ thay đổi chưa lưu?"
        message="Có ô nhập chưa đúng nên chưa lưu nháp được. Đóng bây giờ sẽ mất phần đã sửa."
        confirmLabel="Bỏ thay đổi"
        danger
        onConfirm={discardAndClose}
        onClose={() => setConfirmClose(false)}
      />
      <ConfirmationModal
        open={!!conflict}
        title="Mẫu này vừa được người khác thay đổi"
        message="Có người vừa lưu hoặc ký mẫu này nên bản của bạn không còn mới nhất. Tải bản mới sẽ bỏ các thay đổi chưa lưu; chọn Giữ lại nếu cần chép phần đã gõ trước."
        confirmLabel="Tải bản mới"
        cancelLabel="Giữ lại"
        danger
        onConfirm={reloadConflict}
        onClose={() => setConflict(null)}
      />
      {labelPrint && day.data && (
        <InspectionPrintDialog
          tab="m4"
          date={date}
          campusName={campusName}
          data={serveLabelData(day.data.tabs.serve, day.data.tabs.sample)}
          initialVariant="label"
          onClose={() => setLabelPrint(false)}
        />
      )}
      <LeaveConfirmModal {...guard.modal} />
    </div>
  );
}
