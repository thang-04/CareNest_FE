import { useRef } from 'react';
import { Link, Navigate, Outlet, useLocation } from 'react-router-dom';
import { loginTarget } from '@/routes/loginTarget';
import { useAuth } from '@/contexts/AuthContext';
import { ErrorState } from '@/components/ui/States';
import { AppSplash } from '@/components/ui/AppSplash';
import { StandaloneStatus } from '@/components/ui/StandaloneStatus';
import { ROLE_LABELS } from '@/models/User';
import { ReauthModal } from '@/components/auth/ReauthModal';
import { SessionTakeoverModal } from '@/components/auth/SessionTakeoverModal';

export function ProtectedRoute() {
  const { status, user, sessionError, retrySession, logout, pendingTakeover } = useAuth();
  const location = useLocation();
  // Nhớ ai vừa đứng ở trang này: hết phiên/đăng xuất thì user đã null, trang đăng nhập cần biết để so tài khoản mới
  const lastUserId = useRef(null);
  if (user?.id != null) lastUserId.current = user.id;
  if (status === 'loading') return <AppSplash />;
  if (status === 'unavailable')
    return (
      <StandaloneStatus pageTitle="Chưa kết nối được hệ thống">
        <ErrorState error={sessionError} onRetry={retrySession} />
        <div className="row row--center">
          <Link to="/login">Về trang đăng nhập</Link>
        </div>
      </StandaloneStatus>
    );
  if (status !== 'authenticated' && status !== 'reauth')
    return <Navigate to="/login" replace state={{ from: location, fromUserId: lastUserId.current }} />;
  // Chỉ vai trò có màn Web (ROLE_LABELS, gồm cả ADMIN) mới vào được; vai trò khác thấy màn chặn
  if (!ROLE_LABELS[user.role])
    return (
      <StandaloneStatus
        kind="403"
        autoBack={false}
        title="Tài khoản chưa có màn hình phù hợp"
        description="Bạn đã đăng nhập thành công. Vui lòng liên hệ nhà trường hoặc dùng tài khoản khác để truy cập trang Web."
        action={
          <button type="button" className="btn btn--primary" onClick={() => logout()}>
            Đăng xuất
          </button>
        }
      />
    );
  // Cùng một cây khi 'reauth' để React giữ nguyên state của màn (dữ liệu chưa lưu); chỉ thêm hộp đăng nhập lại
  return (
    <>
      <Outlet key={user.id} />
      {status === 'reauth' && <ReauthModal />}
      {status === 'authenticated' && pendingTakeover && <SessionTakeoverModal />}
    </>
  );
}

export function GuestRoute({ children }) {
  const { status, user } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <AppSplash />;
  if (status === 'authenticated') {
    const { to, state } = loginTarget(location.state, user);
    return <Navigate to={to} state={state} replace />;
  }
  return children;
}
