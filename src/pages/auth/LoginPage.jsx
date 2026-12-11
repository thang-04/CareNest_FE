import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, AlertCircle, Info, FlaskConical, CheckCircle2, ChevronDown } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { AuthLayout } from '@/layouts/AuthLayout';
import { Avatar, FormField, PasswordInput, Spinner } from '@/components';
import {
  IS_DEMO_MODE,
  DEMO_LOGIN_PASSWORD,
  getDemoAccounts,
  getRememberedLogin,
  setRememberedLogin,
  SESSION_CONFLICT,
} from '@/services/authService';
import { TakeoverConfirmModal } from '@/components/auth/TakeoverConfirmModal';
import { ROLE_LABELS } from '@/models/User';
import { loginTarget } from '@/routes/loginTarget';

import { setPasswordChallenge } from '@/services/authChallengeStore';
import { loginErrorText, loginLockSeconds } from '@/utils/auth/loginErrorText';

const validate = ({ email, password }) => {
  const e = {};
  if (!email.trim()) e.email = 'Vui lòng nhập SĐT hoặc email';
  else if (email.trim().length > 255) e.email = 'SĐT hoặc email tối đa 255 ký tự';
  if (!password) e.password = 'Vui lòng nhập mật khẩu';
  return e;
};

/** Mock mode only: gập thành một dòng; mở ra chọn một vai trò là điền sẵn tài khoản để thử. */
function DemoAccounts({ onPick }) {
  const [accounts, setAccounts] = useState([]);
  useEffect(() => {
    // Mỗi vai trò chỉ giữ tài khoản đầu tiên — đủ để thử từng role, danh sách gọn
    getDemoAccounts().then((list) => setAccounts(list.filter((u, i, all) => all.findIndex((x) => x.role === u.role) === i)));
  }, []);
  if (!accounts.length) return null;
  return (
    <details className="demo-switch">
      <summary>
        <FlaskConical size={16} className="text-primary" aria-hidden="true" />
        <b>Tài khoản demo</b>
        <span className="demo-switch__hint muted text-xs">
          {accounts.length} vai trò · mật khẩu {DEMO_LOGIN_PASSWORD}
        </span>
        <ChevronDown size={16} className="demo-switch__caret" aria-hidden="true" />
      </summary>
      <div className="demo-switch__list">
        {accounts.map((u) => (
          <button key={u.id} type="button" className="demo-chip" title={`${u.fullName} · ${u.email}`} onClick={() => onPick(u.email)}>
            <Avatar user={u} size="sm" />
            {ROLE_LABELS[u.role]}
          </button>
        ))}
      </div>
    </details>
  );
}

// Số giây còn lại tới mốc (ms), tự giảm mỗi giây; null ⇒ 0
function useSecondsUntil(untilMs) {
  const compute = () => (untilMs ? Math.max(0, Math.ceil((untilMs - Date.now()) / 1000)) : 0);
  const [left, setLeft] = useState(compute);
  useEffect(() => {
    setLeft(compute());
    if (!untilMs) return undefined;
    const timer = setInterval(() => setLeft(compute()), 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [untilMs]);
  return left;
}

const mmss = (seconds) => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;

export default function LoginPage() {
  const { login, confirmTakeover, sessionMessage, sessionError, retrySession } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [rememberedLogin] = useState(getRememberedLogin);
  const [form, setForm] = useState({ email: location.state?.email || rememberedLogin, password: '', remember: true });
  // Tài khoản đã điền sẵn (ghi nhớ / quay lại từ quên mật khẩu) ⇒ con trỏ vào ô mật khẩu
  const [startsWithLogin] = useState(() => !!form.email);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState('');
  const [busy, setBusy] = useState(false);
  const [takeover, setTakeover] = useState(null);
  // Khóa tạm (AUTH-03): mốc tính theo đồng hồ máy này từ số giây BE trả, tránh lệch giờ máy chủ
  const [lockedUntil, setLockedUntil] = useState(null);
  const lockLeft = useSecondsUntil(lockedUntil);
  const locked = lockLeft > 0;
  // Shown after a password reset / first-login change (account module).
  const notice = location.state?.notice || '';

  const set = (patch) => {
    setForm((f) => ({ ...f, ...patch }));
    setErrors((e) => {
      const next = { ...e };
      Object.keys(patch).forEach((k) => delete next[k]);
      return next;
    });
    setServerError('');
    // Khóa tạm gắn với tài khoản vừa thử; đổi SĐT/email thì bỏ đếm ngược
    if ('email' in patch) setLockedUntil(null);
  };

  const welcome = (user) => {
    setRememberedLogin(form.email.trim(), form.remember);
    toast.success(`Xin chào ${user.fullName}`, 'Đăng nhập thành công');
    const { to, state } = loginTarget(location.state, user);
    navigate(to, { replace: true, state });
  };

  const submit = async (event) => {
    event.preventDefault();
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      welcome(await login({ email: form.email.trim(), password: form.password, remember: form.remember })); // carenest:allow-secret – tên field, không phải giá trị bí mật
    } catch (err) {
      // AUTH-28: tài khoản đang dùng ở trình duyệt khác ⇒ hỏi dùng ở đâu, chưa đăng xuất bên kia
      if (err.errorCode === SESSION_CONFLICT) {
        setTakeover({ expiresAt: err.details?.takeover?.expiresAt, remember: form.remember });
        setForm((f) => ({ ...f, password: '' }));
        return;
      }
      // Issued password (SRS 1.1 step 7): no session yet, the user must set a new password first.
      if (err.details?.passwordChangeRequired && err.details?.changeToken) {
        setPasswordChallenge({ token: err.details.changeToken, mode: 'first-login', email: form.email.trim() });
        setForm((f) => ({ ...f, password: '' }));
        navigate('/reset-password', { state: { mode: 'first-login', email: form.email.trim() } });
        return;
      }
      const lockSeconds = loginLockSeconds(err);
      setLockedUntil(lockSeconds ? Date.now() + lockSeconds * 1000 : null);
      setServerError(lockSeconds ? '' : loginErrorText(err));
      setForm((f) => ({ ...f, password: '' }));
    } finally {
      setBusy(false);
    }
  };

  const onPasswordChange = (e) => set({ password: e.target.value }); // carenest:allow-secret – tên field, không phải giá trị bí mật

  const pickDemo = (email) => {
    set({ email, password: DEMO_LOGIN_PASSWORD }); // carenest:allow-secret – tên field, không phải giá trị bí mật
  };

  return (
    <AuthLayout
      title="Đăng nhập"
      subtitle="Dùng tài khoản do nhà trường cấp"
      footer={IS_DEMO_MODE ? <DemoAccounts onPick={pickDemo} /> : null}
    >
      <form className="auth-form" onSubmit={submit} noValidate>
        {sessionError && !serverError && (
          <div className="alert alert--warning" role="alert">
            <Info size={18} />
            <div>
              {sessionError.message}{' '}
              <button type="button" className="link-btn" onClick={retrySession}>
                Thử kiểm tra lại phiên
              </button>
            </div>
          </div>
        )}
        {notice && !serverError && (
          <div className="alert alert--success" role="status">
            <CheckCircle2 size={18} />
            <div>{notice}</div>
          </div>
        )}
        {sessionMessage && !serverError && !notice && (
          <div className="alert alert--warning">
            <Info size={18} />
            <div>{sessionMessage}</div>
          </div>
        )}
        {locked && (
          <div className="alert alert--danger" role="alert">
            <AlertCircle size={18} />
            <div>
              Tài khoản tạm bị khóa do nhập sai mật khẩu nhiều lần. Vui lòng thử lại sau <b aria-live="off">{mmss(lockLeft)}</b>.
            </div>
          </div>
        )}
        {serverError && (
          <div className="alert alert--danger" role="alert">
            <AlertCircle size={18} />
            <div>{serverError}</div>
          </div>
        )}

        <FormField label="SĐT hoặc email" required error={errors.email}>
          <input
            className="input"
            type="text"
            maxLength={255}
            autoComplete="username"
            autoFocus={!startsWithLogin}
            placeholder="SĐT hoặc email"
            value={form.email}
            onChange={(e) => set({ email: e.target.value })}
          />
        </FormField>

        <FormField label="Mật khẩu" required error={errors.password}>
          <PasswordInput
            autoComplete="current-password"
            autoFocus={startsWithLogin}
            placeholder="Nhập mật khẩu"
            value={form.password}
            onChange={onPasswordChange}
          />
        </FormField>

        <div className="auth-form__row">
          <label className="checkbox">
            <input type="checkbox" checked={form.remember} onChange={(e) => set({ remember: e.target.checked })} />
            Ghi nhớ đăng nhập
          </label>
          <Link to="/forgot-password" state={{ email: form.email.trim() }} className="link-btn">
            Quên mật khẩu?
          </Link>
        </div>

        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy || locked}>
          {busy ? <Spinner small /> : <LogIn size={18} />} {busy ? 'Đang đăng nhập...' : 'Đăng nhập'}
        </button>
      </form>
      {takeover && (
        <TakeoverConfirmModal
          expiresAt={takeover.expiresAt}
          onConfirm={async () => welcome(await confirmTakeover({ remember: takeover.remember }))}
          onClose={() => setTakeover(null)}
        />
      )}
    </AuthLayout>
  );
}
