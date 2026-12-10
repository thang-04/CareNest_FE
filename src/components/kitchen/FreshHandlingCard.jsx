import { useEffect, useMemo, useRef, useState } from 'react';
import { CaretDownFilled, CaretUpFilled, Pencil, Printer, Save, X } from '@/components/ui/icons';
import {
  Button,
  ConfirmationModal,
  DataTable,
  LockNote,
  Modal,
  PrintPaperFit,
  PrintToolbar,
  SelectField,
  TextAreaField,
  TextField,
} from '@/components';
import { FreshCheckResultBadge, FreshRoundStateBadge } from '@/components/kitchen/KitchenBadges';
import { fmtQty } from '@/components/kitchen/KitchenFilters';
import { FreshHandlingSlip } from '@/components/kitchen/FreshHandlingSlip';
import { useToast } from '@/contexts/ToastContext';
import { freshGoodsApi } from '@/services/freshGoodsApi';
import { FOOD_GROUP_LABELS } from '@/models/foodGroups';
import { FRESH_ROUND_LABELS, NOTE_MAX } from '@/models/kitchen/kitchenConstants';
import { groupRoundLines, roundState, withEditReason } from '@/utils/kitchen/freshGoodsForm';
import {
  HANDLING_LABELS,
  differenceOf,
  handlingSlipRows,
  handlingToForm,
  ROUNDING_STEPS,
  roundHandlingForm,
  validateHandlingForm,
} from '@/utils/kitchen/freshHandling';

const NEEDS_QUANTITY = new Set(['ORDER_MORE', 'RETURN']);

/** Chênh có mũi tên và màu: thừa (dương) xanh ▲, thiếu (âm) đỏ ▼, khớp thì 0 xám. */
function Difference({ value }) {
  if (value === 0) return <span className="muted">0</span>;
  const over = value > 0;
  const Icon = over ? CaretUpFilled : CaretDownFilled;
  return (
    <span className={`kb-diff ${over ? 'kb-diff--up' : 'kb-diff--down'}`} title={over ? 'Thừa so với lượng cần' : 'Thiếu so với lượng cần'}>
      <Icon size={12} aria-hidden="true" />
      {`${over ? '+' : '−'}${fmtQty(Math.abs(value))}`}
    </span>
  );
}

/**
 * Kiểm nhận lần 2 theo cân đối: lượng cần của bản lần 2 so với hàng đã nhận lần 1, chọn gọi thêm / trả lại / giữ dùng cho
 * dòng lệch, làm tròn số gọi thêm / trả lại theo bước, in phiếu chênh lệch gửi nhà cung cấp. Bảng chia nhóm thực phẩm như
 * lần 1. Liên hệ nhà cung cấp làm ngoài hệ thống.
 */
export function FreshHandlingCard({ round, campusId, campusName, date, canManage, groupOfFood, onSaved, onStale, blockedAction }) {
  const toast = useToast();
  const [form, setForm] = useState(() => handlingToForm(round));
  const [errors, setErrors] = useState({});
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [saveError, setSaveError] = useState('');
  const [printing, setPrinting] = useState(false);
  const [step, setStep] = useState(ROUNDING_STEPS[0]);
  const sheetRef = useRef(null);
  const canWrite = canManage && round.available && round.lines.length > 0;
  const editable = canWrite && (!round.recorded || editing);
  // Chỉ xem mà chưa ghi nhận thì không hiện gợi ý như quyết định đã chốt
  const decided = editable || round.recorded;
  const slip = decided ? handlingSlipRows(form, round.lines) : [];
  // Dòng xếp theo nhóm thực phẩm như bảng lần 1, STT chạy liền qua các nhóm
  const rows = useMemo(() => {
    let no = 0;
    return groupRoundLines(round.lines, groupOfFood, FOOD_GROUP_LABELS).flatMap((group) =>
      group.rows.map(({ line, index }) => ({ ...line, index, no: ++no, id: line.food.id, groupLabel: group.label })),
    );
  }, [round.lines, groupOfFood]);
  const showResult = round.recorded && !editing;

  const reset = () => {
    setForm(handlingToForm(round));
    setErrors({});
    setEditing(false);
  };
  // Dữ liệu lần kiểm đổi từ BE thì bỏ ô đang nhập
  useEffect(reset, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  const setLine = (index, patch) => {
    setForm((f) => ({ ...f, lines: f.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)) }));
    setErrors({});
  };
  const pickAction = (index, handlingAction) => {
    const difference = Math.abs(differenceOf(round.lines[index]));
    setLine(index, { handlingAction, handlingQty: NEEDS_QUANTITY.has(handlingAction) ? String(difference) : '' });
  };
  const roundAll = () => {
    setForm((f) => roundHandlingForm(f, round.lines, step));
    setErrors({});
  };

  const askConfirm = () => {
    const found = validateHandlingForm(form, round.lines);
    setErrors(found);
    if (Object.keys(found).length) return toast.error('Kiểm tra các ô đánh dấu đỏ.', 'Chưa ghi nhận được');
    setReason('');
    setSaveError('');
    return setConfirming(true);
  };

  const save = async () => {
    if (round.recorded && !reason.trim()) return setSaveError('Nhập lý do sửa lại');
    const body = round.recorded ? { ...form, note: withEditReason(form.note, reason) } : form;
    if (body.note.length > NOTE_MAX) return setSaveError(`Lý do và ghi chú chung dài quá ${NOTE_MAX} ký tự`);
    setSaveError('');
    try {
      const saved = await freshGoodsApi.saveCheckRound({ campusId, date, round: round.round, form: body, lines: round.lines });
      toast.success('Đã ghi nhận kiểm nhận lần 2.');
      setConfirming(false);
      onSaved(saved);
    } catch (err) {
      setSaveError(err.message);
      if (err.status === 409) {
        setConfirming(false);
        toast.error(err, 'Chưa ghi nhận được kiểm nhận');
        onStale();
      }
    }
    return undefined;
  };

  const qty = (value, unit) => `${fmtQty(value)} ${unit}`;
  const columns = [
    { key: 'no', header: 'STT', render: (r) => r.no },
    { key: 'name', header: 'Thực phẩm', className: 'min-w-220 kb-fresh__left', render: (r) => r.food.name },
    {
      key: 'supplier',
      header: 'Nhà cung cấp',
      className: 'kb-fresh__left',
      render: (r) => r.supplier?.name || <span className="muted">—</span>,
    },
    { key: 'need', header: 'Cần (cân đối 2)', className: 'nowrap', render: (r) => qty(r.purchaseExpectedQty, r.food.purchaseUnit) },
    { key: 'first', header: 'Đã nhận lần 1', className: 'nowrap', render: (r) => qty(r.purchaseRound1Qty ?? 0, r.food.purchaseUnit) },
    { key: 'difference', header: 'Chênh', className: 'nowrap', render: (r) => <Difference value={differenceOf(r)} /> },
    { key: 'action', header: 'Xử lý', render: (r) => actionCell(r, r.index) },
    { key: 'quantity', header: 'SL thực tế', render: (r) => quantityCell(r, r.index) },
    ...(showResult
      ? [
          {
            key: 'received',
            header: 'Thực nhận',
            className: 'nowrap',
            render: (r) =>
              r.purchaseReceivedQty == null ? <span className="muted">—</span> : qty(r.purchaseReceivedQty, r.food.purchaseUnit),
          },
          {
            key: 'result',
            header: 'Kết quả',
            render: (r) => (r.result ? <FreshCheckResultBadge status={r.result} /> : <span className="muted">—</span>),
          },
        ]
      : []),
    { key: 'note', header: 'Ghi chú', className: 'kb-fresh__left', render: (r) => noteCell(r, r.index) },
  ];

  return (
    <section className="card" aria-label={FRESH_ROUND_LABELS[round.round]}>
      <div className="card__header row row--between">
        <h2 className="card__title">{FRESH_ROUND_LABELS[round.round]}</h2>
        <FreshRoundStateBadge status={roundState(round)} />
      </div>
      {!round.available && (!round.recorded || blockedAction) && (
        <div className="card__body">
          <LockNote kind="notYet">{round.unavailableReason || 'Lần kiểm này chưa mở.'}</LockNote>
          {blockedAction && <div className="mt-12">{blockedAction}</div>}
        </div>
      )}
      {round.lines.length > 0 && (
        <>
          {editable && (
            <div className="kb-fresh__round">
              <label className="kb-fresh__step text-sm">
                Bước làm tròn kg / lít
                <SelectField className="select" value={String(step)} onChange={(e) => setStep(Number(e.target.value))}>
                  {ROUNDING_STEPS.map((value) => (
                    <option key={value} value={String(value)}>
                      {value.toLocaleString('vi-VN')}
                    </option>
                  ))}
                </SelectField>
              </label>
              <Button variant="primary" onClick={roundAll}>
                Làm tròn số
              </Button>
              <p className="text-sm muted">
                Làm tròn SL gọi thêm / trả lại của hàng mua theo kg, lít về gần nhất theo bước. Gọi thêm tối thiểu 1 bước; trả lại không quá
                số đã nhận lần 1, phần thừa dưới nửa bước chuyển Giữ dùng. Hàng mua theo quả, hộp giữ nguyên.
              </p>
            </div>
          )}
          <DataTable
            className="kb-fresh"
            columns={columns}
            rows={rows}
            groupBy={(r) => r.groupLabel}
            groupLabel={(label, items) => (
              <>
                {label} <span className="muted">· {items.length} thực phẩm</span>
              </>
            )}
            empty={{ title: 'Không có hàng tươi' }}
          />
          <div className="kb-fresh__foot">
            {editable && (
              <TextAreaField
                label="Ghi chú chung"
                rows={2}
                maxLength={NOTE_MAX}
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
            )}
            {!editable && round.note && <p className="text-sm">Ghi chú chung: {round.note}</p>}
            <div className="row row--between mt-12">
              <Button icon={Printer} disabled={!slip.length} onClick={() => setPrinting(true)}>
                In phiếu chênh lệch
              </Button>
              <div className="row gap-2">
                {editing && (
                  <Button icon={X} onClick={reset}>
                    Hủy sửa
                  </Button>
                )}
                {editable && (
                  <Button variant="primary" icon={Save} onClick={askConfirm}>
                    {round.recorded ? 'Lưu kiểm nhận' : 'Ghi nhận kiểm nhận'}
                  </Button>
                )}
                {!editable && canWrite && round.recorded && (
                  <Button icon={Pencil} onClick={() => setEditing(true)}>
                    Sửa kiểm nhận
                  </Button>
                )}
              </div>
            </div>
          </div>
        </>
      )}
      <ConfirmationModal
        open={confirming}
        title={round.recorded ? 'Lưu kiểm nhận đã sửa?' : 'Ghi nhận kiểm nhận?'}
        message={`${slip.length} thực phẩm cần gọi thêm hoặc trả lại. Hãy báo nhà cung cấp theo phiếu chênh lệch.`}
        confirmLabel={round.recorded ? 'Lưu bản sửa' : 'Ghi nhận'}
        error={saveError}
        onConfirm={save}
        onClose={() => setConfirming(false)}
      >
        {round.recorded && (
          <TextAreaField
            label="Lý do sửa lại"
            required
            rows={2}
            maxLength={200}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setSaveError('');
            }}
          />
        )}
      </ConfirmationModal>
      <Modal
        open={printing}
        onClose={() => setPrinting(false)}
        size="print"
        className="print-modal"
        title="Phiếu chênh lệch hàng tươi"
        footer={<PrintToolbar sheetRef={sheetRef} fileBase={`Phieu_chenh_lech_${date}`} onClose={() => setPrinting(false)} />}
      >
        <PrintPaperFit>
          <FreshHandlingSlip ref={sheetRef} rows={slip} date={date} campusName={campusName} />
        </PrintPaperFit>
      </Modal>
    </section>
  );

  // Ô xử lý: sửa được thì chọn gọi thêm / trả lại / giữ dùng; chỉ xem thì hiện lựa chọn đã ghi
  function actionCell(line, i) {
    const row = form.lines[i];
    const error = errors[`lines.${i}.handlingAction`];
    if (!editable)
      return (decided && HANDLING_LABELS[row.handlingAction]) || <span className="muted">{differenceOf(line) === 0 ? 'Đủ' : '—'}</span>;
    return (
      <>
        <SelectField
          className={`select min-w-150 ${error ? 'input--error' : ''}`}
          value={row.handlingAction}
          aria-label={`Xử lý ${line.food.name}`}
          onChange={(e) => pickAction(i, e.target.value)}
        >
          <option value="">{differenceOf(line) === 0 ? 'Đủ' : 'Chọn cách xử lý'}</option>
          {Object.entries(HANDLING_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </SelectField>
        {error && <div className="field__error">{error}</div>}
      </>
    );
  }

  // Ô số lượng gọi thêm / trả lại theo đơn vị mua
  function quantityCell(line, i) {
    const row = form.lines[i];
    const error = errors[`lines.${i}.handlingQty`];
    const unit = line.food.purchaseUnit;
    if (!decided || !NEEDS_QUANTITY.has(row.handlingAction)) return <span className="muted">—</span>;
    if (!editable) return <span className="nowrap">{qty(row.handlingQty, unit)}</span>;
    return (
      <>
        <span className="kb-fresh__qty">
          <TextField
            type="number"
            min="0"
            step="any"
            className={`input kb-num ${error ? 'input--error' : ''}`}
            value={row.handlingQty}
            aria-label={`Số lượng xử lý ${line.food.name}`}
            onChange={(e) => setLine(i, { handlingQty: e.target.value })}
          />
          <span className="muted text-xs">{unit}</span>
        </span>
        {error && <div className="field__error">{error}</div>}
      </>
    );
  }

  // Ghi chú từng dòng: ô nhập khi sửa được, chữ khi chỉ xem
  function noteCell(line, i) {
    if (!editable) return line.note || <span className="muted">—</span>;
    return (
      <TextField
        className="input"
        maxLength={NOTE_MAX}
        value={form.lines[i].note}
        aria-label={`Ghi chú ${line.food.name}`}
        onChange={(e) => setLine(i, { note: e.target.value })}
      />
    );
  }
}
