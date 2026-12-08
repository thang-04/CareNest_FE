import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { EmptyState, ErrorState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { NotificationItem, NotificationSkeleton } from '@/components/ui/NotificationItem';
import { Bell, Checks } from '@/components/ui/icons';
import { useToast } from '@/contexts/ToastContext';
import { useNotifications } from '@/hooks/useNotifications';
import { useClickOutside } from '@/hooks/useClickOutside';
import { useGuardedNavigate } from '@/hooks/useLeaveGuard';
import { notificationTarget } from '@/utils/notifications/notificationTarget.mjs';
import { groupNotificationsByDay } from '@/utils/notifications/groupNotificationsByDay.mjs';

const PANEL_LIMIT = 12;

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState('all');
  const [markingAll, setMarkingAll] = useState(false);
  const ref = useRef(null);
  const bellRef = useRef(null);
  const navigate = useGuardedNavigate();
  const toast = useToast();
  const { notifications, unreadCount, loading, error, reload, markRead, markAllRead } = useNotifications();
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close, open);
  // Nảy badge khi số chưa đọc tăng sau lần tải đầu; đổi key để chạy lại hiệu ứng
  const [bump, setBump] = useState(0);
  const prevCount = useRef(null);
  useEffect(() => {
    if (loading) return;
    if (prevCount.current !== null && unreadCount > prevCount.current) setBump((n) => n + 1);
    prevCount.current = unreadCount;
  }, [loading, unreadCount]);

  const groups = useMemo(() => {
    const visible = tab === 'unread' ? notifications.filter((n) => !n.read) : notifications;
    return groupNotificationsByDay(visible.slice(0, PANEL_LIMIT));
  }, [notifications, tab]);

  const openNotification = async (n) => {
    setOpen(false);
    if (!n.read) {
      try {
        await markRead(n.id);
      } catch {
        // Đánh dấu đã đọc lỗi không được chặn việc mở nội dung thông báo
      }
    }
    navigate(notificationTarget(n));
  };

  const readAll = async () => {
    setMarkingAll(true);
    try {
      await markAllRead();
    } catch (err) {
      toast.error(err, 'Không đánh dấu được thông báo');
    } finally {
      setMarkingAll(false);
    }
  };

  const openAll = () => {
    setOpen(false);
    navigate('/notifications');
  };

  const renderList = () => {
    if (error && !notifications.length) return <ErrorState error={error} onRetry={reload} />;
    if (loading && !notifications.length) return <NotificationSkeleton />;
    if (!groups.length) {
      return tab === 'unread' ? (
        <EmptyState size="sm" title="Bạn đã đọc hết thông báo" description="Thông báo mới sẽ hiện ở đây." />
      ) : (
        <EmptyState size="sm" title="Chưa có thông báo" description="Việc cần duyệt, nhắc việc và tin nhà trường gửi bạn sẽ hiện ở đây." />
      );
    }
    return groups.map((group) => (
      <section key={group.key} aria-label={group.label}>
        <div className="notif-day">{group.label}</div>
        {group.items.map((n) => (
          <NotificationItem key={n.id} notification={n} onClick={() => openNotification(n)} />
        ))}
      </section>
    ));
  };

  return (
    // Esc trong panel: useClickOutside đóng, ở đây trả focus về chuông để bàn phím không bị lạc
    <div className="dropdown" ref={ref} onKeyDown={(e) => e.key === 'Escape' && bellRef.current?.focus()}>
      <button
        ref={bellRef}
        type="button"
        className="icon-btn header__bell"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Thông báo (${unreadCount} chưa đọc)`}
        aria-expanded={open}
        aria-haspopup="dialog"
      >
        <Bell size={22} />
        {unreadCount > 0 && (
          <span key={bump} className={`badge-dot ${bump ? 'badge-dot--bump' : ''}`}>
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <div className="dropdown__panel notif-panel" role="dialog" aria-label="Thông báo">
          <div className="notif-panel__head">
            <div>
              <span className="fw-600">Thông báo</span>
              {unreadCount > 0 && <span className="notif-panel__count">· {unreadCount} chưa đọc</span>}
            </div>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" icon={Checks} loading={markingAll} onClick={readAll}>
                Đọc hết
              </Button>
            )}
          </div>
          <div className="notif-tabs">
            <Tabs
              variant="pill"
              ariaLabel="Lọc thông báo"
              value={tab}
              onChange={setTab}
              items={[
                { key: 'all', label: 'Tất cả' },
                { key: 'unread', label: 'Chưa đọc', count: unreadCount || null },
              ]}
            />
          </div>
          <div className="notif-panel__list">{renderList()}</div>
          <Button variant="link" className="notif-panel__all" onClick={openAll}>
            Xem tất cả thông báo
          </Button>
        </div>
      )}
    </div>
  );
}
