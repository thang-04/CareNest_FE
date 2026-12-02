import { useState } from 'react';
import { ErrorState, LoadingState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { NormRowBadge, NormStatusChip } from '@/components/menu-planning/MenuBadges';
import { NormLegend, NormSummary, NormValue, SessionFilter, StatisticsNutrition } from '@/components/menu-planning/MenuStatistics';
import { useMenuStatistics } from '@/hooks/menu-planning/useMealPlan';
import { MEAL_SESSION_LABELS, SESSION_ORDER, formatMoney } from '@/models/menu-planning/menuPlanningConstants';

const num = (v) => (v == null ? '—' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 2 }));
const money = (v) => (v == null ? '—' : formatMoney(Number(v)));
const range = (r) => (r && (r.min != null || r.max != null) ? `${num(r.min)}–${num(r.max)}` : '—');

/**
 * Bảng "Thông tin dinh dưỡng 1 trẻ / ngày" của mẫu ngày: tóm tắt đạt/cần sửa, bảng như PMS (nguồn gốc, tỷ lệ đạt) rồi
 * bảng theo bữa (g + % năng lượng, kcal, % nhu cầu cả ngày NUT-25, tiền). Mọi số lấy từ `POST /nutrition/menu-statistics`.
 * `query` là truy vấn thống kê của màn cha: tick bỏ bữa thì gọi lại cùng truy vấn kèm `sessions` (NUT-38).
 */
export function MealNutritionCard({
  ageGroups,
  ageGroupId,
  onAgeGroup,
  statsQ: allQ,
  query,
  hasItems,
  emptyText = 'Thêm món cho mẫu để xem dinh dưỡng.',
}) {
  const [chosen, setChosen] = useState(null);
  const filteredQ = useMenuStatistics(chosen && query ? { ...query, sessions: chosen } : null);
  const statsQ = chosen && query ? { ...filteredQ, data: filteredQ.data ?? filteredQ.stale } : allQ;
  // Bữa nhóm tuổi được phục vụ lấy từ số cả ngày, để còn tick lại bữa đã bỏ
  const served = (allQ.data?.evaluation?.sessions || []).map((s) => s.session);
  const stats = statsQ.data;
  const ev = stats?.evaluation || {};
  const row = Object.fromEntries((ev.rows || []).map((r) => [r.key, r]));
  const t = ev.totals || {};
  // Ngân sách thực phẩm = giá suất − phí dịch vụ (BE trả foodBudget, NUT-19)
  const budget = stats?.foodBudget ?? stats?.mealPrice ?? null;
  const sessions = SESSION_ORDER.map((s) => (ev.sessions || []).find((x) => x.session === s)).filter(Boolean);

  return (
    <section className="card td-daynut" aria-label="Thông tin dinh dưỡng 1 trẻ một ngày">
      <div className="card__header td-daynut__head">
        <h2 className="card__title">Thông tin dinh dưỡng 1 trẻ / ngày</h2>
        {ev.status && <NormStatusChip status={ev.status} />}
      </div>
      <div className={`card__body ${statsQ.loading && stats ? 'td-busy' : ''}`}>
        {/* Một hàng công cụ: nhóm tuổi bên trái, cách xem bên phải; chú giải màu nằm dưới bảng */}
        <div className="td-daynut__tabs">
          {ageGroups.length > 1 ? (
            <Tabs
              variant="pill"
              ariaLabel="Nhóm tuổi"
              items={ageGroups.map((g) => ({ key: g.id, label: g.name }))}
              value={ageGroupId}
              onChange={onAgeGroup}
            />
          ) : (
            <span />
          )}
          {hasItems && query && <SessionFilter sessions={served} value={chosen} onChange={setChosen} disabled={statsQ.loading} />}
        </div>
        {!hasItems ? (
          <p className="text-sm muted">{emptyText}</p>
        ) : statsQ.error ? (
          <ErrorState error={statsQ.error} onRetry={statsQ.reload} />
        ) : !stats ? (
          <LoadingState />
        ) : (
          <>
            <NormSummary evaluation={ev} />
            <StatisticsNutrition stats={stats} />
            <div className="table-wrap td-daynut__meals">
              <table className="table table--grid td-daynut__table">
                <thead>
                  <tr>
                    <th rowSpan={2}>Bữa ăn</th>
                    <th colSpan={2} className="center">
                      Đạm (protein)
                    </th>
                    <th colSpan={2} className="center">
                      Béo (lipid)
                    </th>
                    <th colSpan={2} className="center">
                      Bột đường (glucid)
                    </th>
                    <th colSpan={2} className="center">
                      Năng lượng
                    </th>
                    <th rowSpan={2} className="money">
                      Tiền ăn / trẻ
                    </th>
                  </tr>
                  <tr>
                    <th className="num">g</th>
                    <th className="num">% kcal</th>
                    <th className="num">g</th>
                    <th className="num">% kcal</th>
                    <th className="num">g</th>
                    <th className="num">% kcal</th>
                    <th className="num">kcal</th>
                    <th className="num">% nhu cầu ngày</th>
                  </tr>
                </thead>
                <tbody>
                  {sessions.map((s) => (
                    <tr key={s.session}>
                      <td>{MEAL_SESSION_LABELS[s.session] || s.session}</td>
                      <td className="num">{num(s.protein)}</td>
                      <td className="num">{num(s.proteinEnergyPct)}</td>
                      <td className="num">{num(s.lipid)}</td>
                      <td className="num">{num(s.lipidEnergyPct)}</td>
                      <td className="num">{num(s.glucid)}</td>
                      <td className="num">{num(s.glucidEnergyPct)}</td>
                      <td className="num">{num(s.kcal)}</td>
                      <td className="num">
                        <NormValue status={s.status}>{num(s.percent)}</NormValue>
                      </td>
                      <td className="money nowrap">{money(s.cost)}</td>
                    </tr>
                  ))}
                  <tr className="td-daynut__total">
                    <td>Cả ngày</td>
                    <td className="num">{num(t.protein)}</td>
                    <td className="num">
                      <NormValue status={row.protein?.status}>{num(row.protein?.percent)}</NormValue>
                    </td>
                    <td className="num">{num(t.lipid)}</td>
                    <td className="num">
                      <NormValue status={row.lipid?.status}>{num(row.lipid?.percent)}</NormValue>
                    </td>
                    <td className="num">{num(t.glucid)}</td>
                    <td className="num">
                      <NormValue status={row.glucid?.status}>{num(row.glucid?.percent)}</NormValue>
                    </td>
                    <td className="num">
                      <NormValue status={row.kcal?.status}>{num(t.kcal)}</NormValue>
                    </td>
                    <td />
                    <td
                      className={`money nowrap ${budget != null && Number(stats.costPerChild) > Number(budget) ? 'td-daynut--high' : ''}`}
                    >
                      {money(stats.costPerChild)}
                    </td>
                  </tr>
                  <tr className="td-daynut__norm">
                    <td>Định mức 1 ngày</td>
                    <td />
                    <td className="num nowrap">{range(row.protein)}</td>
                    <td />
                    <td className="num nowrap">{range(row.lipid)}</td>
                    <td />
                    <td className="num nowrap">{range(row.glucid)}</td>
                    <td className="num nowrap">{range(row.kcal)}</td>
                    <td />
                    <td className="money nowrap">{budget == null ? 'Chưa đặt' : money(budget)}</td>
                  </tr>
                  <tr className="td-daynut__verdict">
                    <td>Đánh giá</td>
                    {[row.protein, row.lipid, row.glucid, row.kcal].map((r, i) => (
                      <td key={i} colSpan={2} className="center">
                        {r?.status ? <NormRowBadge status={r.status} /> : '—'}
                      </td>
                    ))}
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
            <NormLegend />
            {stats?.mealPrice != null && (
              <dl className="info-list td-daynut__budget" aria-label="Cân đối tiền ăn 1 trẻ / ngày">
                <dt>Giá suất ăn</dt>
                <dd className="money">{money(stats.mealPrice)}</dd>
                <dt>Phí dịch vụ</dt>
                <dd className="money">{money(stats.serviceFee ?? 0)}</dd>
                <dt>Ngân sách thực phẩm</dt>
                <dd className="money fw-600">{money(budget)}</dd>
                <dt>Chi phí khẩu phần</dt>
                <dd className="money">{money(stats.costPerChild)}</dd>
                <dt>{Number(stats.costPerChild || 0) > Number(budget) ? 'Vượt ngân sách' : 'Còn lại'}</dt>
                <dd className={`money fw-600 ${Number(stats.costPerChild || 0) > Number(budget) ? 'td-daynut--high' : ''}`}>
                  {money(Math.abs(Number(budget) - Number(stats.costPerChild || 0)))}
                </dd>
              </dl>
            )}
          </>
        )}
      </div>
    </section>
  );
}
