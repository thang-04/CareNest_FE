import { useState } from 'react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Field, Modal, Notice } from '@/components/education-plan/eduUi';
import { usePolling } from '@/hooks/usePolling';
import { BLOCKED_TEXT, deadlineLabel, deadlineToday } from '@/models/education-plan/deadline.mjs';
import { todayIso } from '@/models/education-plan/classPlan';
import { useDevClockMarks } from '@/hooks/useDevClockMarks';
import { dayEndAt } from '@/utils/devClock';
import { addDays, formatDate, isIsoDate } from '@/utils/format';
import { DateInput } from '@/components/form/DateInput';
import { TextAreaField } from '@/components/form/Field';

/** Nhãn hạn (spec 005 FR-020): luôn kèm "Hạn:", đặt ở chỗ riêng, không gộp với trạng thái duyệt. */
export function DeadlineBadge({ doc }) {
  const [today, setToday] = useState(deadlineToday);
  usePolling(() => setToday(deadlineToday()), { interval: 15000, enabled: doc?.deadlineState === 'NEAR' });
  const d = deadlineLabel(doc, today);
  const due = doc?.extendedTo || doc?.deadline;
  useDevClockMarks(due ? [{ label: `Hạn kế hoạch ${due.split('-').reverse().join('/')}`, at: dayEndAt(due) }] : []);
  return d ? <StatusBadge tone={d.tone} label={d.label} /> : null;
}

/** Lý do chưa gửi được (quá hạn, kế hoạch giáo dục chủ đề chưa duyệt) — chỉ hiện cho người soạn khi gói/hồ sơ còn Nháp. */
export function BlockedNotice({ doc, author }) {
  // Quá hạn đã có nhãn trạng thái; câu lý do chỉ hiện khi bấm Gửi duyệt (EDU-109, Tiền 16/12/2026)
  const text = author && doc?.status === 'DRAFT' && doc.blockedReason !== 'DEADLINE_PASSED' ? BLOCKED_TEXT[doc.blockedReason] : null;
  return text ? <Notice>{text}</Notice> : null;
}

/** Dùng chung cho danh sách Kế hoạch quá hạn và trang chi tiết. */
export function ExtendDeadlineModal({
  title = 'Mở hạn',
  confirmLabel = 'Mở hạn',
  fromDetail = false,
  extensionBefore,
  error,
  onClose,
  onConfirm,
}) {
  const [note, setNote] = useState('');
  const [deadline, setDeadline] = useState('');
  const [tried, setTried] = useState(false);
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const today = todayIso();
  const min = addDays(today, 1);
  const max = isIsoDate(extensionBefore) ? addDays(extensionBefore, -1) : null;
  const unavailable = !max ? 'Chưa có ngày kết thúc để mở hạn.' : max < min ? 'Không còn ngày hợp lệ để mở hạn.' : '';
  const deadlineIssue = !isIsoDate(deadline)
    ? 'Nhập ngày hợp lệ theo dd/mm/yyyy.'
    : deadline < min
      ? 'Chọn ngày sau hôm nay.'
      : max && deadline > max
        ? `Hạn mới phải trước ${formatDate(extensionBefore)}.`
        : '';
  const fieldError = unavailable || ((tried || touched || deadline.length >= 10) && deadlineIssue) || undefined;
  const valid = !unavailable && !deadlineIssue && (fromDetail || note.trim());
  const confirm = async () => {
    setTried(true);
    if (!valid) return;
    setBusy(true);
    try {
      await onConfirm({ note: note.trim(), deadline });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={() => !busy && onClose()}
      footer={
        <>
          <button type="button" className="btn" disabled={busy} onClick={onClose}>
            Hủy
          </button>
          <button type="button" className="btn btn--primary" disabled={busy || !!unavailable} onClick={confirm}>
            {busy ? 'Đang xử lý…' : confirmLabel}
          </button>
        </>
      }
    >
      {error && (
        <p role="alert" className="field__error">
          {error}
        </p>
      )}
      <Field label="Hạn mới" required htmlFor="extend-deadline" error={fieldError}>
        <DateInput
          id="extend-deadline"
          min={min}
          max={max || undefined}
          allowOutOfRangeText
          disabled={busy || !!unavailable}
          aria-invalid={!!fieldError}
          value={deadline}
          onChange={setDeadline}
          onBlur={() => setTouched(true)}
        />
        {!unavailable && (
          <small className="muted">
            Chọn từ {formatDate(min)} đến {formatDate(max)}.
          </small>
        )}
      </Field>
      <Field
        label={fromDetail ? 'Lý do (không bắt buộc)' : 'Lý do'}
        required={!fromDetail}
        htmlFor="extend-note"
        error={!fromDetail && tried && !note.trim() ? 'Vui lòng ghi lý do' : undefined}
      >
        <textarea id="extend-note" className="textarea" rows={3} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
    </Modal>
  );
}

export function ExtendDeadlineAction({ title, canExtend, extensionBefore, onExtend }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  if (!canExtend && !open) return null;

  return (
    <>
      {canExtend && (
        <Button
          variant="outline-primary"
          size="sm"
          onClick={() => {
            setError('');
            setOpen(true);
          }}
        >
          Mở hạn
        </Button>
      )}
      {open && (
        <ExtendDeadlineModal
          fromDetail
          title={title}
          extensionBefore={extensionBefore}
          error={error}
          onClose={() => setOpen(false)}
          onConfirm={async (input) => {
            setError('');
            try {
              await onExtend({ ...input, fromDetail: true });
              setOpen(false);
            } catch (err) {
              setError(err.message || 'Không mở hạn được');
            }
          }}
        />
      )}
    </>
  );
}

const NOTE_MAX = 300;

/** EDU-109 (10): người soạn / người duyệt đang tới lượt nhắn Hiệu trưởng mở hạn; chỉ là lời nhắn, không mở hạn, không đổi trạng thái. */
export function RequestExtensionAction({ title, onRequest }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await onRequest(note.trim(), { onError: (err) => setError(err.message || 'Không gửi được đề nghị') });
      if (result) {
        setOpen(false);
        setNote('');
      }
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button
        variant="outline-primary"
        size="sm"
        loading={busy && !open}
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError('');
          try {
            if ((await onRequest(null, { checkOnly: true })) === 'READY') setOpen(true);
          } finally {
            setBusy(false);
          }
        }}
      >
        Đề nghị mở hạn
      </Button>
      {open && (
        <Modal
          title={title}
          onClose={() => !busy && setOpen(false)}
          footer={
            <>
              <Button disabled={busy} onClick={() => setOpen(false)}>
                Hủy
              </Button>
              <Button variant="primary" loading={busy} onClick={send}>
                Gửi đề nghị
              </Button>
            </>
          }
        >
          {error && (
            <p role="alert" className="field__error">
              {error}
            </p>
          )}
          <TextAreaField
            id="request-extension-note"
            label="Lý do (không bắt buộc)"
            hint={`${note.length}/${NOTE_MAX}`}
            rows={3}
            maxLength={NOTE_MAX}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </Modal>
      )}
    </>
  );
}
