import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { CalendarRange, Lock, Warning } from '@/components/ui/icons';
import { useToast } from '@/contexts/ToastContext';
import { Breadcrumb, Button, EmptyState, ErrorState, LoadingState } from '@/components';
import { WeekPicker } from '@/components/form/WeekPicker';
import { Tabs } from '@/components/ui/Tabs';
import { MealPlanStatusBadge } from '@/components/menu-planning/MenuBadges';
import { DayBalanceEditor } from '@/components/menu-planning/balance/DayBalanceEditor';
import { useDayBalanceStatuses } from '@/hooks/menu-planning/useDayBalance';
import { useActiveDishes, useMealPlan } from '@/hooks/menu-planning/useMealPlan';
import { mealPlanApi } from '@/services/mealPlanApi';
import {
  MEAL_BLOCK_LABELS,
  MEAL_PLAN_STATUS,
  WEEKDAY_LABELS,
  addDays,
  schoolWeekStart,
} from '@/models/menu-planning/menuPlanningConstants';
import { dayOffOf, dayState } from '@/utils/menu-planning/dayBalance';
import { dayBlockItems, draftFromPlan, planBlocks, resolveWeekStart, setDayBlockItems } from '@/utils/menu-planning/mealPlanGrid';
import { menuCrumbs } from '@/utils/menu-planning/breadcrumbs';
import { todayInput } from '@/utils/format';
import '@/styles/modules/menu-planning.css';

const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const DAY_STATE_TITLE = { ok: 'Đã lưu cân đối, đạt', none: 'Chưa lưu cân đối' };

/** Dấu trạng thái cân đối trên tab ngày: chấm xanh đạt, tam giác chưa đạt, chấm rỗng chưa lưu. */
function DayMark({ state }) {
  if (state === 'warn') return <Warning size={14} className="td-bal-day__warn" role="img" aria-label="Chưa đạt" />;
  if (state === 'ok' || state === 'none')
    return <span className={`td-bal-day__dot td-bal-day__dot--${state}`} role="img" aria-label={DAY_STATE_TITLE[state]} />;
  return null;
}

/**
 * Cân đối khẩu phần (`/menu/nutrition`): chọn tuần, khối, ngày (giữ trên URL) rồi cân đối ngày đó cho cả trường
 * (`/nutrition/day-balances`). Tuần còn nháp thì đổi món ngay ở đây và ghi vào kế hoạch tuần.
 */
export default function DayBalancePage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  const today = todayInput();
  const week = resolveWeekStart(params.get('week'), today);
  const planQ = useMealPlan(week);
  const plan = planQ.data;
  const { dishes } = useActiveDishes();
  const statusQ = useDayBalanceStatuses(week, addDays(week, 4));
  // Đổi món xong thì dựng lại bản cân đối của ngày
  const [menuVersion, setMenuVersion] = useState(0);
  // Bộ chặn rời màn của bản cân đối đang sửa: hỏi trước khi đổi tuần, khối, ngày
  const guardRef = useRef(null);
  // Chỗ trên thanh điều khiển để bản cân đối đặt trạng thái ngày và nút Lưu
  const [barSlot, setBarSlot] = useState(null);
  const pageRef = useRef(null);
  const barRef = useRef(null);
  // Panel kết quả dính ngay dưới thanh điều khiển: ghi chiều cao thanh vào biến CSS, chỉ ghi khi đổi
  const barMounted = !!plan && !planQ.loading && !planQ.error;
  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return undefined;
    let last = '';
    const measure = () => {
      const next = `${Math.ceil(bar.getBoundingClientRect().height)}px`;
      if (next !== last) pageRef.current?.style.setProperty('--td-bal-bar-h', (last = next));
    };
    const resize = new ResizeObserver(measure);
    resize.observe(bar);
    measure();
    return () => resize.disconnect();
  }, [barMounted]);

  const blocks = planBlocks(plan);
  const block = blocks.includes(params.get('block')) ? params.get('block') : blocks[0];
  const days = plan?.days || [];
  // Ngày nghỉ = kế hoạch tuần đánh dấu nghỉ hoặc BE báo nghỉ (cuối tuần, lịch nghỉ của trường)
  const isOff = (d) =>
    dayOffOf(
      d,
      statusQ.statuses.find((s) => s.date === d.date),
    ).off;
  const date = days.some((d) => d.date === params.get('date')) ? params.get('date') : (days.find((d) => !isOff(d)) || days[0])?.date;
  const day = days.find((d) => d.date === date);
  const round = params.get('round') === '2' ? 2 : 1;
  const dishEditable = !!plan?.canEdit && plan.status !== MEAL_PLAN_STATUS.PUBLISHED;

  const open = (next) => {
    const target = new URLSearchParams(Object.entries({ week, block, date, round, ...next }).filter(([, v]) => v));
    if (guardRef.current) guardRef.current.leave(`/menu/nutrition?${target}`, { replace: true });
    else setParams(target, { replace: true });
  };

  const changeDishes = async (session, items) => {
    const draft = draftFromPlan(plan);
    const others = dayBlockItems(
      draft.days.find((d) => d.date === date),
      block,
    ).filter((i) => i.session !== session);
    try {
      planQ.setData(
        await mealPlanApi.savePlan(week, setDayBlockItems(draft, date, block, [...others, ...items.map((item) => ({ ...item, session }))])),
      );
      setMenuVersion((v) => v + 1);
      statusQ.reload({ silent: true });
      toast.success('Đã đổi món và lưu nháp kế hoạch tuần.');
    } catch (err) {
      toast.error(err, 'Chưa đổi được món');
      if (err.status === 409) planQ.reload({ silent: true });
    }
  };

  const head = (
    <>
      <Breadcrumb items={menuCrumbs(null, null, 'Cân đối khẩu phần')} />
      <div className="td-week-toolbar">
        {blocks.length > 0 && (
          <Tabs
            variant="pill"
            ariaLabel="Khối"
            items={blocks.map((key) => ({ key, label: MEAL_BLOCK_LABELS[key] || key }))}
            value={block}
            onChange={(key) => setParams({ week, block: key, date, round }, { replace: true })}
          />
        )}
        <WeekPicker value={week} thisWeek={schoolWeekStart(today)} onChange={(next) => open({ week: next, date: '' })} />
      </div>
    </>
  );

  if (planQ.error)
    return (
      <div className="page">
        {head}
        <ErrorState error={planQ.error} onRetry={planQ.reload} />
      </div>
    );
  if (planQ.loading || !plan)
    return (
      <div className="page">
        {head}
        <LoadingState />
      </div>
    );

  // Rời màn qua bộ chặn của bản cân đối để hỏi lưu phần đang sửa
  const goNext = (target) => {
    if (guardRef.current?.busy) return;
    if (guardRef.current) guardRef.current.leave(target);
    else navigate(target);
  };
  const nextStep =
    round === 1
      ? { label: 'Sang bản dự trù', target: `/kitchen/forecast?scope=school&week=${week}&date=${date}&review=1` }
      : { label: 'Sang kiểm nhận lần 2', target: `/kitchen/fresh-receipts?date=${date}` };
  const statusOf = (d) => statusQ.statuses.find((s) => s.date === d);
  const offReasonOf = (d) => dayOffOf(d, statusOf(d.date)).reason;
  return (
    <div className="page td-bal-page" ref={pageRef}>
      <Breadcrumb items={menuCrumbs(null, null, 'Cân đối khẩu phần')} />
      {/* Thanh điều khiển dính: chọn khối, tuần, ngày và lưu luôn nhìn thấy khi cuộn */}
      <div className="td-bal-bar" ref={barRef}>
        <div className="td-bal-bar__row">
          {blocks.length > 0 && (
            <Tabs
              variant="pill"
              ariaLabel="Khối"
              items={blocks.map((key) => ({ key, label: MEAL_BLOCK_LABELS[key] || key }))}
              value={block}
              onChange={(key) => setParams({ week, block: key, date, round }, { replace: true })}
            />
          )}
          <WeekPicker value={week} thisWeek={schoolWeekStart(today)} onChange={(next) => open({ week: next, date: '' })} />
          {/* Tuần đã công bố: chip khóa bên cạnh đã nói, không lặp nhãn trạng thái */}
          {plan.status !== MEAL_PLAN_STATUS.PUBLISHED && <MealPlanStatusBadge status={plan.status} />}
          {!dishEditable && (
            <span className="chip chip--gray">
              <Lock size={14} /> {plan.status === MEAL_PLAN_STATUS.PUBLISHED ? 'Đã công bố, đổi món ở Kế hoạch tuần' : 'Chỉ xem món'}
            </span>
          )}
          <div className="td-bal-bar__slot" ref={setBarSlot} />
        </div>
        {block && (
          <div className="td-bal-bar__row">
            <Tabs
              variant="pill"
              ariaLabel="Ngày trong tuần"
              items={days.map((d, i) => {
                const state = isOff(d) ? 'off' : dayState(statusOf(d.date));
                return {
                  key: d.date,
                  label: (
                    <span className="td-bal-day">
                      {WEEKDAY_LABELS[i]} {ddmm(d.date)}
                      {state === 'off' ? ' · nghỉ' : <DayMark state={state} />}
                    </span>
                  ),
                  disabled: state === 'off' && d.date !== date,
                  title:
                    state === 'off'
                      ? offReasonOf(d)
                      : state === 'warn'
                        ? statusOf(d.date)?.problems?.join('\n') || 'Chưa đạt'
                        : DAY_STATE_TITLE[state],
                };
              })}
              value={date}
              onChange={(key) => open({ date: key })}
            />
            <Button size="sm" variant="outline-primary" icon={CalendarRange} onClick={() => goNext(`/menu/weekly?week=${week}`)}>
              Xem cả tuần
            </Button>
            {/* Lần 1 mở tiếp bản dự trù (lấy số từ cân đối lần 1); lần 2 mở tiếp kiểm nhận hàng tươi lần 2 của ngày */}
            <Button size="sm" className="td-bal-bar__next" disabled={!date} onClick={() => goNext(nextStep.target)}>
              {nextStep.label}
            </Button>
          </div>
        )}
      </div>
      {!block ? (
        <section className="card">
          <EmptyState title="Chưa có khối nào để cân đối" description="Kiểm tra cấu hình nhóm tuổi và bữa ăn của trường." />
        </section>
      ) : day && isOff(day) ? (
        <section className="card">
          <EmptyState title="Ngày nghỉ" description={offReasonOf(day)} />
        </section>
      ) : (
        day && (
          <DayBalanceEditor
            key={`${date}|${round}|${menuVersion}`}
            date={date}
            round={round}
            block={block}
            day={day}
            dishes={dishes}
            guardRef={guardRef}
            actionsSlot={barSlot}
            onRound={(next) => open({ round: String(next) })}
            onChangeDishes={dishEditable ? changeDishes : undefined}
            onSaved={() => statusQ.reload({ silent: true })}
          />
        )
      )}
    </div>
  );
}
