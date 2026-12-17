import { useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, RotateCcw } from '@/components/ui/icons';
import { useToast } from '@/contexts/ToastContext';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { Spinner } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { Tooltip } from '@/components/ui/Tooltip';
import { FormField } from '@/components/form/FormField';
import { MealCountStatusBadge } from '@/components/attendance/AttendanceBadges';
import { unlockAttendanceDay } from '@/services/attendance/attendanceService';
import { MEAL_COUNT_STATUS, MEAL_SESSION_LABELS } from '@/models/attendance/attendanceConstants';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { canConfirmMealCount, canSeeMealReconfirmNotice, canUnlockAttendanceDay } from '@/utils/attendance/attendancePermissions';
import { isPastUnconfirmed } from '@/utils/attendance/mealRegisterDay';
import { dayBySession, dayRegister } from '@/utils/attendance/mealRegister';
import { formatDate, formatDateTime } from '@/utils/format';
import { ROLE_LABELS } from '@/models/User';
import { devNow } from '@/utils/devClock';

// NUT-02: BE từ chối xác nhận khi còn lớp trong cơ sở–ngày có trẻ chưa điểm danh
const BLOCKED_HINT = 'Còn lớp chưa điểm danh xong, chưa xác nhận được.';
// OPEN: chưa tới giờ chốt (sổ tạm tính)
const STATUS_ORDER = ['OPEN', MEAL_COUNT_STATUS.PENDING_CONFIRMATION, MEAL_COUNT_STATUS.CONFIRMED];
const DAY = 'DAY';

/** Trạng thái sổ của một ngày: bữa nào còn mở/chờ xác nhận thì cả ngày chưa chốt. */
export const dayStatus = (counts) => STATUS_ORDER.find((st) => counts.some((c) => c.status === st)) || MEAL_COUNT_STATUS.CONFIRMED;

const mealName = (session) => (MEAL_SESSION_LABELS[session] || session).toLowerCase();

// NUT-02: HT hoặc PHT xác nhận; ghi rõ vai trò cạnh tên người xác nhận
const confirmerLabel = (count, md) => {
  const name = count.confirmedByName || md.userById?.(count.confirmedBy)?.fullName;
  const role = ROLE_LABELS[count.confirmedByRole];
  if (name && role) return `${name} (${role})`;
  return name || role || 'Phó hiệu trưởng';
};

// Ngày đã qua mà sổ còn "đang báo ăn" (chưa ai lập sổ): chỉ xem, không phải "chưa tới giờ chốt" (BE NUT-03)
const schoolToday = () => devNow().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });
const pastOpen = (count) => count.status === 'OPEN' && !!count.date && count.date < schoolToday();

function ClassNameCell({ line }) {
  return <td className="fw-600 nowrap">{line.className}</td>;
}

/** "Trả lại GV kiểm tra" (ATT-08, NUT-02): số sai không sửa tay, mở lại điểm danh lớp – ngày để giáo viên sửa. */
// Lặp trên mọi dòng: viền đỏ nhẹ, chữ ngắn; câu đủ ở tooltip và trình đọc màn hình (user chốt 09/12/2026)
function ReturnButton({ line, onReturn }) {
  return (
    <Button
      size="sm"
      variant="outline-danger"
      icon={RotateCcw}
      title="Trả lại giáo viên kiểm tra điểm danh"
      aria-label={`Trả lại giáo viên ${line.className} kiểm tra điểm danh`}
      onClick={() => onReturn(line)}
    >
      Trả lại
    </Button>
  );
}

const partOf = (session) => (session === 'AFTERNOON' ? 'chiều' : 'sáng');

/**
 * NUT-39: suất của bữa khác số trẻ có mặt đúng buổi đó (BE `sessionPresent`) ⇒ chip cam "Lệch n" kèm lý do thường gặp.
 * Chỉ để soát, không đổi số suất.
 */
function PresenceGap({ servings, sessionPresent, session, confirmed }) {
  if (sessionPresent == null || servings === sessionPresent) return null;
  const gap = servings - sessionPresent;
  // Sổ đã xác nhận giữ số suất đã chốt; điểm danh sửa sau đó chỉ hiện để soát, không tự đổi suất
  const reason = confirmed
    ? `Đã xác nhận ${servings} suất, điểm danh hiện có ${sessionPresent} trẻ có mặt buổi ${partOf(session)} (sửa sau khi xác nhận). Số suất đã chốt không đổi; cần thì báo bếp điều chỉnh.`
    : gap > 0
      ? `Suất nhiều hơn ${sessionPresent} trẻ có mặt buổi ${partOf(session)}: trẻ nghỉ nửa buổi vẫn giữ bữa theo công tắc ăn hoặc chưa đến lớp.`
      : `Suất ít hơn ${sessionPresent} trẻ có mặt buổi ${partOf(session)}: có trẻ tắt bữa này hoặc nghỉ nửa buổi.`;
  return (
    <Tooltip content={reason}>
      <span className="dd-gap" tabIndex={0}>
        <AlertTriangle size={12} aria-hidden="true" />{' '}
        {confirmed ? `Điểm danh nay ${sessionPresent}` : `Lệch ${gap > 0 ? `+${gap}` : gap} so với có mặt`}
      </span>
    </Tooltip>
  );
}

function PastUnconfirmedBadge() {
  return <StatusBadge tone="gray" label="Ngày đã qua, chưa xác nhận" />;
}

/** Bảng lớp của một bữa: số suất theo bữa BE trả. Xác nhận theo cả ngày (BE NUT-02, D10). */
function MealPanel({ count, md, onReturn, pastUnconfirmed }) {
  const actions = !!onReturn;
  return (
    <>
      <div className="dd-meal-head">
        {pastUnconfirmed && count.status !== MEAL_COUNT_STATUS.CONFIRMED ? (
          <PastUnconfirmedBadge />
        ) : (
          <MealCountStatusBadge status={count.status} />
        )}
        <span className="muted text-sm">
          {count.confirmedAt
            ? `${count.needsReconfirmation ? 'Lần xác nhận trước' : 'Xác nhận'} bởi ${confirmerLabel(count, md)} lúc ${formatDateTime(count.confirmedAt)}`
            : pastOpen(count) || pastUnconfirmed
              ? 'Ngày đã qua, sổ chưa được xác nhận'
              : count.status === 'OPEN'
                ? 'Đang báo ăn, chưa tới giờ chốt'
                : 'Chưa xác nhận'}
        </span>
      </div>
      <div className="table-wrap mt-12">
        <table className="table table--grid table--compact table--wrap-head">
          <thead>
            <tr>
              <th>Lớp</th>
              <th className="num">Có mặt</th>
              <th className="num">Có mặt buổi {partOf(count.session)}</th>
              <th className="num">Vắng</th>
              <th className="num">Chưa điểm danh</th>
              <th className="num">Số suất</th>
              {actions && <th className="cell--actions">Thao tác</th>}
            </tr>
          </thead>
          <tbody>
            {count.classes.map((l) => (
              <tr key={l.classId}>
                <ClassNameCell line={l} />
                <td className="num">{l.present}</td>
                <td className="num">{l.sessionPresent ?? '—'}</td>
                <td className="num">{l.absent}</td>
                <td className={`num ${l.missing ? 'text-danger' : 'muted'}`}>{l.missing || '—'}</td>
                <td className="num fw-600">
                  {l.normal + l.substitute}{' '}
                  <PresenceGap
                    servings={l.normal + l.substitute}
                    sessionPresent={l.sessionPresent}
                    session={count.session}
                    confirmed={count.status === MEAL_COUNT_STATUS.CONFIRMED}
                  />
                </td>
                {actions && (
                  <td className="cell--actions">
                    <ReturnButton line={l} onReturn={onReturn} />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/**
 * Sổ suất ăn ngày của một điểm trường: tab "Cả ngày" (mỗi lớp một dòng suất/ngày, BA) và mỗi bữa một tab
 * (lớp nào ăn bữa đó, số suất). Nút "Xác nhận tất cả" chốt mọi bữa còn chờ: BE xác nhận theo cơ sở–ngày (NUT-02).
 */
/** readOnly: đang lọc một nhóm tuổi — chỉ xem, xác nhận / sửa / trả lại làm ở chế độ cả điểm trường. */
export function MealRegisterCard({ counts, campusName, user, md, onConfirm, readOnly = false }) {
  const [tab, setTab] = useState(DAY);
  const first = counts[0];
  const status = dayStatus(counts);
  const confirmable = readOnly ? [] : counts.filter((c) => c.id && canConfirmMealCount(c, user));
  const reconfirm = counts.some((c) => c.needsReconfirmation);
  const register = dayRegister(counts);
  // Tab Cả ngày: cộng đủ các bữa (Cần chốt 20/10/2026); dayRegister giữ cho phần sửa cả ngày của lớp
  const day = dayBySession(counts);
  const incomplete = register.rows.filter((l) => l.missing > 0);
  // ATT-08: qua giờ chốt (sổ không còn OPEN), ngày không ở tương lai, người có quyền mở lại điểm danh ở cơ sở này
  const [returning, setReturning] = useState(null);
  const pastUnconfirmed = isPastUnconfirmed(counts, schoolToday());
  const returnable =
    !pastUnconfirmed &&
    !readOnly &&
    !!first &&
    first.date <= schoolToday() &&
    counts.some((c) => c.status !== 'OPEN') &&
    // Sổ đã xác nhận khóa cứng (ATT-02a): GV mở lại cũng không đổi được suất nên không trả lại
    !counts.some((c) => c.status === MEAL_COUNT_STATUS.CONFIRMED) &&
    canUnlockAttendanceDay({ campusId: first.campusId }, user);
  const onReturn = returnable ? setReturning : null;
  const actions = returnable;
  const meal = counts.find((c) => c.session === tab);
  const lastConfirmed = counts.filter((c) => c.confirmedAt).sort((x, y) => (x.confirmedAt < y.confirmedAt ? 1 : -1))[0];
  const tabs = [
    { key: DAY, label: 'Cả ngày' },
    ...counts.map((c) => ({
      key: c.session,
      label: `${MEAL_SESSION_LABELS[c.session]}${c.status === MEAL_COUNT_STATUS.CONFIRMED && !c.needsReconfirmation ? ' ✓' : ''}`,
      count: c.classes.length,
    })),
  ];
  return (
    <div className="card dd-count">
      <div className="card__header">
        <div className="card__title">Sổ suất ăn ngày{campusName ? ` · ${campusName}` : ''}</div>
        {pastUnconfirmed ? <PastUnconfirmedBadge /> : <MealCountStatusBadge status={status} />}
      </div>
      <div className="card__body">
        {reconfirm && canSeeMealReconfirmNotice(user) && (
          <div className="alert alert--warning mb-12" role="status">
            <AlertTriangle size={18} />
            <div>
              Sổ còn số chờ chưa được xác nhận lại; bếp vẫn dùng số đã xác nhận trước đó. Điểm danh mở lại sau khi xác nhận không đổi số
              suất.
            </div>
          </div>
        )}
        {status === 'OPEN' && (
          <div className="alert alert--info mb-12">
            <Info size={18} />
            <div>
              {pastOpen(first)
                ? 'Ngày đã qua và sổ suất ăn chưa được xác nhận trong ngày: số liệu dưới đây tính từ điểm danh, chỉ để xem.'
                : 'Giáo viên đang điểm danh và báo ăn. Số liệu dưới đây là tạm tính đến giờ chốt.'}
            </div>
          </div>
        )}
        {pastUnconfirmed && status !== 'OPEN' && (
          <div className="alert alert--info mb-12" role="status">
            <Info size={18} />
            <div>Ngày đã qua và sổ suất ăn chưa được xác nhận: chỉ để xem. Sửa điểm danh ở màn Mở lại điểm danh.</div>
          </div>
        )}
        {!pastUnconfirmed && (status !== MEAL_COUNT_STATUS.CONFIRMED || confirmable.length > 0) && incomplete.length > 0 && (
          <div className="alert alert--warning mb-12" role="status">
            <AlertTriangle size={18} />
            <div>
              Lớp chưa hoàn thành điểm danh: <b>{incomplete.map((l) => `${l.className} (${l.missing} trẻ)`).join(', ')}</b>. Chưa xác nhận
              được sổ suất ăn tới khi giáo viên điểm danh đủ (mở lại điểm danh nếu đã qua giờ chốt).
            </div>
          </div>
        )}
        <Tabs ariaLabel="Xem theo bữa" items={tabs} value={meal ? tab : DAY} onChange={setTab} />
        {/* Số tổng theo tab: cả ngày hoặc riêng bữa đang chọn (số BE trả theo bữa) */}
        <div className="dd-count__totals mt-12">
          {meal ? (
            <>
              <div>
                <span className="dd-count__num">{meal.totals.normal + meal.totals.substitute}</span>
                <span className="muted text-sm">Suất {mealName(meal.session)}</span>
              </div>
              <div>
                <span className="dd-count__num">{meal.classes.length}</span>
                <span className="muted text-sm">Lớp ăn bữa này</span>
              </div>
            </>
          ) : (
            <>
              <div>
                <span className="dd-count__num">{day.total}</span>
                <span className="muted text-sm">Tổng suất cả ngày ({counts.length} bữa)</span>
              </div>
              <div>
                <span className="dd-count__num">
                  {counts.filter((c) => c.status === MEAL_COUNT_STATUS.CONFIRMED && !c.needsReconfirmation).length}/{counts.length}
                </span>
                <span className="muted text-sm">Bữa đã xác nhận</span>
              </div>
            </>
          )}
        </div>
        {meal ? (
          <MealPanel count={meal} md={md} onReturn={onReturn} pastUnconfirmed={pastUnconfirmed} />
        ) : (
          <div className="table-wrap mt-12">
            <table className="table table--grid table--compact table--wrap-head">
              <thead>
                <tr>
                  <th>Lớp</th>
                  <th className="num">Có mặt</th>
                  <th className="num">Vắng</th>
                  <th className="num">Chưa điểm danh</th>
                  {day.sessions.map((sKey) => (
                    <th key={sKey} className="num">
                      {MEAL_SESSION_LABELS[sKey]}
                    </th>
                  ))}
                  <th className="num">Tổng suất</th>
                  <th>Điểm danh</th>
                  {actions && <th className="cell--actions">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {day.rows.map((l) => (
                  <tr key={l.classId}>
                    <ClassNameCell line={l} />
                    <td className="num">{l.present}</td>
                    <td className="num">{l.absent}</td>
                    <td className={`num ${l.missing ? 'text-danger' : 'muted'}`}>{l.missing || '—'}</td>
                    {day.sessions.map((sKey) => (
                      <td key={sKey} className={`num ${l.meals[sKey] ? '' : 'muted'}`}>
                        {l.meals[sKey] ? (
                          <>
                            <ServingCell meal={l.meals[sKey]} />{' '}
                            <PresenceGap
                              servings={l.meals[sKey].normal + l.meals[sKey].substitute}
                              sessionPresent={l.meals[sKey].sessionPresent}
                              session={sKey}
                              confirmed={counts.find((c) => c.session === sKey)?.status === MEAL_COUNT_STATUS.CONFIRMED}
                            />
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    ))}
                    <td className="num fw-600">{l.normal + l.substitute}</td>
                    <td className={l.missing ? 'text-danger' : 'muted'}>{l.missing ? 'Chưa hoàn thành' : 'Hoàn thành'}</td>
                    {actions && (
                      <td className="cell--actions">
                        <ReturnButton line={l} onReturn={onReturn} />
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!confirmable.length && lastConfirmed && status === MEAL_COUNT_STATUS.CONFIRMED && (
          <div className="text-sm muted mt-12">
            Đã xác nhận đủ {counts.length} bữa · lần cuối bởi {confirmerLabel(lastConfirmed, md)} lúc{' '}
            {formatDateTime(lastConfirmed.confirmedAt)}. Bếp đang dùng số này. Số đã xác nhận không sửa trong hệ thống; thiếu/thừa suất báo
            bếp ngoài hệ thống.
          </div>
        )}
        {confirmable.length > 0 && (
          <div className="row mt-12 dd-count__actions">
            {/* Lý do khóa hiện thấy được (Button disabledReason), không chỉ trong tooltip */}
            <Button
              variant="primary"
              icon={CheckCircle2}
              disabledReason={incomplete.length > 0 ? BLOCKED_HINT : undefined}
              onClick={() =>
                onConfirm({
                  counts: confirmable,
                  scope: `${confirmable.length} bữa`,
                  servings: day.total,
                  campusName,
                  date: first.date,
                })
              }
            >
              {reconfirm ? 'Xác nhận lại' : 'Xác nhận'} tất cả ({confirmable.length} bữa)
            </Button>
          </div>
        )}
      </div>
      {returning && (
        <ReturnToTeacherModal
          line={returning}
          date={first.date}
          user={user}
          onClose={() => setReturning(null)}
          onDone={() => setReturning(null)}
        />
      )}
    </div>
  );
}

const REASON_MAX = 300; // BE DayUnlockRequest.reason @Size(max = 300)

/**
 * Trả lại GV kiểm tra (ATT-08): mở lại điểm danh lớp – ngày tới hết hôm nay, lý do bắt buộc; BE báo giáo viên lớp. Giáo
 * viên sửa xong, sổ chuyển "chờ xác nhận lại" như khi mở lại ở màn Mở lại điểm danh.
 */
function ReturnToTeacherModal({ line, date, user, onClose, onDone }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const check = (text) =>
    !text.trim() ? 'Nhập lý do trả lại.' : text.trim().length > REASON_MAX ? `Lý do tối đa ${REASON_MAX} ký tự.` : '';
  const submit = async () => {
    const message = check(reason);
    setError(message);
    if (message) return;
    setBusy(true);
    try {
      const today = schoolToday();
      await unlockAttendanceDay(
        { classId: line.classId, date, validUntil: new Date(`${today}T23:59:00+07:00`).toISOString(), reason: reason.trim() },
        user,
      );
      toast.success(`Đã trả lại ${line.className} để giáo viên kiểm tra điểm danh ngày ${formatDate(date)}.`);
      onDone();
    } catch (err) {
      setError(err.details?.reason || err.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      title={`Trả lại GV kiểm tra – ${line.className}`}
      onClose={busy ? undefined : onClose}
      footer={
        <>
          <button className="btn" onClick={onClose} disabled={busy}>
            Hủy
          </button>
          <button className="btn btn--primary" onClick={submit} disabled={busy}>
            {busy ? <Spinner small /> : <RotateCcw size={16} />} Trả lại
          </button>
        </>
      }
    >
      <FormField label="Lý do" required error={error}>
        <textarea
          className="textarea"
          rows={3}
          value={reason}
          onChange={(e) => {
            setReason(e.target.value);
            if (error) setError(check(e.target.value));
          }}
          onBlur={() => setError(check(reason))}
        />
      </FormField>
    </Modal>
  );
}

/** Số suất một bữa; đang chờ xác nhận lại mà khác số đã chốt thì hiện "cũ → mới" để người duyệt thấy thay đổi. */
function ServingCell({ meal }) {
  const now = meal.normal + meal.substitute;
  if (meal.before == null || meal.before === now) return now;
  return (
    <span className="text-warning fw-600" title={`Đã chốt trước: ${meal.before} suất, nay: ${now} suất`}>
      <s className="muted">{meal.before}</s> → {now}
    </span>
  );
}
