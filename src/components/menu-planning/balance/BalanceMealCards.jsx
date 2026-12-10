import { useState } from 'react';
import { Button, StatusBadge } from '@/components';
import { Plus } from '@/components/ui/icons';
import { AddDishesModal } from '@/components/menu-planning/AddDishesModal';
import { DishActions } from '@/components/menu-planning/DishActions';
import { MEAL_SESSION_LABELS } from '@/models/menu-planning/menuPlanningConstants';
import { formatAmount, verdictOf } from '@/utils/menu-planning/dayBalance';

/**
 * "Món trong ngày" thành một thẻ mỗi bữa: số món, calo và % nhu cầu của bữa (BE chấm trong `sessions`), món xếp dòng có số thứ tự.
 * Mỗi món có ⇄ ⓘ 🗑 như Thực đơn tuần; đổi món ghi vào kế hoạch tuần nháp. `onChangeDishes` không truyền ⇒ chỉ xem (vẫn xem được ⓘ).
 */
export function BalanceMealCards({ meals, dishes, sessions = [], locked, onChangeDishes }) {
  const [adding, setAdding] = useState(null);
  const current = meals.find((m) => m.session === adding);
  const itemsOf = (session) => meals.find((m) => m.session === session).items;
  const remove = (session, dishId) =>
    onChangeDishes(
      session,
      itemsOf(session).filter((i) => i.dishId !== dishId),
    );
  // Món thay đứng đúng chỗ món cũ trong bữa
  const swap = (session, dishId, dish) =>
    onChangeDishes(
      session,
      itemsOf(session).map((i) =>
        i.dishId === dishId ? { dishId: String(dish.id), dishName: dish.name || '', dishType: dish.type || '' } : i,
      ),
    );

  return (
    <section className="card">
      <div className="card__header">
        <h2 className="card__title">Món trong ngày</h2>
      </div>
      <div className="td-bal-meals">
        {meals.map((meal) => {
          const label = MEAL_SESSION_LABELS[meal.session] || meal.session;
          const score = sessions.find((s) => s.session === meal.session);
          return (
            <div key={meal.session} className="td-bal-meal">
              <div className="td-bal-meal__head">
                <b>{label}</b>
                <span className="text-sm td-bal-meal__sub">{meal.items.length} món</span>
                {score && score.kcal != null && (
                  <span className="text-sm td-bal-meal__sub td-bal-meal__kcal">{formatAmount(score.kcal, 0)} kcal</span>
                )}
                {score && score.status && score.status !== 'NA' && (
                  <StatusBadge {...verdictOf(score.status)} label={`${formatAmount(score.percent, 1)}%`} />
                )}
              </div>
              {meal.items.length === 0 ? (
                <p className="td-bal-meal__empty text-sm muted">Chưa có món</p>
              ) : (
                <ol className="td-bal-meal__list">
                  {meal.items.map((item) => (
                    <li key={item.dishId} className="td-bal-meal__dish">
                      <span className="td-bal-meal__name">{item.dishName || 'Món đã xóa'}</span>
                      <DishActions
                        item={item}
                        dishes={dishes}
                        chosenIds={new Set(meal.items.map((i) => String(i.dishId)))}
                        lockedReason={locked}
                        onSwap={onChangeDishes ? (dish) => swap(meal.session, item.dishId, dish) : undefined}
                        onRemove={onChangeDishes ? () => remove(meal.session, item.dishId) : undefined}
                      />
                    </li>
                  ))}
                </ol>
              )}
              {onChangeDishes && (
                <div className="td-bal-meal__foot">
                  <Button
                    size="sm"
                    icon={Plus}
                    aria-label={`Chọn món ${label}`}
                    disabledReason={locked || undefined}
                    onClick={() => setAdding(meal.session)}
                  >
                    Chọn món
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {current && (
        <AddDishesModal
          title="Chọn món"
          subtitle={MEAL_SESSION_LABELS[current.session]}
          dishes={dishes}
          selectedIds={current.items.map((i) => i.dishId)}
          hideKcal
          onSave={(picked) => {
            setAdding(null);
            onChangeDishes(
              current.session,
              picked.map((d) => ({ dishId: String(d.id), dishName: d.name || '', dishType: d.type || '' })),
            );
          }}
          onClose={() => setAdding(null)}
        />
      )}
    </section>
  );
}
