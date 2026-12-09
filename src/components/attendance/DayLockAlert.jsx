import { CalendarX, Info } from '@/components/ui/icons';

/** Shows the cut-off state of the day (MSG22, MSG24). */
export function DayLockAlert({ sheet }) {
  if (!sheet) return null;
  if (!sheet.schoolDay)
    return (
      <div className="alert alert--warning mb-16">
        <CalendarX size={18} />
        <div>Ngày đã chọn không phải ngày học.</div>
      </div>
    );
  if (sheet.notOpenYet)
    return (
      <div className="alert alert--info mb-16" role="status">
        <Info size={18} />
        <div>
          Chưa đến giờ điểm danh. Điểm danh và báo ăn mở từ <b>{sheet.dropoffOpenFrom}</b> hôm nay.
        </div>
      </div>
    );
  // Giờ khóa đã hiện ở chip trạng thái nên không lặp lại thành banner
  if (sheet.locked) return null;
  return (
    <div className="alert alert--info mb-16">
      <Info size={18} />
      <div>
        Điểm danh và báo ăn trước <b>{sheet.cutoff}</b> hôm nay.
      </div>
    </div>
  );
}
