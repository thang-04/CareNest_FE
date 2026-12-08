import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState, ErrorState, PageHeader, PageToolbar } from '@/components';
import { CheckCheck } from '@/components/ui/icons';
import { NotificationItem, NotificationSkeleton } from '@/components/ui/NotificationItem';
import { Tabs } from '@/components/ui/Tabs';
import { AnnouncementAlert } from '@/components/announcement/announcementUi';
import { useNotifications } from '@/hooks/useNotifications';
import { notificationTarget } from '@/utils/notifications/notificationTarget.mjs';
import { groupNotificationsByDay } from '@/utils/notifications/groupNotificationsByDay.mjs';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, error, reload, markRead, markAllRead } = useNotifications();
  const [tab, setTab] = useState('all');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const groups = useMemo(
    () => groupNotificationsByDay(tab === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, tab],
  );
  const open = async (event, notification) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    setActionError('');
    try {
      if (!notification.read) await markRead(notification.id);
      navigate(notificationTarget(notification));
    } catch (e) {
      setActionError(e.message);
    }
  };
  const readAll = async () => {
    setBusy(true);
    setActionError('');
    try {
      await markAllRead();
    } catch (e) {
      setActionError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const renderList = () => {
    if (error && !notifications.length) return <ErrorState error={error} onRetry={reload} />;
    if (loading && !notifications.length) return <NotificationSkeleton rows={5} />;
    if (!groups.length) {
      return tab === 'unread' ? (
        <EmptyState title="Bạn đã đọc hết thông báo" description="Thông báo mới sẽ hiện ở đây." />
      ) : (
        <EmptyState
          title="Chưa có thông báo"
          description="Thông báo về phê duyệt, phân công và thay đổi liên quan đến bạn sẽ hiện ở đây."
        />
      );
    }
    return groups.map((group) => (
      <section key={group.key} aria-label={group.label}>
        <div className="notif-day">{group.label}</div>
        {group.items.map((notification) => (
          <NotificationItem
            key={notification.id}
            notification={notification}
            to={notificationTarget(notification)}
            onClick={(event) => open(event, notification)}
          />
        ))}
      </section>
    ));
  };
  return (
    <div className="page page--toolbar announcement-page">
      <PageHeader title="Thông báo" crumbs={[{ label: 'Trang chủ', to: '/' }, { label: 'Thông báo' }]} />
      <PageToolbar
        aria-label="Thao tác thông báo của tôi"
        summary={
          <span className="text-sm muted" role="status">
            {loading && !notifications.length
              ? 'Đang tải thông báo…'
              : error && !notifications.length
                ? 'Thông báo của bạn'
                : unreadCount
                  ? `${unreadCount} thông báo chưa đọc`
                  : 'Bạn đã đọc tất cả thông báo'}
          </span>
        }
      >
        <Button variant="outline-primary" size="sm" icon={CheckCheck} loading={busy} disabled={!unreadCount} onClick={readAll}>
          Đánh dấu tất cả đã đọc
        </Button>
      </PageToolbar>
      <AnnouncementAlert>{actionError}</AnnouncementAlert>
      <section className="card notif-list">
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
        {renderList()}
      </section>
    </div>
  );
}
