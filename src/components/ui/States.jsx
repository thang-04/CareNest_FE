import { useEffect } from 'react';
import { Check, WarningCircle, AlertOctagon, RefreshCw, Lock, SearchX } from '@/components/ui/icons';
import { UNAUTHORIZED_EVENT } from '@/services/http/tokenStorage';
import { useAppearance } from '@/contexts/AppearanceContext';
import { LottiePlayer } from './LottiePlayer';

const loadCheckmark = () => import('@/assets/lottie/checkmark.json');

/** Ba chấm màu logo nảy lần lượt; trong nút thì theo màu chữ của nút. `deferred`: chờ tải dữ liệu, chỉ hiện khi tải lâu. */
export const Spinner = ({ small, deferred }) => (
  <span className={`spinner ${small ? 'spinner--sm' : ''} ${deferred ? 'spinner--deferred' : ''}`} role="status" aria-label="Đang tải">
    <i />
    <i />
    <i />
  </span>
);

export function LoadingState({ text = 'Đang tải dữ liệu...' }) {
  return (
    <div className="state state--loading">
      <Spinner />
      <div>{text}</div>
    </div>
  );
}

export function SkeletonRows({ rows = 5, cols = 6 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, r) => (
        <tr key={r}>
          {Array.from({ length: cols }).map((__, c) => (
            <td key={c}>
              <div className="skeleton" style={{ width: `${50 + ((r * 7 + c * 13) % 45)}%` }} />
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}

/**
 * Màn trống (X2): tranh vẽ nhỏ chọn ngẫu nhiên (ổn định trong ngày theo tiêu đề); prop `icon` cũ được bỏ qua.
 * `size="sm"`: bản gọn cho chỗ hẹp (dropdown, panel); bỏ trống giữ nguyên cỡ cũ.
 */
export function EmptyState({ title = 'Chưa có dữ liệu', description, action, size }) {
  const { emptySceneUrl } = useAppearance();
  return (
    <div className={size === 'sm' ? 'state state--sm' : 'state'}>
      <div className="state__art" style={{ '--empty-scene': `url('${emptySceneUrl(title)}')` }} aria-hidden="true" />
      <div className="state__title">{title}</div>
      {description && <div className="state__desc">{description}</div>}
      {action}
    </div>
  );
}

/** 403/404 là kết quả hợp lệ từ BE (không quyền / không tồn tại hoặc ngoài phạm vi): thử lại không giúp gì nên không có nút "Thử lại". */
const BLOCKED = {
  403: { icon: Lock, title: 'Bạn không có quyền xem dữ liệu này' },
  404: { icon: SearchX, title: 'Không tìm thấy dữ liệu' },
};

export function ErrorState({ error, onRetry }) {
  const expired = error?.status === 401;
  // 401 lọt tới màn hình (client không tự phát) vẫn đi luồng hết phiên chung: về trang đăng nhập ngay
  useEffect(() => {
    if (expired) window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT));
  }, [expired]);
  if (expired) return <LoadingState text="Phiên đăng nhập đã hết hạn, đang chuyển tới trang đăng nhập..." />;
  const blocked = BLOCKED[error?.status];
  if (blocked) {
    const Icon = blocked.icon;
    return (
      <div className="state">
        <div className="state__icon">
          <Icon size={26} />
        </div>
        <div className="state__title">{blocked.title}</div>
        {error?.message && <div className="state__desc">{error.message}</div>}
      </div>
    );
  }
  return (
    <div className="state state--error">
      <div className="state__icon">
        <AlertOctagon size={26} />
      </div>
      <div className="state__title">{error?.status === 0 ? 'Không kết nối được máy chủ' : 'Không tải được dữ liệu'}</div>
      <div className="state__desc">{error?.message || 'Đã có lỗi xảy ra.'}</div>
      {onRetry && (
        <button className="btn btn--sm mt-8" onClick={() => onRetry()}>
          <RefreshCw size={14} /> Thử lại
        </button>
      )}
    </div>
  );
}

/**
 * Lớp phủ gửi form: đặt trong khối có `position: relative`.
 * state: 'sending' | 'done' | 'error'. Nút "Thử lại" chỉ hiện khi có onRetry.
 */
export function SubmitOverlay({ state = 'sending', text, sub, onRetry, onClose }) {
  const defaults = { sending: 'Đang gửi…', done: 'Đã gửi', error: 'Chưa gửi được' };
  return (
    <div className={`submit-veil submit-veil--${state}`} role="status" aria-live="polite">
      {state === 'sending' && <Spinner />}
      {state === 'done' && (
        <LottiePlayer
          load={loadCheckmark}
          loop={false}
          className="submit-veil__check"
          fallback={
            <span className="submit-veil__icon">
              <Check size={24} />
            </span>
          }
        />
      )}
      {state === 'error' && (
        <span className="submit-veil__icon" aria-hidden="true">
          <WarningCircle size={24} />
        </span>
      )}
      <div>{text || defaults[state]}</div>
      {sub && <div className="submit-veil__sub">{sub}</div>}
      {state === 'error' && (onRetry || onClose) && (
        <div className="row row--center">
          {onClose && (
            <button className="btn btn--sm" onClick={onClose}>
              Đóng
            </button>
          )}
          {onRetry && (
            <button className="btn btn--sm btn--primary" onClick={onRetry}>
              <RefreshCw size={14} /> Thử lại
            </button>
          )}
        </div>
      )}
    </div>
  );
}
