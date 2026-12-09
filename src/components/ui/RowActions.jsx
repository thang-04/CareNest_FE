import { useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Pencil } from '@/components/ui/icons';
import { ConfirmationModal } from './ConfirmationModal';
import { RowMenu } from './RowMenu';

const stop = (e) => e.stopPropagation();
// Dòng có tối đa chừng này thao tác thì hiện hết thành icon, nhiều hơn mới gom vào "…" (user chốt 09/12/2026)
const MAX_INLINE = 3;

// Mỗi bảng một nhóm: các dòng báo số thao tác cần của mình, cả bảng theo dòng cần nhiều nhất để mọi dòng cùng một kiểu
const tableGroups = new WeakMap();

function useTableNeed(ref, need) {
  const [tableNeed, setTableNeed] = useState(need);
  useLayoutEffect(() => {
    const table = ref.current?.closest('table');
    if (!table) {
      setTableNeed(need);
      return undefined;
    }
    let group = tableGroups.get(table);
    if (!group) {
      group = { needs: new Map(), subscribers: new Set() };
      tableGroups.set(table, group);
    }
    const key = {};
    const notify = () => {
      const max = Math.max(0, ...group.needs.values());
      group.subscribers.forEach((set) => set(max));
    };
    group.needs.set(key, need);
    group.subscribers.add(setTableNeed);
    notify();
    return () => {
      group.needs.delete(key);
      group.subscribers.delete(setTableNeed);
      notify();
    };
  }, [ref, need]);
  return tableNeed;
}

function IconAction({ action, icon: Icon, fallback, name, danger = false, onRun }) {
  const text = `${action.label || fallback}${name ? ` ${name}` : ''}`;
  const props = {
    className: danger ? 'icon-btn icon-btn--danger' : 'icon-btn',
    'aria-label': text,
    title: action.label || fallback,
    onClick: stop,
  };
  return action.to ? (
    <Link to={action.to} {...props}>
      <Icon size={18} />
    </Link>
  ) : (
    <button
      type="button"
      {...props}
      disabled={action.disabled}
      onClick={(e) => {
        stop(e);
        if (onRun) onRun(action);
        else action.onClick?.();
      }}
    >
      <Icon size={18} />
    </button>
  );
}

/**
 * Chuẩn hành động hàng bảng (DESIGN §6.3): icon có viền, tooltip + aria-label. Dòng cần nhiều thao tác nhất của bảng
 * ≤ 3 (mục menu nào cũng có icon) thì mọi dòng hiện hết thành icon, mục `confirm` vẫn hỏi lại; nhiều hơn thì cả bảng
 * gom phần ngoài view/edit/extra vào menu "…". Ngoài bảng thì xét riêng dòng.
 * view / edit: { to } hoặc { onClick }, tùy chọn { label }. extra: { to | onClick, label, icon }.
 * menu: items của RowMenu (bỏ qua mục rỗng). name: tên đối tượng cho trình đọc màn hình. inline: ép một kiểu nếu cần.
 */
export function RowActions({ view, edit, extra, menu = [], name, inline: inlineProp }) {
  const ref = useRef(null);
  const [pending, setPending] = useState(null);
  const items = menu.filter(Boolean);
  const total = (view ? 1 : 0) + (edit ? 1 : 0) + (extra ? 1 : 0) + items.length;
  // Mục không có icon thì dòng phải dùng "…" ⇒ báo cần vô hạn để cả bảng cùng gom
  const need = items.every((item) => item.icon) ? total : Infinity;
  const tableNeed = useTableNeed(ref, need);
  const inline = items.length > 0 && need !== Infinity && (inlineProp ?? tableNeed <= MAX_INLINE);
  const run = (item) => (item.confirm ? setPending(item) : item.onClick?.());
  return (
    <div className="row-actions" ref={ref}>
      {view && <IconAction action={view} icon={Eye} fallback="Xem" name={name} />}
      {edit && <IconAction action={edit} icon={Pencil} fallback="Sửa" name={name} />}
      {extra && <IconAction action={extra} icon={extra.icon} fallback={extra.label} name={name} />}
      {inline
        ? items.map((item) => (
            <IconAction
              key={item.label}
              action={item}
              icon={item.icon}
              fallback={item.label}
              name={name}
              danger={!!item.danger}
              onRun={run}
            />
          ))
        : items.length > 0 && <RowMenu label={`Thao tác khác${name ? ` ${name}` : ''}`} items={items} />}
      {pending && (
        <ConfirmationModal
          open
          danger={!!pending.danger}
          title={pending.confirm.title}
          message={pending.confirm.message}
          confirmLabel={pending.confirm.confirmLabel || pending.label}
          onClose={() => setPending(null)}
          onConfirm={async () => {
            await pending.onClick?.();
            setPending(null);
          }}
        />
      )}
    </div>
  );
}
