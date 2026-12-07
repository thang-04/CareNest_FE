import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, PackageX, Plus, Trash2 } from '@/components/ui/icons';
import { useToast } from '@/contexts/ToastContext';
import { useLots, useStockCampus } from '@/hooks/kitchen/useDryStock';
import {
  Breadcrumb,
  Button,
  ConfirmationModal,
  DataTable,
  EmptyState,
  ErrorState,
  FormField,
  LoadingState,
  SearchSelect,
  SelectField,
  TextAreaField,
  TextField,
} from '@/components';
import { fmtQty } from '@/components/kitchen/KitchenFilters';
import { dryStockApi } from '@/services/dryStockApi';
import { validateStockDisposal } from '@/utils/kitchen/kitchenValidation';
import { kitchenCrumbs, KITCHEN_PAGES } from '@/utils/kitchen/breadcrumbs';
import { formatDate, todayInput } from '@/utils/format';
import { DISPOSAL_LABEL, DISPOSAL_REASON_HINTS, NOTE_MAX } from '@/models/kitchen/kitchenConstants';
import '@/styles/modules/kitchen.css';

const emptyLine = () => ({ key: Math.random().toString(36).slice(2), lotId: '', qty: '' });

const COPY = {
  intro: 'Xuất khỏi kho lô đã hết hạn hoặc lô còn hạn bị hư hỏng (ẩm mốc, côn trùng, bao bì rách, đổ vỡ, trả lại nhà cung cấp), kèm lý do.',
  emptyTitle: 'Không có lô còn tồn',
  emptyDesc: 'Điểm trường đã chọn không có lô nào còn tồn để xuất.',
  confirmTitle: 'Xác nhận xuất kho hết hạn, hư hỏng?',
  confirmMessage: 'Số lượng xuất được trừ khỏi từng lô và tồn kho của điểm trường. Phiếu đã xác nhận không sửa được.',
  done: 'đã xuất kho và trừ tồn',
};

/**
 * Phiếu xuất hủy kho khô kèm lý do (BE NUT-30): lô hết hạn hoặc hư hỏng. BE quyết định hợp lệ (tồn, quyền); form chỉ
 * nhắc ô thiếu.
 */
export default function StockDisposalFormPage() {
  const copy = COPY;
  const title = DISPOSAL_LABEL;
  const toast = useToast();
  const navigate = useNavigate();
  // Điểm trường theo URL hoặc tài khoản, không có thì điểm đầu tiên (Hiệu trưởng toàn trường không gắn điểm trường nào)
  const { campusId, setCampusId, campuses } = useStockCampus();
  const [form, setForm] = useState(() => ({ reason: '', lines: [emptyLine()] }));
  const [errors, setErrors] = useState({});
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);

  const lots = useLots({ campusId });
  const backTo = `/kitchen/dry-stock${campusId ? `?campusId=${campusId}` : ''}`;
  const today = todayInput();

  // Lô BE (tồn theo đơn vị gốc, kèm bản theo đơn vị mua) -> dòng chọn: tồn và số xuất hiện theo đơn vị mua
  const stockLots = useMemo(
    () =>
      (lots.data || []).map((l) => ({
        ...l,
        foodName: l.food?.name || '',
        unit: l.food?.purchaseUnit || '',
        qty: l.purchaseRemaining,
        expired: !!l.expiryDate && l.expiryDate < today,
      })),
    [lots.data, today],
  );
  const lotById = useMemo(() => Object.fromEntries(stockLots.map((l) => [l.id, l])), [stockLots]);
  // Xuất hủy nhận mọi lô còn tồn (hết hạn hoặc hư hỏng)
  const eligible = stockLots;
  const pickedIds = new Set(form.lines.map((l) => l.lotId).filter(Boolean));
  const optionsFor = (line) =>
    eligible
      .filter((l) => l.id === line.lotId || !pickedIds.has(l.id))
      .map((l) => ({
        value: l.id,
        label: `${l.foodName} · Lô ${l.lotNo || '—'} · tồn ${fmtQty(l.qty)} ${l.unit}${l.expired ? ' · đã hết hạn' : ''}`,
      }));

  const setField = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };
  // Đổi điểm trường ⇒ tập lô đổi theo, bỏ các dòng đã chọn
  const changeCampus = (id) => {
    setCampusId(id);
    setForm((f) => ({ ...f, lines: [emptyLine()] }));
    setErrors({});
  };
  const setLine = (index, patch) => {
    setForm((f) => ({ ...f, lines: f.lines.map((l, i) => (i === index ? { ...l, ...patch } : l)) }));
    setErrors((e) => ({ ...e, [`lines.${index}.lotId`]: undefined, [`lines.${index}.qty`]: undefined, lines: undefined }));
  };
  // Chọn lô ⇒ điền sẵn toàn bộ tồn của lô (xuất hủy thường xuất hết lô), người dùng sửa lại được
  const pickLot = (index, lotId) => setLine(index, { lotId, qty: lotById[lotId] ? String(lotById[lotId].qty) : '' });
  const removeLine = (index) => {
    setForm((f) => ({ ...f, lines: f.lines.filter((_, i) => i !== index) }));
    setErrors({});
  };

  const openConfirm = () => {
    const found = validateStockDisposal(form, { lotById });
    setErrors(found);
    if (Object.keys(found).length) toast.error('Kiểm tra lại các ô được đánh dấu đỏ.', 'Chưa lập được phiếu');
    else setConfirming(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      const record = await dryStockApi.createDisposal({ ...form, campusId }, lotById);
      toast.success(`Phiếu ${record.code} ${copy.done}.`);
      navigate(backTo);
    } catch (err) {
      if (err.details) setErrors(err.details);
      toast.error(err, 'Không lập được phiếu');
    } finally {
      setConfirming(false);
      setSaving(false);
    }
  };

  const pickedCount = form.lines.filter((l) => l.lotId).length;
  const totalQty = form.lines.reduce((n, l) => n + (Number(l.qty) > 0 ? Number(l.qty) : 0), 0);
  const noLots = !lots.loading && eligible.length === 0;

  const columns = [
    {
      key: 'lot',
      header: (
        <>
          Lô <span className="req">*</span>
        </>
      ),
      className: 'min-w-220',
      render: (line) => {
        const i = form.lines.indexOf(line);
        return (
          <>
            <SearchSelect
              options={optionsFor(line)}
              value={line.lotId}
              onChange={(v) => pickLot(i, v)}
              placeholder="Chọn lô"
              ariaLabel={`Lô dòng ${i + 1}`}
              error={!!errors[`lines.${i}.lotId`]}
            />
            {errors[`lines.${i}.lotId`] && (
              <div className="field__error kb-cell-error" role="alert">
                {errors[`lines.${i}.lotId`]}
              </div>
            )}
          </>
        );
      },
    },
    {
      key: 'expiry',
      header: 'Hạn sử dụng',
      className: 'center nowrap',
      render: (line) => (lotById[line.lotId] ? formatDate(lotById[line.lotId].expiryDate) : <span className="muted">—</span>),
    },
    {
      key: 'stock',
      header: 'Tồn của lô',
      className: 'num nowrap',
      render: (line) => {
        const lot = lotById[line.lotId];
        return lot ? `${fmtQty(lot.qty)} ${lot.unit}` : <span className="muted">—</span>;
      },
    },
    {
      key: 'qty',
      header: (
        <>
          Số lượng xuất <span className="req">*</span>
        </>
      ),
      render: (line) => {
        const i = form.lines.indexOf(line);
        return (
          <div className="kb-qty-cell">
            <div className="kb-qty-row">
              <TextField
                type="number"
                min="0"
                step="any"
                className={`input kb-num ${errors[`lines.${i}.qty`] ? 'input--error' : ''}`}
                value={line.qty}
                onChange={(e) => setLine(i, { qty: e.target.value })}
                aria-label={`Số lượng xuất dòng ${i + 1}`}
              />
              <span className="muted text-xs">{lotById[line.lotId]?.unit || ''}</span>
            </div>
            {errors[`lines.${i}.qty`] && (
              <div className="field__error" role="alert">
                {errors[`lines.${i}.qty`]}
              </div>
            )}
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Thao tác',
      className: 'cell--actions',
      render: (line) => {
        const i = form.lines.indexOf(line);
        return (
          <Button
            variant="icon"
            onClick={() => removeLine(i)}
            disabled={form.lines.length === 1}
            title="Xóa dòng"
            aria-label={`Xóa dòng ${i + 1}`}
          >
            <Trash2 size={16} />
          </Button>
        );
      },
    },
  ];

  let linesBody;
  if (lots.error) linesBody = <ErrorState error={lots.error} onRetry={lots.reload} />;
  else if (lots.loading) linesBody = <LoadingState />;
  else if (noLots) linesBody = <EmptyState title={copy.emptyTitle} description={copy.emptyDesc} />;
  else linesBody = <DataTable columns={columns} rows={form.lines} rowKey="key" />;

  return (
    <div className="page">
      <Breadcrumb items={kitchenCrumbs(KITCHEN_PAGES.dryStock, title)} />
      <div className="page__head">
        <h1 className="page__title">{title}</h1>
      </div>
      <div className="alert alert--info mb-16" role="note">
        {copy.intro}
      </div>
      <div className="page-actions page-actions--top">
        <Link className="btn" to={backTo}>
          <ArrowLeft size={16} /> Quay lại
        </Link>
        <div className="kb-actions-main">
          <span className="kb-actions-total">
            {pickedCount} lô · Tổng số lượng <b>{fmtQty(totalQty)}</b>
          </span>
          <Button variant="primary" icon={PackageX} loading={saving} disabled={lots.loading || !!lots.error} onClick={openConfirm}>
            Xác nhận xuất kho
          </Button>
        </div>
      </div>

      <div className="card wizard-card">
        <div className="card__header">
          <div className="card__title">Thông tin phiếu</div>
        </div>
        <div className="card__body grid-2">
          <FormField label="Điểm trường" required>
            <SelectField className="select" value={campusId} onChange={(e) => changeCampus(e.target.value)}>
              {campuses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortName || c.name}
                </option>
              ))}
            </SelectField>
          </FormField>
          <div className="kb-field--full">
            <FormField label="Lý do" required error={errors.reason} hint={`${form.reason.length}/${NOTE_MAX} ký tự`}>
              <TextAreaField
                className="textarea"
                rows={2}
                value={form.reason}
                maxLength={NOTE_MAX}
                onChange={(e) => setField('reason', e.target.value)}
                placeholder={DISPOSAL_REASON_HINTS[0]}
              />
            </FormField>
            <div className="kb-reason-hints">
              <span className="text-sm muted">Gợi ý:</span>
              {DISPOSAL_REASON_HINTS.map((hint) => (
                <Button key={hint} size="sm" onClick={() => setField('reason', hint)}>
                  {hint}
                </Button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="card wizard-card mt-16">
        <div className="card__header row row--between">
          <div className="card__title">Lô xuất kho</div>
          <Button
            size="sm"
            icon={Plus}
            onClick={() => setForm((f) => ({ ...f, lines: [...f.lines, emptyLine()] }))}
            disabled={noLots || form.lines.length >= eligible.length}
          >
            Thêm lô
          </Button>
        </div>
        {errors.lines && <div className="field__error kb-card-error">{errors.lines}</div>}
        {linesBody}
      </div>

      <ConfirmationModal
        open={confirming}
        title={copy.confirmTitle}
        message={copy.confirmMessage}
        confirmLabel="Xác nhận xuất kho"
        onConfirm={save}
        onClose={() => setConfirming(false)}
      />
    </div>
  );
}
