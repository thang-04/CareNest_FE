import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button, EmptyState, ErrorState, LoadingState, Modal, StatusBadge } from '@/components';
import { Save } from '@/components/ui/icons';
import { Tabs } from '@/components/ui/Tabs';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { BalanceCounts } from '@/components/menu-planning/balance/BalanceCounts';
import { BalanceFoodTable } from '@/components/menu-planning/balance/BalanceFoodTable';
import { BalanceNutrition } from '@/components/menu-planning/balance/BalanceNutrition';
import { BalanceResultPanel } from '@/components/menu-planning/balance/BalanceResultPanel';
import { BalanceRoundTimeline } from '@/components/menu-planning/balance/BalanceRoundTimeline';
import { BalanceMealCards } from '@/components/menu-planning/balance/BalanceMealCards';
import { BalanceSummaryTable } from '@/components/menu-planning/balance/BalanceSummaryTable';
import { useDayBalance } from '@/hooks/menu-planning/useDayBalance';
import { useLeaveGuard } from '@/hooks/useLeaveGuard';
import { dayBalanceApi } from '@/services/dayBalanceApi';
import { mealGroupsOf, toBalanceRequest } from '@/utils/menu-planning/dayBalance';

const SUMMARY = 'summary';

/**
 * Cân đối một ngày: số trẻ, rồi hai cột — trái là tab nhóm tuổi, món, bảng thực phẩm, dinh dưỡng; phải là panel kết quả dính.
 * Mỗi lần sửa gọi BE tính thử; "Lưu" ghi cả bản cân đối của ngày. Trạng thái ngày và nút Lưu đặt vào `actionsSlot` trên thanh
 * điều khiển của trang. `guardRef` nhận bộ chặn rời màn để trang hỏi trước khi đổi tuần, ngày, lần cân đối (`onRound`).
 */
export function DayBalanceEditor({ date, round = 1, block, day, dishes, guardRef, actionsSlot, onRound, onNext, onChangeDishes, onSaved }) {
  const query = useDayBalance(date, round);
  // Lần còn lại chỉ để vẽ tiến trình hai lần cân đối của ngày
  const otherRound = round === 1 ? 2 : 1;
  const other = useDayBalance(date, otherRound);
  const [view, setView] = useState(null);
  // Bản trước lần tính thử gần nhất, để thanh trạng thái báo lần sửa vừa rồi đổi calo, tiền bao nhiêu
  const [previous, setPrevious] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('');
  const [confirmSave, setConfirmSave] = useState(false);
  const [notice, setNotice] = useState(null);
  const operation = useRef(false);
  const noticeDone = useRef(null);
  const mounted = useRef(true);
  const acknowledge = () => {
    setNotice(null);
    noticeDone.current?.(true);
    noticeDone.current = null;
  };
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      noticeDone.current?.(false);
    };
  }, []);
  useEffect(() => {
    setView(query.data || null);
    setPrevious(null);
    setDirty(false);
  }, [query.data]);

  const recalculate = async (options) => {
    if (operation.current) return;
    operation.current = true;
    setBusy(true);
    try {
      const next = await dayBalanceApi.preview(date, round, toBalanceRequest(view, options));
      if (!mounted.current) return;
      setPrevious(view);
      setView(next);
      setDirty(true);
    } catch (err) {
      if (mounted.current) setNotice({ title: 'Chưa tính được khẩu phần', message: err.message, error: true });
    } finally {
      if (mounted.current) setBusy(false);
      operation.current = false;
    }
  };

  const save = async () => {
    if (operation.current) return false;
    operation.current = true;
    setConfirmSave(false);
    setBusy(true);
    try {
      const saved = await dayBalanceApi.save(date, round, toBalanceRequest(view));
      if (!mounted.current) return false;
      query.setData(saved);
      onSaved?.();
      return await new Promise((resolve) => {
        noticeDone.current = resolve;
        setNotice({ title: 'Đã lưu bản cân đối', message: 'Bản cân đối đã được lưu thành công.' });
      });
    } catch (err) {
      if (mounted.current) setNotice({ title: 'Chưa lưu được bản cân đối', message: err.message, error: true });
      return false;
    } finally {
      if (mounted.current) setBusy(false);
      operation.current = false;
    }
  };
  const guard = useLeaveGuard({ when: dirty, onSave: save });
  useEffect(() => {
    if (!guardRef) return undefined;
    guardRef.current = { ...guard, busy };
    return () => {
      guardRef.current = null;
    };
  });

  const groups = (view?.ageGroups || []).filter((g) => g.block === block);
  const group = groups.find((g) => String(g.ageGroupId) === tab) || (tab === SUMMARY ? null : groups[0]);
  const groupKey = group ? String(group.ageGroupId) : null;
  // Tick lọc bữa ở thẻ dinh dưỡng: BE chấm lại bản đang sửa theo các bữa đã chọn, không đổi bản đang xem
  const loadSessions = useCallback(
    async (sessions) => {
      const next = await dayBalanceApi.preview(date, round, toBalanceRequest(view), sessions);
      return next.groups.find((g) => String(g.ageGroupId) === groupKey)?.evaluation ?? null;
    },
    [date, round, view, groupKey],
  );

  if (query.error) return <ErrorState error={query.error} onRetry={query.reload} />;
  if (query.loading || !view) return <LoadingState />;

  const evaluationOf = (v) => group && v?.groups.find((g) => String(g.ageGroupId) === String(group.ageGroupId))?.evaluation;
  const evaluation = evaluationOf(view);
  const sessions = group?.sessions || [...new Set(groups.flatMap((g) => g.sessions))];
  const editable = view.canEdit;
  const confirmedRound = round === 2;
  const pending = dirty || !view.saved || view.stale;
  const staleLabel = confirmedRound ? 'Suất hoặc thực đơn đã đổi, cần cân đối lại' : 'Thực đơn đã đổi, cần cân đối lại';

  const status = (
    <div className="td-bal-bar__status">
      <StatusBadge
        tone={view.passed ? 'green' : 'orange'}
        label={view.passed ? 'Ngày đạt cân đối' : confirmedRound ? 'Chưa đạt (vẫn lưu được)' : 'Ngày chưa đạt'}
      />
      {!view.saved && <StatusBadge tone="gray" label="Chưa lưu cân đối" />}
      {!pending && <StatusBadge tone="green" label="Đã lưu cân đối" />}
      {dirty && <StatusBadge tone="red" label="Có thay đổi chưa lưu" />}
      {view.stale && <StatusBadge tone="red" label={staleLabel} />}
      {view.roundingStep == null && <span className="text-sm muted">Số chưa làm tròn</span>}
      {/* Đã lưu và không còn gì đổi thì ẩn nút Lưu; sửa số hoặc suất đổi thì hiện lại */}
      {editable && pending && (
        <Button variant="primary" size="sm" icon={Save} loading={busy} onClick={() => setConfirmSave(true)}>
          Lưu
        </Button>
      )}
      {/* Lần 2 luôn hiện lối sang kiểm nhận lần 2; chỉ bấm được khi đã lưu và không còn gì đổi */}
      {onNext && (
        <Button
          variant={view.saved && !pending ? 'primary' : undefined}
          size="sm"
          disabledReason={!view.saved || pending ? 'Lưu cân đối lần 2 trước khi sang kiểm nhận lần 2.' : undefined}
          onClick={onNext}
        >
          Sang kiểm nhận lần 2
        </Button>
      )}
    </div>
  );

  return (
    <div className="td-bal-page">
      {actionsSlot ? createPortal(status, actionsSlot) : status}
      {view.blockedReason && (
        <div className="alert alert--info" role="status">
          <div>Chưa cân đối được lần này: {view.blockedReason}.</div>
        </div>
      )}
      {confirmedRound && view.stale && editable && (
        <div className="alert alert--warning">
          <div>Tính lại theo số suất đã chốt mới nhất rồi lưu.</div>
          <Button disabled={busy} onClick={() => recalculate({ roundingStep: view.roundingStep || 0.1, applyRounding: true })}>
            Tính lại theo suất mới
          </Button>
        </div>
      )}
      <BalanceCounts
        title={confirmedRound ? 'Suất đã chốt' : 'Trẻ dự kiến'}
        view={view}
        busy={busy}
        onChange={editable && !confirmedRound ? (count) => recalculate({ count }) : undefined}
      />
      <div className="td-bal">
        <div className="td-bal__main">
          <Tabs
            ariaLabel="Nhóm tuổi"
            value={group ? String(group.ageGroupId) : SUMMARY}
            onChange={setTab}
            items={[...groups.map((g) => ({ key: String(g.ageGroupId), label: g.name })), { key: SUMMARY, label: 'Tổng hợp mua hàng' }]}
          />
          <BalanceMealCards
            meals={mealGroupsOf(day, block, sessions)}
            dishes={dishes}
            sessions={evaluation?.sessions}
            locked={dirty ? 'Lưu bản cân đối trước khi đổi món.' : ''}
            onChangeDishes={onChangeDishes}
          />
          {group ? (
            <>
              <BalanceFoodTable
                view={view}
                group={group}
                busy={busy}
                onEdit={editable ? (edit) => recalculate({ edits: [edit] }) : undefined}
              />
              {evaluation ? (
                <BalanceNutrition evaluation={evaluation} loadSessions={loadSessions} />
              ) : (
                <section className="card">
                  <EmptyState title="Chưa có số liệu dinh dưỡng" />
                </section>
              )}
            </>
          ) : (
            // Đi chợ đọc bản cân đối đã lưu mới nhất; chưa lưu hoặc còn thay đổi thì chưa cho mở để tránh lệch số
            <BalanceSummaryTable view={view} marketHref={pending ? null : `/kitchen/market-day?date=${date}&campusId=all`} />
          )}
        </div>
        <BalanceResultPanel
          timeline={
            <BalanceRoundTimeline round={round} views={{ [round]: view, [otherRound]: other.data }} dirty={dirty} onRound={onRound} />
          }
          evaluation={evaluation}
          previous={evaluationOf(previous)}
          groupName={group?.name}
          busy={busy}
          onRound={editable ? (roundingStep) => recalculate({ roundingStep, applyRounding: true }) : undefined}
          // Lần 2 giữ gam mỗi trẻ của lần 1 nên không dựng lại từ công thức
          onReset={editable && !confirmedRound ? () => recalculate({ fromRecipe: true }) : undefined}
        />
      </div>
      <ConfirmationModal
        open={confirmSave}
        title="Lưu bản cân đối?"
        message="Lưu các lượng thực phẩm và số trẻ đã cân đối cho ngày đang xem."
        confirmLabel="Lưu bản cân đối"
        onConfirm={save}
        onClose={() => setConfirmSave(false)}
      />
      <Modal
        open={guard.modal.open}
        title="Có thay đổi chưa lưu"
        size="sm"
        closeOnBackdrop={false}
        onClose={guard.modal.busy ? undefined : guard.modal.onStay}
        footer={
          <>
            <Button disabled={guard.modal.busy} onClick={guard.modal.onStay}>
              Ở lại
            </Button>
            <Button
              disabled={guard.modal.busy}
              onClick={() => {
                setView(query.data);
                setPrevious(null);
                setDirty(false);
                guard.modal.onDiscard();
              }}
            >
              Không lưu và tiếp tục
            </Button>
            <Button variant="primary" loading={guard.modal.busy} onClick={guard.modal.onSaveAndLeave}>
              Lưu và tiếp tục
            </Button>
          </>
        }
      >
        {guard.modal.busy ? (
          <LoadingState text="Đang lưu bản cân đối…" />
        ) : (
          <p>Lưu thay đổi trước khi tiếp tục? Nếu không lưu, phần vừa sửa sẽ bị bỏ.</p>
        )}
      </Modal>
      <Modal
        open={!!notice}
        title={notice?.title}
        size="sm"
        onClose={acknowledge}
        footer={
          <Button variant="primary" onClick={acknowledge}>
            Đã hiểu
          </Button>
        }
      >
        <p role={notice?.error ? 'alert' : 'status'}>{notice?.message}</p>
      </Modal>
    </div>
  );
}
