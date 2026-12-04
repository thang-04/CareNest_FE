import { useState } from 'react';
import { Button, DataTable } from '@/components';
import { Plus, Trash2 } from '@/components/ui/icons';
import { AddDishesModal } from '@/components/menu-planning/AddDishesModal';
import { MEAL_SESSION_LABELS } from '@/models/menu-planning/menuPlanningConstants';

/**
 * Thẻ "Món trong ngày" theo bữa của nhóm tuổi đang xem; đổi món ghi vào kế hoạch tuần nháp. `onChangeDishes` không truyền ⇒ chỉ xem.
 * Kết quả cân đối và làm tròn nằm ở panel phải (`BalanceResultPanel`).
 */
export function BalanceSidebar({ meals, dishes, locked, onChangeDishes }) {
  const [adding, setAdding] = useState(null);
  const current = meals.find((m) => m.session === adding);

  // Mỗi món một dòng, gom theo bữa; bữa chưa có món vẫn có một dòng báo trống để còn nút Chọn món ở tiêu đề nhóm
  const dishRows = meals.flatMap((m) =>
    m.items.length === 0
      ? [{ id: `${m.session}-empty`, session: m.session, empty: true }]
      : m.items.map((item) => ({ id: `${m.session}-${item.dishId}`, session: m.session, ...item })),
  );
  let order = 0;
  const numbered = dishRows.map((r) => ({ ...r, no: r.empty ? null : ++order }));
  const mealColumns = [
    { key: 'no', header: 'STT', className: 'center td-bal__stt', render: (r) => r.no ?? '' },
    {
      key: 'dishName',
      header: 'Tên món',
      render: (r) => (r.empty ? <span className="muted">Chưa có món</span> : <b>{r.dishName || 'Món đã xóa'}</b>),
    },
    ...(onChangeDishes
      ? [
          {
            key: 'actions',
            header: 'Thao tác',
            className: 'center',
            render: (r) =>
              r.empty ? (
                ''
              ) : (
                <Button
                  variant="icon"
                  aria-label={`Bỏ ${r.dishName}`}
                  disabledReason={locked || undefined}
                  onClick={() =>
                    onChangeDishes(
                      r.session,
                      meals.find((m) => m.session === r.session).items.filter((i) => i.dishId !== r.dishId),
                    )
                  }
                >
                  <Trash2 size={16} />
                </Button>
              ),
          },
        ]
      : []),
  ];

  return (
    <>
      <section className="card">
        <div className="card__header">
          <h2 className="card__title">Món trong ngày</h2>
        </div>
        <DataTable
          columns={mealColumns}
          rows={numbered}
          groupBy={(r) => r.session}
          groupLabel={(session, items) => (
            <span className="td-bal__group">
              <span>
                {MEAL_SESSION_LABELS[session] || session} <span className="muted">· {items.filter((r) => !r.empty).length} món</span>
              </span>
              {onChangeDishes && (
                <Button
                  size="sm"
                  icon={Plus}
                  aria-label={`Chọn món ${MEAL_SESSION_LABELS[session]}`}
                  disabledReason={locked || undefined}
                  onClick={() => setAdding(session)}
                >
                  Chọn món
                </Button>
              )}
            </span>
          )}
          empty={{ title: 'Chưa có bữa nào' }}
        />
      </section>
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
    </>
  );
}
