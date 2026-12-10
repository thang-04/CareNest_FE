import { useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Printer, Save, Trash2 } from '@/components/ui/icons';
import {
  Breadcrumb,
  Button,
  ConfirmationModal,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PrintPaperFit,
  PrintToolbar,
  TextField,
} from '@/components';
import {
  ForecastCountsTable,
  ForecastDryCard,
  ForecastDryOrderTable,
  ForecastLinesTable,
  ForecastSupplierDiffTable,
} from '@/components/kitchen/FreshForecastTables';
import { FreshForecastPrint } from '@/components/kitchen/FreshForecastPrint';
import { ForecastStatusBadge } from '@/components/kitchen/KitchenBadges';
import { useToast } from '@/contexts/ToastContext';
import { useFreshForecast } from '@/hooks/kitchen/useFreshGoods';
import { freshGoodsApi } from '@/services/freshGoodsApi';
import { NOTE_MAX } from '@/models/kitchen/kitchenConstants';
import { kitchenCrumbs, KITCHEN_PAGES } from '@/utils/kitchen/breadcrumbs';
import { personName } from '@/utils/kitchen/stockLots';
import { formatDate, formatDateTime, todayInput } from '@/utils/format';

// Giá trị ô sửa ban đầu của bản nháp; hàng khô đã sửa và lưu trước đó (`dryOrderEdited`) coi như đã chạm để không bị gửi null
export const draftEditValues = (forecast) => ({
  note: forecast?.note || '',
  dryOrder: forecast?.dryOrder || [],
  dryTouched: !!forecast?.dryOrderEdited,
});

// dryOrder null ⇒ BE quay về gợi ý theo cân đối; chỉ gửi mảng khi PHT đã sửa lượng hàng khô
export const draftUpdateBody = (values) => ({ note: values.note, dryOrder: values.dryTouched ? values.dryOrder : null });

/**
 * Một bản dự trù: Nháp thì sửa ghi chú + lượng hàng khô đặt, chốt (có xác nhận), xóa; Đã chốt thì chỉ xem, in và báo chênh lệch
 * cần báo NCC do BE tính. Nút sửa/chốt theo cờ `canManage`, nút xóa theo cờ `deletable` của BE.
 */
export function FreshForecastDetail({ campus }) {
  const { id } = useParams();
  const navigate = useNavigate();
  const toast = useToast();
  const forecastQ = useFreshForecast(id);
  const forecast = forecastQ.data;
  const [printing, setPrinting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');
  // Bản sửa đang gõ; null = chưa sửa gì
  const [edit, setEdit] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const sheetRef = useRef(null);

  const campusId = forecast ? String(forecast.campusId) : campus.campusId;
  const listPath = `/kitchen/forecast${campusId ? `?campusId=${campusId}` : ''}`;
  const campusName = campus.campuses.find((c) => String(c.id) === campusId);
  const title = forecast ? `Bản dự trù ${formatDate(forecast.periodFrom)} – ${formatDate(forecast.periodTo)}` : 'Bản dự trù';
  const isDraft = forecast?.status === 'DRAFT';
  const editable = isDraft && !!forecast.canManage;
  const values = edit || draftEditValues(forecast);
  const missingBalance = isDraft ? forecast.days.filter((d) => d.balanceMissing) : [];

  const change = (patch) => setEdit({ ...values, ...patch });
  const changeDry = (i, value) => {
    change({ dryOrder: values.dryOrder.map((line, j) => (j === i ? { ...line, purchaseQuantity: value } : line)), dryTouched: true });
    setErrors((e) => ({ ...e, [`dryOrder.${i}`]: undefined }));
  };

  const save = async () => {
    setSaving(true);
    try {
      const saved = await freshGoodsApi.updateForecast(id, draftUpdateBody(values));
      forecastQ.setData(saved);
      setEdit(null);
      setErrors({});
      toast.success('Đã lưu bản dự trù nháp.');
    } catch (err) {
      if (err.details && typeof err.details === 'object') setErrors(err.details);
      toast.error(err, 'Chưa lưu được bản dự trù');
    } finally {
      setSaving(false);
    }
  };

  const confirm = async () => {
    try {
      const saved = await freshGoodsApi.confirmForecast(id);
      forecastQ.setData(saved);
      setConfirming(false);
      toast.success('Đã chốt bản dự trù.');
    } catch (err) {
      setConfirmError(err.message);
      // BE chặn vì dữ liệu đã đổi (vd. mất cân đối lần 1): tải lại ngầm để màn hiện đúng, giữ lỗi trong hộp
      forecastQ.reload({ silent: true });
    }
  };

  const remove = async () => {
    try {
      await freshGoodsApi.deleteForecast(id);
      toast.success('Đã xóa bản dự trù.');
      setDeleting(false);
      navigate(listPath, { replace: true });
    } catch (err) {
      setDeleteError(err.message);
    }
  };

  let confirmBlocked;
  if (missingBalance.length) confirmBlocked = `Cân đối lần 1 các ngày: ${missingBalance.map((d) => formatDate(d.date)).join(', ')}`;
  else if (edit) confirmBlocked = 'Lưu thay đổi trước khi chốt';
  // Kỳ đã qua thì không chốt được nữa
  else if (forecast?.periodTo && forecast.periodTo < todayInput()) confirmBlocked = 'Kỳ đã qua, không chốt được';

  let content;
  if (forecastQ.error) content = <ErrorState error={forecastQ.error} onRetry={forecastQ.reload} />;
  else if (forecastQ.loading || !forecast) content = <LoadingState />;
  else
    content = (
      <>
        <p className="text-sm muted mb-16">
          Lập{personName(forecast.createdBy) ? ` bởi ${personName(forecast.createdBy)}` : ''} lúc {formatDateTime(forecast.createdAt)}.
          {!isDraft && (
            <>
              {' '}
              Đã chốt{personName(forecast.confirmedBy) ? ` bởi ${personName(forecast.confirmedBy)}` : ''} lúc{' '}
              {formatDateTime(forecast.confirmedAt)}.
            </>
          )}
          {!editable && forecast.note && <> Ghi chú: {forecast.note}</>}
        </p>
        {isDraft && (
          <div className="alert alert--info mb-16">Bản nháp: số tự cập nhật theo cân đối lần 1. Soát xong bấm Chốt rồi gửi NCC.</div>
        )}
        {missingBalance.length > 0 && (
          <div className="alert alert--warning mb-16" role="alert">
            <div>
              <b>Chưa cân đối khẩu phần lần 1, chưa chốt được:</b>
              <ul>
                {missingBalance.map((d) => (
                  <li key={d.date}>{formatDate(d.date)}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {!isDraft && forecast.supplierDiffs.length > 0 && (
          <section className="card mb-16">
            <div className="alert alert--warning mb-16" role="alert">
              ⚠ Cân đối đã đổi sau khi chốt — cần báo NCC:
            </div>
            <ForecastSupplierDiffTable diffs={forecast.supplierDiffs} />
          </section>
        )}
        {editable && (
          <section className="card mb-16">
            <div className="card__header">
              <div className="card__title">Ghi chú</div>
            </div>
            <TextField
              value={values.note}
              maxLength={NOTE_MAX}
              error={errors.note}
              aria-label="Ghi chú bản dự trù"
              placeholder={`Không bắt buộc, tối đa ${NOTE_MAX} ký tự`}
              onChange={(e) => change({ note: e.target.value })}
            />
          </section>
        )}
        {forecast.counts.length > 0 && (
          <section className="card mb-16">
            <div className="card__header">
              <div className="card__title">Số trẻ theo nhóm tuổi</div>
            </div>
            <ForecastCountsTable counts={forecast.counts} />
          </section>
        )}
        <section className="card mb-16">
          <div className="card__header">
            <div className="card__title">Hàng tươi cần đặt</div>
          </div>
          {forecast.lines.length ? (
            <ForecastLinesTable forecast={forecast} />
          ) : (
            <EmptyState
              title="Kỳ này chưa có thực phẩm tươi cần đặt"
              description="Kiểm tra thực đơn của các ngày trong kỳ đã được lập chưa."
            />
          )}
        </section>
        <section className="card mb-16">
          <div className="card__header">
            <div>
              <div className="card__title">Hàng khô đặt cho kỳ</div>
              <div className="text-sm muted">
                {isDraft
                  ? 'Gợi ý theo phần thiếu; sửa được khi còn nháp (0 = không đặt).'
                  : 'Lượng chốt cùng bản dự trù; dùng để in và đối chiếu khi lập phiếu nhập hàng khô.'}
              </div>
            </div>
          </div>
          {values.dryOrder.length ? (
            <ForecastDryOrderTable lines={values.dryOrder} editable={editable} errors={errors} onChange={changeDry} />
          ) : (
            <EmptyState title="Không đặt hàng khô cho kỳ này" description="Kho khô đủ hoặc lượng đặt để 0." />
          )}
        </section>
        <ForecastDryCard forecast={forecast} />
      </>
    );

  return (
    <div className="page">
      <Breadcrumb items={kitchenCrumbs(KITCHEN_PAGES.forecast, title)} />
      <div className="page__head">
        <h1 className="page__title">{title}</h1>
        {forecast && <ForecastStatusBadge status={forecast.status} />}
      </div>
      {content}
      <div className="page-actions">
        <Link className="btn" to={listPath}>
          <ArrowLeft size={16} /> Quay lại
        </Link>
        {forecast && (
          <div className="row">
            {forecast.deletable && (
              <Button variant="outline-danger" icon={Trash2} onClick={() => setDeleting(true)}>
                Xóa bản dự trù
              </Button>
            )}
            <Button icon={Printer} disabled={!forecast.lines.length && !forecast.dryOrder.length} onClick={() => setPrinting(true)}>
              {isDraft ? 'In danh sách đặt hàng (nháp)' : 'In danh sách đặt hàng'}
            </Button>
            {editable && (
              <>
                <Button icon={Save} loading={saving} disabled={!edit} onClick={save}>
                  Lưu
                </Button>
                <Button variant="primary" icon={CheckCircle2} disabledReason={confirmBlocked} onClick={() => setConfirming(true)}>
                  Chốt bản dự trù
                </Button>
              </>
            )}
          </div>
        )}
      </div>

      {forecast && (
        <Modal
          open={printing}
          onClose={() => setPrinting(false)}
          size="print"
          className="print-modal"
          title="Danh sách đặt hàng"
          footer={<PrintToolbar sheetRef={sheetRef} fileBase={`Dat_hang_${forecast.periodFrom}`} onClose={() => setPrinting(false)} />}
        >
          <PrintPaperFit>
            <FreshForecastPrint ref={sheetRef} forecast={forecast} campusName={campusName?.shortName || campusName?.name} />
          </PrintPaperFit>
        </Modal>
      )}
      <ConfirmationModal
        open={confirming}
        title="Chốt bản dự trù?"
        message="Sau khi chốt, số không đổi nữa và dùng để kiểm nhận lần 1. Thay đổi sau đó bạn báo NCC qua điện thoại."
        confirmLabel="Chốt bản dự trù"
        error={confirmError}
        onConfirm={confirm}
        onClose={() => {
          setConfirming(false);
          setConfirmError('');
        }}
      />
      <ConfirmationModal
        open={deleting}
        danger
        title="Xóa bản dự trù?"
        message="Bản dự trù bị xóa hẳn. Lần kiểm nhận hàng tươi đã ghi nhận không bị ảnh hưởng."
        confirmLabel="Xóa bản dự trù"
        error={deleteError}
        onConfirm={remove}
        onClose={() => {
          setDeleting(false);
          setDeleteError('');
        }}
      />
    </div>
  );
}
