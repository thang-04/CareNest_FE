import { useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Download, Printer } from '@/components/ui/icons';
import {
  Breadcrumb,
  Button,
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  Pagination,
  paginate,
  PrintPaperFit,
  PrintToolbar,
  SelectField,
} from '@/components';
import { KbCampusFilter, KbDateFilter } from '@/components/kitchen/KitchenFilters';
import { DayBandRow } from '@/components/kitchen/DayBandRow';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { FoodSampleFormPrint } from '@/components/kitchen/FoodSampleFormPrint';
import { SampleDisposalBadge, SampleStatusBadge } from '@/components/kitchen/SampleRecordBadges';
import { useToast } from '@/contexts/ToastContext';
import { useStockCampus } from '@/hooks/kitchen/useDryStock';
import { useDayGroupToggle } from '@/hooks/kitchen/useDayGroupToggle';
import { useFoodSamples } from '@/hooks/kitchen/useKitchenRecords';
import { KITCHEN_RECORD_PAGES, MEAL_SESSION_LABELS } from '@/models/kitchen/kitchenRecordConstants';
import { kitchenRecordsApi } from '@/services/kitchenRecordsApi';
import { daysBefore, isPendingApproval, nextApproval, printableSamples, sameMealCount, sortSamples } from '@/utils/kitchen/kitchenRecords';
import { kitchenCrumbs } from '@/utils/kitchen/breadcrumbs';
import { foodSampleCsvRows } from '@/utils/kitchen/kitchenExport';
import { exportWithPreview } from '@/components/ui/ExportPreview';
import { formatDate, formatDateTime, isIsoDate, todayInput } from '@/utils/format';
import '@/styles/modules/kitchen.css';
import '@/styles/modules/kitchen-records.css';

const DEFAULT_RANGE_DAYS = 30;
const SAMPLE_COLUMNS = 6;

function SampleRow({ sample, sameMeal, busy, onApprove }) {
  const next = nextApproval(sample);
  return (
    <tr>
      <td className="center">
        {MEAL_SESSION_LABELS[sample.session] || sample.session}
        {sameMeal > 1 && <div className="text-xs muted">Bữa có {sameMeal} mẫu</div>}
      </td>
      <td>
        <ul className="kr-dishes">
          {sample.dishes.map((dish) => (
            <li key={dish.id}>{dish.name}</li>
          ))}
        </ul>
        {sample.note && <div className="text-xs muted">{sample.note}</div>}
      </td>
      <td className="center">{formatDateTime(sample.sampledAt)}</td>
      <td className="center">
        <SampleStatusBadge status={sample.status} />
      </td>
      <td className="center">
        <SampleDisposalBadge status={sample.disposalStatus} />
        {sample.disposalStatus !== 'NONE' && sample.disposedAt && (
          <div className="text-xs muted">Hủy lúc {formatDateTime(sample.disposedAt)}</div>
        )}
        {sample.disposalStatus === 'NONE' && sample.disposableFrom && (
          <div className="text-xs muted">Hủy được từ {formatDateTime(sample.disposableFrom)}</div>
        )}
      </td>
      <td className="cell--actions">
        {next && (
          <Button variant="primary" size="sm" icon={Check} loading={busy} onClick={() => onApprove(sample, next)}>
            {next === 'sample' ? 'Duyệt lưu mẫu' : 'Duyệt hủy mẫu'}
          </Button>
        )}
      </td>
    </tr>
  );
}

// Chia trang theo ngày để một ngày không bị cắt qua hai trang
const DAY_PAGE_SIZE = 7;

/**
 * Lưu mẫu thức ăn (`/kitchen/food-samples`): hàng chờ duyệt của điểm trường theo khoảng ngày, duyệt lưu mẫu / duyệt hủy mẫu
 * (nút chỉ hiện khi BE đánh dấu `canApprove`; BE vẫn kiểm quyền) và in biểu mẫu chung từ các bản đã duyệt. Bếp ghi qua App.
 */
export default function FoodSampleQueuePage() {
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const campus = useStockCampus();
  const today = todayInput();
  const to = isIsoDate(params.get('to')) ? params.get('to') : today;
  const from = isIsoDate(params.get('from')) ? params.get('from') : daysBefore(to, DEFAULT_RANGE_DAYS);
  const pendingOnly = params.get('status') === 'pending';
  const samples = useFoodSamples(campus.campusId, from, to);
  const [busyId, setBusyId] = useState('');
  const [printing, setPrinting] = useState(false);
  // Trang gắn với bộ lọc đang xem: đổi điểm trường, khoảng ngày hay "chờ duyệt" thì về trang 1
  const pageKey = `${campus.campusId}|${from}|${to}|${pendingOnly}`;
  const [pageState, setPageState] = useState({ key: pageKey, page: 1 });
  const page = pageState.key === pageKey ? pageState.page : 1;
  const setPage = (next) => setPageState({ key: pageKey, page: next });
  const sheetRef = useRef(null);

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

  const rows = useMemo(() => {
    const sorted = sortSamples(samples.data);
    return pendingOnly ? sorted.filter(isPendingApproval) : sorted;
  }, [samples.data, pendingOnly]);
  // rows đã sắp ngày mới nhất trước, nên gom liên tiếp giữ nguyên thứ tự
  const days = useMemo(() => {
    const byDate = new Map();
    rows.forEach((sample) => {
      if (!byDate.has(sample.date)) byDate.set(sample.date, { date: sample.date, samples: [], pending: 0 });
      const day = byDate.get(sample.date);
      day.samples.push(sample);
      if (isPendingApproval(sample)) day.pending += 1;
    });
    return [...byDate.values()];
  }, [rows]);
  const dayPage = Math.min(page, Math.max(1, Math.ceil(days.length / DAY_PAGE_SIZE)));
  const dayToggle = useDayGroupToggle(pendingOnly);
  const printable = useMemo(() => printableSamples(samples.data), [samples.data]);
  const mealCountOf = useMemo(() => sameMealCount(samples.data), [samples.data]);

  // Duyệt xong bếp không sửa được bản ghi, duyệt hủy có hiệu lực ngay ⇒ hỏi lại trước khi duyệt
  const [asking, setAsking] = useState(null);
  const approve = async (sample, kind) => {
    setBusyId(sample.id);
    try {
      if (kind === 'sample') await kitchenRecordsApi.approveSample(sample.id);
      else await kitchenRecordsApi.approveDisposal(sample.id);
      toast.success(kind === 'sample' ? 'Đã duyệt lưu mẫu.' : 'Đã duyệt hủy mẫu.');
      samples.reload({ silent: true });
    } catch (err) {
      // 403 (không có quyền duyệt ở điểm trường này) và 409 (đã đổi trạng thái) hiện thông điệp BE
      toast.error(err, 'Chưa duyệt được');
      if (err.status === 409) samples.reload({ silent: true });
    } finally {
      setBusyId('');
    }
  };

  const campusName = campus.campuses.find((c) => String(c.id) === String(campus.campusId));
  const printCampus = campusName?.shortName || campusName?.name;

  let body;
  if (campus.error) body = <ErrorState error={campus.error} onRetry={campus.reload} />;
  else if (campus.loading) body = <LoadingState />;
  else if (!campus.campusId)
    body = <EmptyState title="Chưa có điểm trường" description="Tài khoản chưa được gán điểm trường để xem lưu mẫu." />;
  else if (from > to) body = <EmptyState title="Khoảng ngày chưa hợp lệ" description="Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." />;
  else if (samples.error) body = <ErrorState error={samples.error} onRetry={samples.reload} />;
  else if (samples.loading || !samples.data) body = <LoadingState />;
  else if (!rows.length)
    body = (
      <section className="card">
        <EmptyState
          title={pendingOnly ? 'Không có bản lưu mẫu chờ duyệt' : 'Chưa có bản lưu mẫu'}
          description="Bếp ghi lưu mẫu và hủy mẫu trên App; bản ghi hiện ở đây để duyệt."
        />
      </section>
    );
  else
    body = (
      <section className="card">
        <div className="table-wrap">
          <table className="table table--grid kr-table">
            <thead>
              <tr>
                <th className="center">Bữa ăn</th>
                <th>Món lưu mẫu</th>
                <th className="center">Lấy mẫu lúc</th>
                <th className="center">Lưu mẫu</th>
                <th className="center">Hủy mẫu</th>
                <th className="cell--actions">Thao tác</th>
              </tr>
            </thead>
            {paginate(days, dayPage, DAY_PAGE_SIZE).map((day, i) => {
              // Ngày còn bản ghi chờ duyệt tự mở và có nhãn cảnh báo
              const open = dayToggle.isOpen(day.date, i, day.pending > 0);
              return (
                <tbody key={day.date}>
                  <DayBandRow
                    colSpan={SAMPLE_COLUMNS}
                    label={formatDate(day.date)}
                    count={day.samples.length}
                    unit="bản ghi"
                    warning={day.pending > 0 ? `${day.pending} chờ duyệt` : undefined}
                    open={open}
                    onToggle={() => dayToggle.toggle(day.date)}
                  />
                  {open &&
                    day.samples.map((sample) => (
                      <SampleRow
                        key={sample.id}
                        sample={sample}
                        sameMeal={mealCountOf(sample)}
                        busy={busyId === sample.id}
                        onApprove={(sample, kind) => setAsking({ sample, kind })}
                      />
                    ))}
                </tbody>
              );
            })}
          </table>
          <Pagination page={dayPage} total={days.length} onChange={setPage} pageSize={DAY_PAGE_SIZE} unit="ngày" />
        </div>
      </section>
    );

  return (
    <div className="page">
      <Breadcrumb items={kitchenCrumbs(KITCHEN_RECORD_PAGES.foodSamples)} />
      <div className="page__head">
        <div>
          <h1 className="page__title">Lưu mẫu thức ăn</h1>
        </div>
      </div>
      <div className="kb-toolbar">
        <KbDateFilter label="Từ ngày" value={from} max={to} onChange={(next) => setParam('from', next)} />
        <KbDateFilter label="Đến ngày" value={to} min={from} onChange={(next) => setParam('to', next)} />
        {campus.campusId && <KbCampusFilter campusId={campus.campusId} onChange={campus.setCampusId} canPick={campus.canPick} />}
        <label className="date-filter">
          Hiển thị
          <SelectField
            value={pendingOnly ? 'pending' : 'all'}
            onChange={(e) => setParam('status', e.target.value === 'pending' ? 'pending' : '')}
            options={[
              { value: 'all', label: 'Tất cả bản ghi' },
              { value: 'pending', label: 'Chỉ việc chờ duyệt' },
            ]}
          />
        </label>
        <div className="kb-toolbar__end">
          <Button
            icon={Download}
            disabled={!rows.length}
            onClick={() => exportWithPreview(foodSampleCsvRows(rows), `so-luu-mau-${from}-${to}.xlsx`)}
          >
            Xuất Excel
          </Button>
          <Button icon={Printer} disabled={!printable.length} onClick={() => setPrinting(true)}>
            In biểu mẫu
          </Button>
        </div>
      </div>
      {body}
      <ConfirmationModal
        open={!!asking}
        title={asking?.kind === 'sample' ? 'Duyệt lưu mẫu' : 'Duyệt hủy mẫu'}
        message={
          asking?.kind === 'sample'
            ? `Duyệt lưu mẫu ${MEAL_SESSION_LABELS[asking.sample.session] || asking?.sample.session || ''} ngày ${formatDate(asking.sample.date)}? Duyệt xong bếp không sửa được bản ghi này.`
            : `Duyệt hủy mẫu ${MEAL_SESSION_LABELS[asking?.sample.session] || asking?.sample.session || ''} ngày ${formatDate(asking?.sample.date)}? Mẫu được ghi nhận đã hủy, không hoàn tác được.`
        }
        confirmLabel={asking?.kind === 'sample' ? 'Duyệt lưu mẫu' : 'Duyệt hủy mẫu'}
        onConfirm={async () => {
          await approve(asking.sample, asking.kind);
          setAsking(null);
        }}
        onClose={() => setAsking(null)}
      />
      <Modal
        open={printing}
        onClose={() => setPrinting(false)}
        size="print"
        className="print-modal"
        title="Sổ lưu và hủy mẫu thức ăn"
        footer={<PrintToolbar sheetRef={sheetRef} fileBase={`So_luu_mau_${from}_${to}`} onClose={() => setPrinting(false)} />}
      >
        <PrintPaperFit>
          <FoodSampleFormPrint ref={sheetRef} samples={printable} campusName={printCampus} from={from} to={to} />
        </PrintPaperFit>
      </Modal>
    </div>
  );
}
