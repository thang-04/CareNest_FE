import { Link } from 'react-router-dom';
import {
  Award,
  Baby,
  Bell,
  BookOpen,
  Briefcase,
  CalendarDays,
  CalendarX,
  ClipboardCheck,
  Clock,
  DoorOpen,
  HeartPulse,
  ListChecks,
  MessageSquareText,
  NotebookPen,
  Package,
  Soup,
  UserCheck,
  UserCircle,
  Users,
  Utensils,
} from './icons';
import { notificationMeta } from '@/utils/notificationLabel.mjs';
import { formatDateTime, formatNotificationTime } from '@/utils/format';

const ICONS = {
  announcement: MessageSquareText,
  education: BookOpen,
  health: HeartPulse,
  pickup: DoorOpen,
  menu: Soup,
  meal: Utensils,
  leave: CalendarX,
  assessment: ClipboardCheck,
  comment: NotebookPen,
  attendance: UserCheck,
  child: Baby,
  guardian: Users,
  account: UserCircle,
  staff: Briefcase,
  cutoff: Clock,
  reward: Award,
  schoolYear: CalendarDays,
  reminder: ListChecks,
  asset: Package,
  default: Bell,
};

/**
 * Một dòng thông báo dùng chung cho chuông ở header và trang Thông báo.
 * Có `to` ⇒ render Link (giữ Ctrl/⌘-click mở tab mới), không có ⇒ button.
 */
export function NotificationItem({ notification, to, onClick }) {
  const meta = notificationMeta(notification.type, notification.typeLabel);
  const Icon = ICONS[meta.icon] || Bell;
  const className = ['notif-item', `notif-item--${meta.tone}`, notification.read ? 'notif-item--read' : 'notif-item--unread'].join(' ');
  const content = (
    <>
      <span className="notif-item__icon" aria-hidden="true">
        <Icon size={18} />
      </span>
      <span className="notif-item__body">
        <span className="notif-item__title">
          {!notification.read && <span className="sr-only">Chưa đọc: </span>}
          {notification.title}
        </span>
        {notification.message && <span className="notif-item__msg">{notification.message}</span>}
        <span className="notif-item__meta">
          {meta.label} ·{' '}
          <time dateTime={notification.createdAt} title={formatDateTime(notification.createdAt)}>
            {formatNotificationTime(notification.createdAt)}
          </time>
        </span>
      </span>
      {!notification.read && <span className="notif-item__dot" aria-hidden="true" />}
    </>
  );
  return to ? (
    <Link to={to} className={className} onClick={onClick}>
      {content}
    </Link>
  ) : (
    <button type="button" className={className} onClick={onClick}>
      {content}
    </button>
  );
}

/** Khung chờ khi tải lần đầu: giữ đúng chiều cao dòng thông báo để danh sách không giật. */
export function NotificationSkeleton({ rows = 3 }) {
  return (
    <div role="status" aria-label="Đang tải thông báo">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="notif-item notif-item--skeleton" aria-hidden="true">
          <span className="notif-item__icon skeleton" />
          <span className="notif-item__body">
            <span className="skeleton" />
            <span className="skeleton" />
          </span>
        </div>
      ))}
    </div>
  );
}
