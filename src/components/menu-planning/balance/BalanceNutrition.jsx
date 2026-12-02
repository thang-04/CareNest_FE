import { useEffect, useState } from 'react';
import { DataTable } from '@/components';
import { ErrorState } from '@/components/ui/States';
import { NormStatusChip } from '@/components/menu-planning/MenuBadges';
import { NormLegend, NormSummary, SessionFilter, SessionKcalTable, StatisticsNutrition } from '@/components/menu-planning/MenuStatistics';
import { formatMoney } from '@/models/menu-planning/menuPlanningConstants';
import { formatAmount } from '@/utils/menu-planning/dayBalance';

/**
 * Thẻ "Thông tin dinh dưỡng 1 trẻ / ngày" của bản cân đối: tóm tắt đạt/cần sửa, tick chọn bữa, bảng như PMS, calo từng
 * bữa và cân đối tiền ăn. Mọi số do BE tính; tick bỏ bữa thì `loadSessions(sessions)` xin BE chấm lại bản đang sửa
 * theo các bữa còn tick (NUT-38), phần còn lại của màn vẫn theo cả ngày.
 */
export function BalanceNutrition({ evaluation, loadSessions }) {
  const [chosen, setChosen] = useState(null);
  const [filtered, setFiltered] = useState({ data: null, error: null, loading: false });
  const served = (evaluation?.sessions || []).map((s) => s.session);

  useEffect(() => {
    if (!chosen || !loadSessions) {
      setFiltered({ data: null, error: null, loading: false });
      return undefined;
    }
    let alive = true;
    setFiltered((f) => ({ ...f, error: null, loading: true }));
    loadSessions(chosen)
      .then((data) => alive && setFiltered({ data, error: null, loading: false }))
      .catch((error) => alive && setFiltered({ data: null, error, loading: false }));
    return () => {
      alive = false;
    };
    // Bản đang sửa đổi (evaluation mới) thì chấm lại theo bữa đã tick
  }, [chosen, evaluation, loadSessions]);

  if (!evaluation) return null;
  const shown = chosen ? filtered.data : evaluation;
  const money = (v) => (v == null ? '—' : formatMoney(Number(v)));

  return (
    <section className="card td-daynut" aria-label="Thông tin dinh dưỡng 1 trẻ một ngày">
      <div className="card__header td-daynut__head">
        <h2 className="card__title">Thông tin dinh dưỡng 1 trẻ / ngày</h2>
        {shown?.status && <NormStatusChip status={shown.status} />}
      </div>
      <div className={`card__body td-bal__nut ${filtered.loading ? 'td-busy' : ''}`}>
        <div className="td-daynut__tabs">
          <NormSummary evaluation={shown} />
          {loadSessions && <SessionFilter sessions={served} value={chosen} onChange={setChosen} disabled={filtered.loading} />}
        </div>
        {chosen && filtered.error ? (
          <ErrorState error={filtered.error} onRetry={() => setChosen([...chosen])} />
        ) : shown ? (
          <>
            <StatisticsNutrition
              stats={{
                evaluation: shown,
                // Bản cân đối luôn có định lượng
                ingredients: [true],
                costPerChild: shown.cost,
                foodBudget: shown.foodBudget,
                mealPrice: shown.mealPrice,
              }}
            />
            <SessionKcalTable evaluation={shown} />
            <NormLegend />
            {shown.mealPrice != null && <BudgetTable evaluation={shown} money={money} />}
          </>
        ) : null}
      </div>
    </section>
  );
}

function BudgetTable({ evaluation, money }) {
  const budget = evaluation.foodBudget ?? evaluation.mealPrice ?? null;
  const cost = Number(evaluation.cost || 0);
  const over = budget != null && cost > Number(budget);
  const columns = [
    { key: 'mealPrice', header: 'Giá suất ăn', className: 'money', render: () => money(evaluation.mealPrice) },
    { key: 'serviceFee', header: 'Phí dịch vụ', className: 'money', render: () => money(evaluation.serviceFee ?? 0) },
    {
      key: 'budget',
      header: 'Ngân sách thực phẩm',
      className: 'money',
      render: () => (
        <>
          <b>{money(budget)}</b> <span className="muted">±{formatAmount(evaluation.budgetTolerancePct)}%</span>
        </>
      ),
    },
    { key: 'cost', header: 'Chi phí khẩu phần', className: 'money', render: () => money(evaluation.cost) },
    {
      key: 'rest',
      header: over ? 'Vượt ngân sách' : 'Còn lại',
      className: `money ${over ? 'td-daynut--high' : ''}`,
      render: () => <b>{money(Math.abs(Number(budget) - cost))}</b>,
    },
  ];
  return <DataTable columns={columns} rows={[{ id: 'budget' }]} empty={{ title: 'Chưa có số liệu' }} />;
}
