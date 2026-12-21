import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Breadcrumb, Button, DataTable, EmptyState, ErrorState, LoadingState, Modal, StatusBadge } from '@/components';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { Tabs } from '@/components/ui/Tabs';
import { Printer } from '@/components/ui/icons';
import { PrintPaperFit } from '@/components/print/PrintPaperFit';
import { PrintToolbar } from '@/components/print/PrintToolbar';
import { WeekPicker } from '@/components/form/WeekPicker';
import { KbCampusFilter, KbDateFilter, fmtQty } from '@/components/kitchen/KitchenFilters';
import { ForecastStatusBadge } from '@/components/kitchen/KitchenBadges';
import { FreshForecastPrint } from '@/components/kitchen/FreshForecastPrint';
import { SchoolForecastPrint } from '@/components/kitchen/SchoolForecastPrint';
import { useFoodGroupMap } from '@/hooks/kitchen/useFreshGoods';
import { FOOD_GROUP_LABELS } from '@/models/foodGroups';
import { groupRoundLines } from '@/utils/kitchen/freshGoodsForm';
import { useStockCampus } from '@/hooks/kitchen/useDryStock';
import { ALL_CAMPUSES } from '@/models/kitchen/kitchenConstants';
import { forecastScopePath } from '@/utils/kitchen/forecastScope';
import { ForecastCountsTable, ForecastDryOrderTable, ForecastLinesTable } from '@/components/kitchen/FreshForecastTables';
import { useAuth } from '@/contexts/AuthContext';
import { freshGoodsApi } from '@/services/freshGoodsApi';
import { createMissingSchoolForecasts, groupSchoolOrderBySupplier, schoolCampusStatus } from '@/utils/kitchen/schoolForecast';
import { kitchenCrumbs, KITCHEN_PAGES } from '@/utils/kitchen/breadcrumbs';
import { formatDate, todayInput } from '@/utils/format';
import { addDays, schoolWeekStart } from '@/utils/week';

/** Trang dự trù cả trường của một tuần (mở từ bộ lọc "Cả trường" hoặc nút "Lập bản dự trù tuần" ở Cân đối khẩu phần). */
export function SchoolForecastWorkspace({ date, week, campusId = ALL_CAMPUSES }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const campus = useStockCampus();
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState(false);
  const [saving, setSaving] = useState(false);
  const [results, setResults] = useState(null);
  const [revision, setRevision] = useState(0);
  // null | 'all' (bảng cả trường) | id cơ sở (bản dự trù đã lưu của cơ sở đó)
  const [printing, setPrinting] = useState(null);
  const sheetRef = useRef(null);
  const foodGroups = useFoodGroupMap();
  const lock = useRef(false);
  const mounted = useRef(true);
  const request = { date, periodFrom: week, periodTo: addDays(week, 4) };
  const title = `Dự trù cả trường · ${formatDate(week)} – ${formatDate(request.periodTo)}`;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    freshGoodsApi
      .getSchoolForecast({ date, periodFrom: week, periodTo: addDays(week, 4) })
      .then((next) => {
        if (active) setData(next);
      })
      .catch((err) => {
        if (active) setError(err);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [date, week, revision, user?.id]);

  // Chia nhóm thực phẩm như bảng kiểm nhận hàng tươi; STT chạy liền qua các nhóm
  const grouped = useMemo(() => groupRoundLines(data?.lines || [], foodGroups, FOOD_GROUP_LABELS), [data, foodGroups]);
  const groupedRows = useMemo(() => {
    let no = 0;
    return grouped.flatMap((group) => group.rows.map(({ line }) => ({ ...line, no: ++no, groupLabel: group.label })));
  }, [grouped]);
  // Cơ sở đang xem lấy từ URL: bộ lọc Điểm trường và thanh tab cùng đổi campusId, ở lại màn cả trường (lọc tại chỗ)
  const view = campusId === ALL_CAMPUSES ? 'all' : String(campusId);
  const selectView = (next) => !saving && navigate(forecastScopePath(next, { week, date, school: true }));
  const missing = data?.campuses.filter((campus) => !campus.saved) || [];
  const creatable = missing.filter((campus) => campus.canCreate);
  const create = async () => {
    if (lock.current || !data) return;
    lock.current = true;
    setSaving(true);
    try {
      const next = await createMissingSchoolForecasts({ api: freshGoodsApi, request, campuses: data.campuses });
      if (!mounted.current) return;
      setResults(next);
      setConfirming(false);
      // Ghi nhận từng kết quả ngay cả khi lần nạp tổng hợp sau đó mất kết nối.
      setData((previous) => ({
        ...previous,
        campuses: previous.campuses.map((campus) => {
          const result = next.find((item) => String(item.campusId) === String(campus.campusId));
          return result?.forecast ? { ...campus, saved: true, canCreate: false, reason: null, forecast: result.forecast } : campus;
        }),
      }));
      setRevision((value) => value + 1);
    } finally {
      lock.current = false;
      if (mounted.current) setSaving(false);
    }
  };

  const selected = data?.campuses.find((campus) => String(campus.campusId) === view);
  // Nút in và mở bản của cơ sở đặt cùng thanh hành động đầu trang như khi xem cả trường
  const actions = (
    <>
      {data && !loading && !error && (
        <>
          {missing.length > 0 && (
            <Button
              variant="primary"
              loading={saving}
              disabledReason={!creatable.length ? 'Các cơ sở còn thiếu chưa đủ điều kiện lập dự trù. Xem lý do bên dưới.' : undefined}
              onClick={() => setConfirming(true)}
            >
              Lập dự trù cả trường
            </Button>
          )}
          {view === 'all' && data.lines.length > 0 && (
            <Button icon={Printer} onClick={() => setPrinting('all')}>
              In đặt hàng tươi cả trường
            </Button>
          )}
          {selected?.saved && selected.forecast && (
            <>
              <Button icon={Printer} onClick={() => setPrinting(String(selected.campusId))}>
                In danh sách đặt hàng
              </Button>
              <Link className="btn" to={`/kitchen/forecast/${selected.forecast.id}?campusId=${selected.campusId}`}>
                Mở bản dự trù của cơ sở
              </Link>
            </>
          )}
        </>
      )}
    </>
  );

  const statusTable = data && (
    <DataTable
      rows={data.campuses}
      rowKey="campusId"
      columns={[
        { key: 'name', header: 'Cơ sở' },
        {
          key: 'status',
          header: 'Trạng thái',
          render: (campus) => {
            const status = schoolCampusStatus(campus);
            return status ? <ForecastStatusBadge status={status} /> : <StatusBadge tone="orange" label="Chưa lập" />;
          },
        },
        {
          key: 'period',
          header: 'Kỳ dự trù',
          render: (campus) =>
            campus.forecast ? `${formatDate(campus.forecast.periodFrom)} – ${formatDate(campus.forecast.periodTo)}` : '—',
        },
        { key: 'reason', header: 'Thông tin', render: (campus) => campus.reason || (campus.saved ? 'Đã có bản dự trù' : 'Sẵn sàng lập') },
      ]}
    />
  );

  const body = loading ? (
    <LoadingState text={saving ? 'Đang lập dự trù…' : 'Đang tìm dự trù theo ngày cân đối…'} />
  ) : error ? (
    <ErrorState error={error} onRetry={() => setRevision((value) => value + 1)} />
  ) : !data?.campuses.length ? (
    <EmptyState title="Chưa có cơ sở đang hoạt động" />
  ) : (
    <>
      <p>
        Ngày cân đối: <strong>{formatDate(date)}</strong>. Dự trù được lưu riêng từng cơ sở để kiểm nhận hàng.
      </p>
      {statusTable}
      {missing.length > 0 && (
        <div className="alert alert--warning mt-16" role="status">
          Còn {missing.length} cơ sở chưa có dự trù. Số của cơ sở chưa lập là xem trước, chưa lưu. Lập bổ sung chỉ xử lý cơ sở còn thiếu và
          đủ điều kiện.
        </div>
      )}
      <Tabs
        className="mt-16"
        ariaLabel="Phạm vi dự trù"
        value={view}
        onChange={selectView}
        items={[
          { key: 'all', label: 'Cả trường' },
          ...data.campuses.map((campus) => ({ key: String(campus.campusId), label: campus.name })),
        ]}
      />
      {view === 'all' ? (
        <section className="card mt-16">
          <div className="card__header">
            <div>
              <div className="card__title">Hàng tươi cả trường</div>
              <div className="text-sm muted">
                Tổng trong kỳ đang xem{missing.length ? ', gồm số xem trước của cơ sở chưa lập' : ''}. Xem nhà cung cấp và hàng khô trong
                từng cơ sở.
              </div>
            </div>
          </div>
          <DataTable
            rows={groupedRows}
            rowKey={(line) => line.food.id}
            groupBy={(line) => line.groupLabel}
            groupLabel={(label, items) => (
              <>
                {label} <span className="muted">· {items.length} thực phẩm</span>
              </>
            )}
            columns={[
              { key: 'no', header: 'STT', className: 'num', render: (line) => line.no },
              { key: 'food', header: 'Thực phẩm', render: (line) => line.food.name },
              { key: 'total', header: 'Tổng lượng', className: 'num', render: (line) => fmtQty(line.purchaseTotal) },
              { key: 'unit', header: 'Đơn vị', render: (line) => line.food.purchaseUnit },
              ...data.days.map((day) => ({
                key: day.date,
                header: formatDate(day.date),
                className: 'num',
                render: (line) => {
                  const qty = line.byDate.find((cell) => cell.date === day.date)?.purchaseQuantity;
                  return qty == null ? '—' : fmtQty(qty);
                },
              })),
            ]}
          />
        </section>
      ) : selected?.forecast ? (
        <div className="mt-16">
          <p>
            <strong>{selected.name}</strong> · {formatDate(selected.forecast.periodFrom)} – {formatDate(selected.forecast.periodTo)}
            {!selected.saved && ' · Xem trước, chưa lưu'}
          </p>
          <ForecastCountsTable counts={selected.forecast.counts} />
          <h3 className="mt-16">Hàng tươi cần đặt</h3>
          <ForecastLinesTable forecast={selected.forecast} />
          <h3 className="mt-16">Hàng khô đặt cho kỳ của cơ sở</h3>
          <ForecastDryOrderTable lines={selected.forecast.dryOrder} />
        </div>
      ) : (
        <EmptyState title="Chưa có dự trù" description={selected?.reason} />
      )}
    </>
  );

  const printCampus = data?.campuses.find((campus) => String(campus.campusId) === printing && campus.saved);
  const dialogs = (
    <>
      <Modal
        open={printing === 'all' || !!printCampus}
        onClose={() => setPrinting(null)}
        size="print"
        className="print-modal"
        title={printCampus ? `Danh sách đặt hàng · ${printCampus.name}` : 'Đặt hàng tươi cả trường'}
        footer={
          <PrintToolbar
            sheetRef={sheetRef}
            orientation="landscape"
            fileBase={printCampus ? `Dat_hang_${printCampus.forecast.periodFrom}` : `Hang_tuoi_ca_truong_${week}`}
            onClose={() => setPrinting(null)}
          />
        }
      >
        <PrintPaperFit>
          {printCampus ? (
            <FreshForecastPrint ref={sheetRef} forecast={printCampus.forecast} campusName={printCampus.name} />
          ) : (
            data && (
              <SchoolForecastPrint
                ref={sheetRef}
                days={data.days}
                suppliers={groupSchoolOrderBySupplier(data.campuses)}
                periodFrom={week}
                periodTo={request.periodTo}
              />
            )
          )}
        </PrintPaperFit>
      </Modal>
      <ConfirmationModal
        open={confirming}
        title="Lập dự trù cả trường?"
        message={`Lập bổ sung cho: ${creatable.map((campus) => campus.name).join(', ')}. Giữ nguyên các bản đã có. Mỗi cơ sở có kết quả riêng.`}
        confirmLabel="Xác nhận lập"
        onConfirm={create}
        onClose={() => setConfirming(false)}
      />
      <Modal
        open={!!results}
        title="Kết quả lập dự trù"
        onClose={() => setResults(null)}
        footer={
          <Button variant="primary" onClick={() => setResults(null)}>
            Đã hiểu
          </Button>
        }
      >
        {results?.map((result) => (
          <div
            key={result.campusId}
            className={`alert alert--${['saved', 'existing'].includes(result.status) ? 'success' : 'danger'} mb-12`}
            role="status"
          >
            <strong>{result.name}: </strong>
            {result.message}
          </div>
        ))}
        {results?.some((result) => result.status === 'error') && (
          <p>Có thể bấm Lập dự trù cả trường để thử lại phần chưa thành công. Hệ thống kiểm tra bản đã có trước khi lập.</p>
        )}
      </Modal>
    </>
  );

  return (
    <div className="page">
      <Breadcrumb items={kitchenCrumbs(KITCHEN_PAGES.forecast, title)} />
      <div className="kb-toolbar">
        <KbCampusFilter campusId={view} canPick={campus.canPick} campuses={campus.campuses} allLabel="Cả trường" onChange={selectView} />
        <WeekPicker
          value={week}
          thisWeek={schoolWeekStart(todayInput())}
          disabled={saving}
          onChange={(next) => navigate(forecastScopePath(view, { week: next, date, school: true }))}
        />
        <KbDateFilter value={date} onChange={(next) => !saving && navigate(forecastScopePath(view, { date: next, school: true }))} />
      </div>
      <div className="page-actions">
        <Link className="btn" to={`/menu/nutrition?week=${week}&date=${date}&round=1`}>
          Về cân đối khẩu phần
        </Link>
        {actions}
      </div>
      {body}
      {dialogs}
    </div>
  );
}
