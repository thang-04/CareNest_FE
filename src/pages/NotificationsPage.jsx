import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, EmptyState, ErrorState, LABELS, PageHeader, PageToolbar, Pagination, SelectField, paginate } from '@/components';
import { CheckCheck, RotateCcw } from '@/components/ui/icons';
import { FilterChips } from '@/components/ui/FilterChips';
import { NotificationItem, NotificationSkeleton } from '@/components/ui/NotificationItem';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { Tabs } from '@/components/ui/Tabs';
import { AnnouncementAlert } from '@/components/announcement/announcementUi';
import { useFilterParams } from '@/hooks/useFilterParams';
import { useNotifications } from '@/hooks/useNotifications';
import { notificationTarget } from '@/utils/notifications/notificationTarget.mjs';
import { groupNotificationsByDay } from '@/utils/notifications/groupNotificationsByDay.mjs';
import { NOTIFICATION_RANGES, filterNotifications, notificationGroupOptions } from '@/utils/notifications/filterNotifications.mjs';

// BE chỉ trả tối đa 100 tin mới nhất, chưa có tham số trang/lọc ⇒ lọc và chia trang trên danh sách đã tải
const FEED_LIMIT = 100;
const PAGE_SIZE = 20;
const FILTER_DEFAULTS = { status: '', group: '', range: '', q: '' };

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { notifications, unreadCount, loading, error, reload, markRead, markAllRead } = useNotifications({ limit: FEED_LIMIT });
  const [filters, setFilters, resetFilters, activeKeys] = useFilterParams(FILTER_DEFAULTS);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');

  const filtered = useMemo(() => filterNotifications(notifications, filters), [notifications, filters]);
  const groupOptions = useMemo(() => notificationGroupOptions(notifications), [notifications]);
  const lastPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  // Đọc tin ở tab Chưa đọc làm danh sách ngắn lại ⇒ không để trang hiện tại vượt quá trang cuối
  const currentPage = Math.min(page, lastPage);
  const groups = useMemo(() => groupNotificationsByDay(paginate(filtered, currentPage, PAGE_SIZE)), [filtered, currentPage]);

  const change = (key) => (value) => {
    setFilters({ [key]: value });
    setPage(1);
  };
  const reset = () => {
    resetFilters();
    setPage(1);
  };
  const chipLabels = {
    group: `Nhóm: ${filters.group}`,
    range: `Thời gian: ${NOTIFICATION_RANGES.find((r) => r.value === filters.range)?.label || filters.range}`,
    q: `Từ khóa: ${filters.q}`,
  };
  const chips = activeKeys
    .filter((key) => chipLabels[key])
    .map((key) => ({ key, label: chipLabels[key], onRemove: () => change(key)('') }));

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
    if (!notifications.length) {
      return (
        <EmptyState
          title="Chưa có thông báo"
          description="Thông báo về phê duyệt, phân công và thay đổi liên quan đến bạn sẽ hiện ở đây."
        />
      );
    }
    if (!filtered.length) {
      return filters.status === 'unread' && activeKeys.length === 1 ? (
        <EmptyState title="Bạn đã đọc hết thông báo" description="Thông báo mới sẽ hiện ở đây." />
      ) : (
        <EmptyState
          title="Không có thông báo khớp bộ lọc"
          description="Thử bỏ bớt điều kiện lọc."
          action={
            <Button size="sm" icon={RotateCcw} onClick={reset}>
              {LABELS.resetFilters}
            </Button>
          }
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
                : `${unreadCount ? `${unreadCount} thông báo chưa đọc` : 'Bạn đã đọc tất cả thông báo'} · hiện tối đa ${FEED_LIMIT} thông báo mới nhất`}
          </span>
        }
      >
        <Button variant="outline-primary" size="sm" icon={CheckCheck} loading={busy} disabled={!unreadCount} onClick={readAll}>
          Đánh dấu tất cả đã đọc
        </Button>
      </PageToolbar>
      <AnnouncementAlert>{actionError}</AnnouncementAlert>
      <section className="card notif-list">
        <div className="filter-bar filter-bar--aligned notif-list__filters">
          <Tabs
            variant="pill"
            ariaLabel="Lọc theo trạng thái đọc"
            value={filters.status || 'all'}
            onChange={(key) => change('status')(key === 'all' ? '' : key)}
            items={[
              { key: 'all', label: 'Tất cả' },
              { key: 'unread', label: 'Chưa đọc', count: unreadCount || null },
            ]}
          />
          <SelectField
            aria-label="Nhóm thông báo"
            value={filters.group}
            onChange={(e) => change('group')(e.target.value)}
            placeholder="Tất cả nhóm"
            options={groupOptions}
          />
          <SelectField
            aria-label="Khoảng thời gian"
            value={filters.range}
            onChange={(e) => change('range')(e.target.value)}
            placeholder="Mọi thời gian"
            options={NOTIFICATION_RANGES}
          />
          <SearchSubmit value={filters.q} placeholder="Tìm tiêu đề, nội dung" label="Tìm thông báo" onSearch={change('q')} />
          <Button icon={RotateCcw} onClick={reset} disabled={!activeKeys.length}>
            {LABELS.resetFilters}
          </Button>
        </div>
        <FilterChips count={loading ? null : filtered.length} unit="thông báo" chips={chips} />
        {renderList()}
        {filtered.length > PAGE_SIZE && (
          <Pagination page={currentPage} total={filtered.length} onChange={setPage} pageSize={PAGE_SIZE} unit="thông báo" />
        )}
      </section>
    </div>
  );
}
