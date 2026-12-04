import { Button } from '@/components';
import { ArrowRight } from '@/components/ui/icons';

const ROUNDS = [
  { round: 1, title: 'Cân đối lần 1 · Dự kiến' },
  { round: 2, title: 'Cân đối lần 2 · Sau chốt suất' },
];

/** Trạng thái một lần cân đối theo cờ BE trả: bị chặn (chờ), đã lưu và còn đúng (xong), còn lại là chưa xong. */
const stepOf = (view, dirty) => {
  if (!view) return { state: 'todo', note: 'Bấm để mở' };
  // Câu lý do do BE viết sẵn (vd. "chờ các điểm trường xác nhận suất ăn"), chỉ viết hoa chữ đầu
  if (view.blockedReason) return { state: 'wait', note: view.blockedReason.charAt(0).toUpperCase() + view.blockedReason.slice(1) };
  if (dirty) return { state: 'todo', note: 'Có thay đổi chưa lưu' };
  if (view.stale) return { state: 'todo', note: 'Cần cân đối lại' };
  if (!view.saved) return { state: 'todo', note: 'Chưa lưu' };
  return { state: 'done', note: view.passed ? 'Đã lưu · đạt' : 'Đã lưu · chưa đạt' };
};

/**
 * Tiến trình hai lần cân đối của ngày theo thứ tự thời gian (`<ol>`): dot đặc = đã lưu, dot xoay = đang chờ (vd. chưa chốt suất),
 * dot rỗng = chưa xong; đường nối dừng ở mốc cuối. Nút "Mở lần …" chuyển lần cân đối (qua bộ chặn rời màn của trang).
 */
export function BalanceRoundTimeline({ round, views, dirty, onRound }) {
  return (
    <ol className="td-bal-tl" aria-label="Tiến trình cân đối trong ngày">
      {ROUNDS.map((item) => {
        const current = item.round === round;
        const { state, note } = stepOf(views[item.round], current && dirty);
        return (
          <li key={item.round} className={`td-bal-tl__item td-bal-tl__item--${state}`} aria-current={current ? 'step' : undefined}>
            <span className="td-bal-tl__sep" aria-hidden="true">
              <span className="td-bal-tl__dot" />
              <span className="td-bal-tl__line" />
            </span>
            <div className={`td-bal-tl__body${current ? ' td-bal-tl__body--current' : ''}`}>
              <div className="td-bal-tl__text">
                <b>{item.title}</b>
                <span className="text-sm muted">{note}</span>
              </div>
              {current ? (
                <span className="chip chip--blue">Đang xem</span>
              ) : (
                onRound && (
                  <Button size="sm" variant="outline-primary" icon={ArrowRight} onClick={() => onRound(item.round)}>
                    Mở lần {item.round}
                  </Button>
                )
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
