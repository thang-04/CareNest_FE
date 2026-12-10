import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ShoppingBasket } from '@/components/ui/icons';
import { Button, ConfirmationModal, EmptyState, ErrorState, LoadingState, PageHeader } from '@/components';
import { useAuth } from '@/contexts/AuthContext';
import { useGuardedNavigate } from '@/hooks/useLeaveGuard';
import { roundOneForecastTarget, roundTwoBalanceTarget } from '@/utils/kitchen/freshBalanceNavigation';
// import { DryIntakeCard } from '@/components/kitchen/DryIntakeCard';
import { FreshRoundCard } from '@/components/kitchen/FreshRoundCard';
import { FreshHandlingCard } from '@/components/kitchen/FreshHandlingCard';
import { KbCampusFilter, KbDateFilter } from '@/components/kitchen/KitchenFilters';
import { useStockCampus } from '@/hooks/kitchen/useDryStock';
import { useFoodGroupMap, useFreshCheck } from '@/hooks/kitchen/useFreshGoods';
import { FRESH_ROUND_LABELS } from '@/models/kitchen/kitchenConstants';
import { kitchenCrumbs, KITCHEN_PAGES } from '@/utils/kitchen/breadcrumbs';
import { formatDate, isIsoDate, todayInput } from '@/utils/format';
import '@/styles/modules/kitchen.css';

/**
 * Kiểm nhận hàng tươi trên BE (`/kitchen/fresh-receipts`): hàng tươi hai lần trong ngày — lần 1 so bản dự trù, lần 2 so
 * bản cân đối lần 2 (xử lý chênh lệch) hoặc suất đã xác nhận — và các đợt hàng khô giao trong ngày (so lượng đặt của bản dự trù). Chọn ngày và điểm trường (?date=&campusId=); lần nào mở được, số cần nhận, quyền ghi đều do BE trả.
 */
export default function FreshCheckPage() {
  const [params, setParams] = useSearchParams();
  const { user } = useAuth();
  const navigate = useGuardedNavigate();
  const [balanceRequest, setBalanceRequest] = useState(null);
  const campus = useStockCampus();
  const date = isIsoDate(params.get('date')) ? params.get('date') : todayInput();
  const check = useFreshCheck(campus.campusId, date);
  const foodGroups = useFoodGroupMap();

  const balanceAction = (round) => {
    const forecastTarget = roundOneForecastTarget(round, campus.campusId);
    if (forecastTarget) return <Button onClick={() => navigate(forecastTarget)}>Mở bản dự trù để chốt</Button>;
    const target = roundTwoBalanceTarget(round, date, user);
    return target ? <Button onClick={() => setBalanceRequest({ target, date })}>Cân đối lần 2</Button> : null;
  };

  const setDate = (next) =>
    setParams(
      (prev) => {
        const p = new URLSearchParams(prev);
        p.set('date', next);
        return p;
      },
      { replace: true },
    );

  let body;
  if (campus.error) body = <ErrorState error={campus.error} onRetry={campus.reload} />;
  else if (campus.loading) body = <LoadingState />;
  else if (!campus.campusId)
    body = <EmptyState title="Chưa có điểm trường" description="Tài khoản chưa được gán điểm trường để kiểm nhận hàng." />;
  else if (check.error) body = <ErrorState error={check.error} onRetry={check.reload} />;
  else if (check.loading || !check.data) body = <LoadingState />;
  else {
    const freshClosed = check.data.rounds.every((r) => !r.available && !r.recorded && !r.lines.length);
    body = (
      <div className="kb-stack">
        {check.data.canManage && check.data.lockReason === 'NOT_TODAY' && (
          <div className="alert alert--info" role="status">
            Kiểm nhận chỉ ghi hoặc sửa trong ngày nhận hàng; ngày này chỉ xem.
          </div>
        )}
        {check.data.canManage && check.data.lockReason === 'M1_SIGNED' && (
          <div className="alert alert--info" role="status">
            Biên bản M1 hàng tươi của ngày đã ký nên kiểm nhận bị khóa. Muốn sửa, bấm Sửa lại ở{' '}
            <Link to={`/kitchen/inspections?date=${date}&campusId=${campus.campusId}&form=fresh`}>biên bản M1 tươi</Link>.
          </div>
        )}
        {freshClosed ? (
          // Cả hai lần hàng tươi chưa mở: một thẻ giải thích điều kiện của từng lần thay vì hai thẻ trống giống nhau
          <section className="card">
            <EmptyState
              title="Chưa có lần kiểm nhận hàng tươi nào mở trong ngày này"
              action={
                balanceAction(check.data.rounds.find((round) => round.round === 1)) ||
                balanceAction(check.data.rounds.find((round) => round.round === 2))
              }
              description={
                <ul className="kb-reasons">
                  {check.data.rounds.map((r) => (
                    <li key={r.round}>
                      <b>{FRESH_ROUND_LABELS[r.round]}:</b> {r.unavailableReason || 'chưa mở.'}
                    </li>
                  ))}
                </ul>
              }
            />
          </section>
        ) : (
          check.data.rounds.map((round) => {
            const common = {
              round,
              campusId: campus.campusId,
              date,
              canManage: check.data.canManage && check.data.editable !== false,
              onSaved: check.setData,
              onStale: () => check.reload({ silent: true }),
              blockedAction: balanceAction(round),
            };
            // Lần 2 theo cân đối: xử lý chênh lệch thay cho chọn đủ / thiếu / thừa
            return round.handlingRequired ? (
              <FreshHandlingCard
                key={round.round}
                {...common}
                groupOfFood={foodGroups}
                campusName={campus.campuses?.find((c) => String(c.id) === String(campus.campusId))?.name}
              />
            ) : (
              <FreshRoundCard key={round.round} {...common} groupOfFood={foodGroups} />
            );
          })
        )}
        {/* Tạm ẩn: hàng khô nhập qua Phiếu nhập, màn này chỉ kiểm hàng tươi. Bỏ comment khối dưới để bật lại.
        <DryIntakeCard
          dry={check.data.dry}
          campusId={campus.campusId}
          date={date}
          // BE chỉ nhận đợt hàng khô trong ngày nhận hàng; ngày khác chỉ xem
          canWrite={check.data.canManage && date === todayInput()}
          onSaved={check.setData}
        />
        */}
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        crumbs={kitchenCrumbs(KITCHEN_PAGES.freshReceipts)}
        title="Kiểm nhận hàng tươi"
        readOnly={!!check.data && !check.data.canManage}
      />
      <div className="kb-toolbar">
        <KbDateFilter value={date} onChange={setDate} />
        {campus.campusId && <KbCampusFilter campusId={campus.campusId} onChange={campus.setCampusId} canPick={campus.canPick} />}
        {campus.campusId && (
          <div className="kb-toolbar__end">
            <Link className="btn" to={`/kitchen/forecast?campusId=${campus.campusId}`}>
              <ShoppingBasket size={16} /> Bản dự trù
            </Link>
          </div>
        )}
      </div>
      {body}
      <ConfirmationModal
        open={!!balanceRequest}
        title="Chuyển sang cân đối lần 2?"
        message={`Mở cân đối khẩu phần lần 2 ngày ${formatDate(balanceRequest?.date || date)} cho cả trường. Phần kiểm nhận đang nhập chưa lưu sẽ không được giữ khi chuyển màn.`}
        confirmLabel="Mở cân đối lần 2"
        onClose={() => setBalanceRequest(null)}
        onConfirm={() => {
          const target = balanceRequest.target;
          setBalanceRequest(null);
          navigate(target);
        }}
      />
    </div>
  );
}
