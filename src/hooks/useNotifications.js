import { useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useAsync } from './useAsync';
import { usePolling } from './usePolling';
import { getNotificationFeed, markAllNotificationsRead, markNotificationRead } from '@/services/notificationService';

/** limit: số thông báo mới nhất lấy về (BE mặc định 50, tối đa 100); bỏ trống = mặc định của BE. */
export function useNotifications({ limit } = {}) {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => getNotificationFeed(user.id, { limit }), [user?.id, limit], {
    refreshOnDataChange: true,
    enabled: !!user,
  });

  // Spec 003 FR-012: chuông tự cập nhật ≤30 giây khi có gói/hồ sơ gửi tới
  usePolling(() => reload({ silent: true }), { enabled: !!user });

  const markRead = useCallback(
    async (id) => {
      await markNotificationRead(id);
      reload({ silent: true });
    },
    [reload],
  );

  const markAllRead = useCallback(async () => {
    await markAllNotificationsRead(user.id);
    reload({ silent: true });
  }, [reload, user?.id]);

  const notifications = data?.items || [];
  return { notifications, unreadCount: data?.unreadCount ?? 0, loading, error, reload, markRead, markAllRead };
}
