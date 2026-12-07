import { useState } from 'react';
import { Button, ConfirmationModal, DataTable, Modal, TextAreaField } from '@/components';
import { useAsync } from '@/hooks/useAsync';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { approvePhoneChange, listPhoneChangeRequests, rejectPhoneChange } from '@/services/account/guardianService';
import { Check, X } from '@/components/ui/icons';
import { formatDateTime } from '@/utils/format';

const affectedChildren = (request) => request.affectedChildNames?.join(', ') || request.childName;

export function PhoneChangeReview({ onChanged }) {
  const { user } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useAsync(() => listPhoneChangeRequests('PENDING', user), [user], { refreshOnDataChange: true });
  const [rejecting, setRejecting] = useState(null);
  const [approving, setApproving] = useState(null);
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [busy, setBusy] = useState(false);
  const decide = async (row, rejectingRequest) => {
    if (busy) return;
    setBusy(true);
    try {
      const result = rejectingRequest ? await rejectPhoneChange(row.id, note.trim(), user) : await approvePhoneChange(row.id, user);
      setRejecting(null);
      setApproving(null);
      if (rejectingRequest) toast.success('Đã từ chối yêu cầu đổi số.');
      else if (result.smsStatus === 'FAILED')
        toast.warning('Đã duyệt đổi số nhưng chưa gửi được SMS tới số mới. Cấp lại mật khẩu tạm ở màn Tài khoản phụ huynh.', 'Gửi SMS lỗi');
      else if (result.smsStatus === 'SENT') toast.success('Đã duyệt yêu cầu đổi số. Đã gửi SMS tới số mới.');
      else toast.success('Đã duyệt yêu cầu đổi số.');
      reload();
      onChanged?.();
    } catch (err) {
      setNoteError(err.details?.note || '');
      toast.error(err, 'Không xử lý được yêu cầu');
      reload();
    } finally {
      setBusy(false);
    }
  };
  const columns = [
    { key: 'childName', header: 'Trẻ', render: affectedChildren },
    { key: 'guardianName', header: 'Phụ huynh' },
    { key: 'phone', header: 'Số cũ → số mới', className: 'center', render: (r) => `${r.oldPhone} → ${r.newPhone}` },
    { key: 'reason', header: 'Lý do' },
    { key: 'requestedByName', header: 'Người gửi' },
    { key: 'requestedAt', header: 'Thời điểm', className: 'center', render: (r) => formatDateTime(r.requestedAt) },
    {
      key: 'actions',
      header: 'Thao tác',
      className: 'cell--actions',
      render: (r) =>
        r.canDecide && (
          <div className="row gap-2">
            {/* Duyệt xanh ✓, Từ chối viền đỏ ✕ để phân biệt nhanh (user chốt 09/12/2026) */}
            <Button size="sm" variant="primary" icon={Check} disabled={busy} onClick={() => setApproving(r)}>
              Duyệt
            </Button>
            <Button
              size="sm"
              variant="outline-danger"
              icon={X}
              disabled={busy}
              onClick={() => {
                setRejecting(r);
                setNote('');
                setNoteError('');
              }}
            >
              Từ chối
            </Button>
          </div>
        ),
    },
  ];
  return (
    <section className="card mt-16" aria-labelledby="phone-change-title">
      <div className="card__header">
        <h2 className="card__title" id="phone-change-title">
          Yêu cầu đổi số điện thoại
        </h2>
      </div>
      <div className="card__body">
        <DataTable
          columns={columns}
          rows={data}
          loading={loading}
          error={error}
          onRetry={reload}
          empty={{ title: 'Không có yêu cầu chờ duyệt' }}
        />
      </div>
      {rejecting && (
        <Modal
          open
          title="Từ chối yêu cầu đổi số"
          onClose={() => !busy && setRejecting(null)}
          footer={
            <Button loading={busy} onClick={() => decide(rejecting, true)}>
              Từ chối
            </Button>
          }
        >
          <TextAreaField
            label="Ghi chú từ chối (nếu cần)"
            maxLength={300}
            value={note}
            error={noteError}
            onChange={(e) => setNote(e.target.value)}
          />
        </Modal>
      )}
      {approving && (
        <ConfirmationModal
          open
          title="Duyệt đổi số điện thoại?"
          message={`${approving.guardianName} đổi từ ${approving.oldPhone} sang ${approving.newPhone} trên hồ sơ của ${affectedChildren(approving)}. ${approving.userId != null ? 'Số mới sẽ dùng để đăng nhập và nhận mật khẩu tạm qua SMS.' : 'Nhà trường sẽ dùng số mới để liên hệ khi đón trẻ.'}`}
          confirmLabel="Duyệt"
          onConfirm={() => decide(approving, false)}
          onClose={() => setApproving(null)}
        />
      )}
    </section>
  );
}
