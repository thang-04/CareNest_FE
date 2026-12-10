import { childNameWithHistory } from '@/utils/childHistory';
import { Clock, Phone, Send } from '@/components/ui/icons';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { actionSummary, symptomLabels } from '@/utils/dailyHealthValidation';
import { formatDate, formatDateTime } from '@/utils/format';
import '@/styles/modules/attendance.css';
import { TemperatureBadge } from '@/components/attendance/TemperatureBadge';

const NOTIFICATION_CHIPS = {
  PENDING: { tone: 'orange', icon: Clock, label: 'Chưa gửi được thông báo phụ huynh' },
  DEMO_QUEUED: { tone: 'blue', icon: Send, label: 'Đã gửi thông báo phụ huynh' },
};

const timeOf = (iso) => formatDateTime(iso).split(' ')[1] || '—';

/** Một dòng trạng thái thông báo phụ huynh của lần ghi nhận gần nhất (mọi lần cập nhật đều báo phụ huynh). */
function NotificationLine({ entries }) {
  const noted = entries.find((entry) => entry.notificationStatus !== 'NOT_REQUIRED');
  // BE không trả trạng thái thông báo ⇒ không hiện, tránh báo sai "chưa thông báo"
  if (!noted) return null;
  const chip = NOTIFICATION_CHIPS[noted.notificationStatus] || NOTIFICATION_CHIPS.PENDING;
  const notice = noted.parentNotifications?.[0];
  return (
    <div className="dd-health__actions mb-8">
      <StatusBadge tone={chip.tone} icon={chip.icon} label={`${chip.label}${notice ? ` · ${formatDateTime(notice.createdAt)}` : ''}`} />
      {notice && (
        <span className="muted text-sm">tới {[...new Set(noted.parentNotifications.map((n) => n.recipientName))].join(', ')}</span>
      )}
    </div>
  );
}

/** Chi tiết chỉ xem: các lần ghi nhận sức khỏe trong ngày của một trẻ và trạng thái thông báo phụ huynh. */
export function DailyHealthHistoryModal({ open, child, date, history, loading, error, onRetry, onClose }) {
  // "Mới nhất" tính trên các lần không bị đánh dấu ghi nhầm
  const latest = history?.entries.find((entry) => !entry.mistake);
  return (
    <Modal
      open={open}
      title={`Sức khỏe trong ngày – ${childNameWithHistory(child?.childName || '', history?.historyStatus || child?.historyStatus)}`}
      size="table"
      onClose={onClose}
      footer={
        <button className="btn" type="button" onClick={onClose}>
          Đóng
        </button>
      }
    >
      <p className="muted text-sm mb-12">{[child?.childCode, child?.className, formatDate(date)].filter(Boolean).join(' · ')}</p>
      {error ? (
        <ErrorState error={error} onRetry={error.status === 403 || error.status === 404 ? undefined : onRetry} />
      ) : loading || !history ? (
        <LoadingState />
      ) : (
        <div className="dd-health__contact mb-12" role="group" aria-label="Liên hệ phụ huynh">
          <strong>
            <Phone size={16} /> Liên hệ phụ huynh
          </strong>
          {!history.contacts?.length ? (
            <span className="muted text-sm">Chưa có thông tin phụ huynh trong hồ sơ nhập học.</span>
          ) : (
            history.contacts.map((contact, index) => (
              <div className="dd-health__contact-person" key={`${contact.fullName}:${index}`}>
                <span>
                  {contact.relation} · {contact.fullName || 'Chưa có thông tin'}
                </span>
                <span className="dd-health__phone">{contact.phone || 'Chưa có số'}</span>
              </div>
            ))
          )}
        </div>
      )}
      {error || loading || !history ? null : history.entries.length === 0 ? (
        <EmptyState title="Chưa có lần ghi nhận" description="Trẻ chưa được ghi nhận sức khỏe trong ngày đã chọn." />
      ) : (
        <>
          <NotificationLine entries={history.entries} />
          {/* Mỗi lần đo 1 dòng, mới nhất ở trên; 5–6 lần vẫn vừa một màn */}
          <div className="table-wrap dd-hist">
            <table className="table table--grid table--compact dd-roll">
              <thead>
                <tr>
                  <th>Giờ</th>
                  <th className="num">Thân nhiệt</th>
                  <th>Quan sát / biểu hiện</th>
                  <th>Ghi chú</th>
                  <th>Xử trí</th>
                  <th>Giáo viên</th>
                </tr>
              </thead>
              <tbody>
                {history.entries.map((entry) => (
                  <tr key={entry.id} className={entry.mistake ? 'dd-health__mistaken' : entry === latest ? 'dd-hist__latest' : ''}>
                    <td className="nowrap">
                      {timeOf(entry.recordedAt)}
                      {entry === latest && history.entries.length > 1 && <span className="chip chip--blue dd-hist__tag">Mới nhất</span>}
                      {entry.mistake && <span className="chip chip--orange dd-hist__tag">Ghi nhầm</span>}
                    </td>
                    <td className="num nowrap center">
                      <TemperatureBadge value={entry.temperature} />
                    </td>
                    <td>
                      {entry.observation === 'NOTED' ? 'Có dấu hiệu' : 'Bình thường'}
                      {entry.symptoms?.length ? <div className="muted text-xs">{symptomLabels(entry.symptoms)}</div> : null}
                    </td>
                    <td className="dd-hist__note">
                      {entry.note || '—'}
                      {entry.mistake && (
                        <div className="text-xs">
                          Ghi nhầm ({entry.mistake.markedByName}, {timeOf(entry.mistake.markedAt)}): {entry.mistake.reason}
                        </div>
                      )}
                    </td>
                    <td>
                      {actionSummary([entry]) || '—'}
                      {entry.earlyPickup && (
                        <div className="muted text-xs">
                          {entry.earlyPickup.fullName
                            ? `${entry.earlyPickup.relation} ${entry.earlyPickup.fullName} đã đón lúc ${entry.earlyPickup.time}`
                            : `Đã trả trẻ lúc ${entry.earlyPickup.time}`}
                        </div>
                      )}
                      {entry.referral && <div className="muted text-xs">{entry.referral.place}</div>}
                    </td>
                    <td className="nowrap">{entry.recordedByName}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}
