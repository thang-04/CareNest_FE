import { useEduMenuHidden } from '@/hooks/education-plan/useEduMenuHidden';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { CaretDown, SidebarCollapse, SidebarExpand, X } from '@/components/ui/icons';
import { Logo } from '@/components/brand/Logo';
import { getMenuForRole } from './menuConfig';
import { UserMenu } from './UserMenu';
import { useAuth } from '@/contexts/AuthContext';
import { prefetchPath, prefetchWhenIdle } from '@/routes/routePrefetch';
import { menuEntryFor } from '@/utils/menuBreadcrumb';
import { SIDEBAR_MAX_WIDTH, SIDEBAR_MIN_WIDTH, widthFromDrag, widthFromKey } from './sidebarWidth';

const OPEN_GROUPS_KEY = 'carenest.sidebar.openGroups';

// Icon một màu theo chữ của mục (mục đang chọn mang màu primary qua CSS)
const iconChip = (item) => {
  const Icon = item.icon;
  return (
    <span className="nav-item__icon" aria-hidden="true">
      <Icon size={20} />
    </span>
  );
};

const readOpenGroups = () => {
  try {
    return JSON.parse(localStorage.getItem(OPEN_GROUPS_KEY)) || {};
  } catch {
    return {};
  }
};

/**
 * Left menu. Groups (e.g. "Cơ sở vật chất") open/close on click with a slide
 * animation. When the whole sidebar is collapsed, clicking a group icon expands
 * the sidebar, and hovering shows the sub-menu as a flyout.
 */
export function Sidebar({ role, collapsed, drawer = false, drawerOpen = false, width, onResize, onExpand, onToggle }) {
  // Kéo mép phải để đổi độ rộng; thu gọn (chỉ icon) và ngăn kéo màn hẹp giữ độ rộng riêng nên không có tay kéo
  const resizable = !collapsed && !drawer && typeof onResize === 'function';
  const dragRef = useRef(null);
  const [resizing, setResizing] = useState(false);
  const startResize = (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { startX: event.clientX, startWidth: width };
    setResizing(true);
  };
  const moveResize = (event) => {
    const drag = dragRef.current;
    if (drag) onResize(widthFromDrag(drag.startWidth, drag.startX, event.clientX));
  };
  const endResize = () => {
    dragRef.current = null;
    setResizing(false);
  };
  const keyResize = (event) => {
    const next = widthFromKey(width, event.key);
    if (next == null) return;
    event.preventDefault();
    onResize(next);
  };
  // Menu thu gọn vẫn cuộn được (màn thấp, zoom); flyout dùng vị trí cố định theo nút để không bị khung cuộn cắt
  const placeFlyout = (event) => {
    const r = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty('--fly-top', `${Math.round(r.top)}px`);
    const edge = event.currentTarget.closest('.sidebar')?.getBoundingClientRect().right ?? r.right;
    event.currentTarget.style.setProperty('--fly-left', `${Math.round(edge + 8)}px`);
  };
  const { pathname } = useLocation();
  const { user } = useAuth();
  // Menu tính theo quyền nên mỗi lần gọi là mảng mới: giữ cố định theo vai trò / người dùng,
  // nếu không effect bên dưới chạy lại mỗi lần render và đóng nhóm vừa mở
  const hiddenItems = useEduMenuHidden(role);
  const menu = useMemo(() => getMenuForRole(role, user, hiddenItems), [role, user, hiddenItems]);
  const [open, setOpen] = useState(readOpenGroups);
  // Chỉ một mục sáng: mục có đường dẫn dài nhất bao màn đang mở (cùng cách chọn với breadcrumb)
  const activeKey = menuEntryFor(menu, pathname)?.item.key;

  // Open the group that contains the current page when navigating.
  useEffect(() => {
    const group = menu.find((m) => m.children?.some((c) => c.key === activeKey));
    if (group) setOpen((o) => (o[group.label] ? o : { [group.label]: true }));
  }, [activeKey, menu]);

  useEffect(() => {
    try {
      localStorage.setItem(OPEN_GROUPS_KEY, JSON.stringify(open));
    } catch {
      /* storage blocked: keep in memory only */
    }
  }, [open]);

  // Nhóm đang mở: tải trước các trang trong nhóm khi rảnh ⇒ bấm mục kế tiếp không phải chờ chunk
  useEffect(() => {
    const group = menu.find((m) => m.children && open[m.label]);
    return group ? prefetchWhenIdle(group.children.map((c) => c.to)) : undefined;
  }, [menu, open]);
  const prefetchGroup = (item) => () => item.children.forEach((c) => prefetchPath(c.to));
  const prefetchItem = (to) => () => prefetchPath(to);
  // URL đổi ngay khi bấm nhưng trang mới còn chờ chunk ⇒ bấm lại cùng mục không đẩy thêm lượt điều hướng
  const skipIfOpening = (to) => (event) => {
    if (window.location.pathname === to) event.preventDefault();
  };

  const toggleGroup = (label) => {
    if (collapsed) {
      onExpand();
      setOpen((o) => ({ ...o, [label]: true }));
      return;
    }
    // Chỉ mở một nhóm tại một thời điểm ⇒ menu ngắn, dễ tìm
    setOpen((o) => (o[label] ? {} : { [label]: true }));
  };

  // Thông báo là module trong menu chính; tài khoản giữ trong khu Chung.
  const isGeneral = (item) => item.key === 'system';
  // Mục liền nhau cùng `section` (vd. khu Bán trú) gom dưới một nhãn; mục không có section nằm dưới "Menu"
  const sections = menu
    .filter((item) => !isGeneral(item))
    .reduce((acc, item) => {
      const label = item.section || 'Menu';
      if (acc.at(-1)?.label === label) acc.at(-1).items.push(item);
      else acc.push({ label, items: [item] });
      return acc;
    }, []);
  const renderItem = (item) => {
    if (!item.children) {
      return (
        <NavLink
          key={item.label}
          to={item.to}
          end={item.to === '/'}
          className={({ isActive }) => `nav-item ${isActive ? 'nav-item--active' : ''}`}
          title={item.label}
          onMouseEnter={prefetchItem(item.to)}
          onFocus={prefetchItem(item.to)}
          onClick={skipIfOpening(item.to)}
        >
          {iconChip(item)}
          <span className="nav-item__label">{item.label}</span>
        </NavLink>
      );
    }
    const groupActive = item.children.some((c) => c.key === activeKey);
    const expanded = !!open[item.label] && !collapsed;
    const subId = `nav-sub-${item.label}`;
    return (
      <div
        key={item.label}
        className="nav-group"
        onMouseEnter={collapsed ? placeFlyout : undefined}
        onFocus={collapsed ? placeFlyout : undefined}
      >
        <button
          type="button"
          className={`nav-item ${groupActive ? 'nav-item--group-active' : ''}`}
          onMouseEnter={prefetchGroup(item)}
          onFocus={prefetchGroup(item)}
          onClick={() => toggleGroup(item.label)}
          aria-expanded={expanded}
          aria-controls={subId}
          title={item.label}
        >
          {iconChip(item)}
          <span className="nav-item__label">{item.label}</span>
          <CaretDown size={14} className={`nav-item__chev ${expanded ? 'nav-item__chev--open' : ''}`} />
        </button>

        <div id={subId} className={`nav-sub-wrap ${expanded ? 'nav-sub-wrap--open' : ''}`}>
          <div className="nav-sub" inert={expanded ? undefined : ''}>
            {item.children.map((child) => (
              <NavLink
                key={child.label}
                to={child.to}
                end={!!child.exact}
                onClick={skipIfOpening(child.to)}
                className={() => `nav-sub__item ${child.key === activeKey ? 'nav-sub__item--active' : ''}`}
                title={child.label}
              >
                {child.label}
              </NavLink>
            ))}
          </div>
        </div>

        {collapsed && (
          <div className="nav-flyout" role="menu" aria-label={item.label}>
            <div className="nav-flyout__title">{item.label}</div>
            {item.children.map((child) => (
              <NavLink
                key={child.label}
                to={child.to}
                end={!!child.exact}
                role="menuitem"
                onClick={skipIfOpening(child.to)}
                className={() => `nav-sub__item ${child.key === activeKey ? 'nav-sub__item--active' : ''}`}
              >
                {child.label}
              </NavLink>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside
      className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''} ${drawer ? 'sidebar--drawer' : ''} ${drawerOpen ? 'sidebar--open' : ''} ${resizing ? 'sidebar--resizing' : ''}`}
      style={resizable ? { '--sidebar-width': `${width}px` } : undefined}
    >
      {/* Logo về Trang chủ; nút thu gọn/mở rộng nằm ngay cạnh (ngăn kéo màn hẹp thì là nút đóng) */}
      <div className="sidebar__brand">
        <Link to="/" className="sidebar__home" aria-label="Về Trang chủ" title="Về Trang chủ">
          <Logo collapsed={collapsed} size={36} />
        </Link>
        <button
          type="button"
          className="icon-btn sidebar__toggle"
          onClick={onToggle}
          aria-label={drawer ? 'Đóng menu' : collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          title={drawer ? 'Đóng menu' : collapsed ? 'Mở rộng menu' : 'Thu gọn menu'}
          aria-expanded={drawer ? drawerOpen : !collapsed}
        >
          {drawer ? <X size={20} /> : collapsed ? <SidebarExpand size={20} /> : <SidebarCollapse size={20} />}
        </button>
      </div>
      <div className="sidebar__scroll">
        {sections.map(({ label, items }, index) => (
          <Fragment key={`${index}-${label}`}>
            <div className="sidebar__label" aria-hidden="true" title={label}>
              {label}
            </div>
            <nav className="sidebar__nav" aria-label={label === 'Menu' ? 'Menu chính' : `Menu ${label.toLowerCase()}`}>
              {items.map(renderItem)}
            </nav>
          </Fragment>
        ))}
        {menu.some(isGeneral) && (
          <>
            <div className="sidebar__label" aria-hidden="true">
              Chung
            </div>
            <nav className="sidebar__nav" aria-label="Menu chung">
              {menu.filter(isGeneral).map(renderItem)}
            </nav>
          </>
        )}
      </div>
      <div className="sidebar__footer">
        <UserMenu collapsed={collapsed} />
      </div>
      {resizable && (
        <div
          className="sidebar__resizer no-print"
          role="separator"
          aria-orientation="vertical"
          aria-label="Đổi độ rộng menu"
          aria-valuenow={width}
          aria-valuemin={SIDEBAR_MIN_WIDTH}
          aria-valuemax={SIDEBAR_MAX_WIDTH}
          title="Kéo để đổi độ rộng menu"
          tabIndex={0}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          onLostPointerCapture={endResize}
          onKeyDown={keyResize}
        />
      )}
    </aside>
  );
}
