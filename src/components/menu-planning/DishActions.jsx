import { useState } from 'react';
import { ArrowLeftRight, Info, Trash2 } from '@/components/ui/icons';
import { Button } from '@/components/ui/Button';
import { SearchSelect } from '@/components/ui/SearchSelect';
import { DishInfoModal } from '@/components/menu-planning/DishInfoModal';
import { DISH_TYPE_LABELS } from '@/models/menu-planning/menuPlanningConstants';

/**
 * Cụm nút của một món đã chọn (Thực đơn tuần, Cân đối khẩu phần): ⇄ thay món, ⓘ thông tin, 🗑 xóa.
 * `chosenIds`: món đã có cùng chỗ (ô tuần / bữa), không đưa vào danh sách thay. Không truyền `onSwap`/`onRemove` ⇒ chỉ xem.
 * `lockedReason`: còn hiện ⇄, 🗑 nhưng khóa kèm lý do.
 */
export function DishActions({ item, dishes, chosenIds, busy, lockedReason, onSwap, onRemove }) {
  const [info, setInfo] = useState(false);
  const name = item.dishName || 'Món đã xóa';
  // Thay thế: chỉ món cùng loại, trừ món đã có trong ô (user chốt 09/11/2026)
  const swaps = onSwap ? dishes.filter((dish) => dish.type === item.dishType && !chosenIds.has(String(dish.id))) : [];

  return (
    <span className="td-dish__actions">
      {swaps.length > 0 &&
        (lockedReason ? (
          <Button variant="icon" className="icon-action" aria-label={`Thay ${name}`} disabledReason={lockedReason} />
        ) : (
          <SearchSelect
            variant="icon"
            icon={ArrowLeftRight}
            ariaLabel={`Thay ${name}`}
            heading={`Thay ${name} · ${DISH_TYPE_LABELS[item.dishType] || 'cùng loại'}`}
            searchable
            searchPlaceholder="Tìm món cùng loại"
            disabled={busy}
            options={swaps.map((dish) => ({
              value: String(dish.id),
              label: dish.name,
              hint: dish.allergens?.length ? `Có ${dish.allergens.join(', ').toLowerCase()}` : '',
            }))}
            onChange={(id) => {
              const dish = swaps.find((d) => String(d.id) === id);
              if (dish) onSwap(dish);
            }}
          />
        ))}
      <Button
        variant="icon"
        className="icon-action"
        icon={Info}
        aria-label={`Thông tin ${name}`}
        title={`Thông tin ${name}`}
        onClick={() => setInfo(true)}
      />
      {onRemove && (
        <Button
          variant="icon"
          className="icon-action icon-action--danger"
          icon={Trash2}
          aria-label={`Xóa ${name}`}
          title={lockedReason ? undefined : `Xóa ${name}`}
          disabled={busy}
          disabledReason={lockedReason || undefined}
          onClick={onRemove}
        />
      )}
      {info && <DishInfoModal dishId={item.dishId} fallbackName={name} onClose={() => setInfo(false)} />}
    </span>
  );
}
