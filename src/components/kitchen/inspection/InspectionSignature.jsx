import { useEffect, useState } from 'react';
import { Button, Modal, TextField } from '@/components';
import { Info, PenLine } from '@/components/ui/icons';
import { INSPECTION_HAND_SIGN_LABELS } from '@/models/kitchen/inspectionConstants';
import { hasValidSignature } from '@/utils/kitchen/inspectionForm';
import { formatDate, formatDateTime } from '@/utils/format';

const MAX_SIGNER_NAME = 100;

/**
 * Ba ô ký cuối mẫu: ô "Người kiểm tra" hiện tên người ký đã nhập khi chốt (trống ⇒ ký tay sau khi in);
 * hai ô còn lại để trống, ký tay sau khi in. Chưa chốt hiện "Chưa xác nhận".
 */
export function InspectionSignBoxes({ tab, data }) {
  const valid = hasValidSignature(data);
  const sig = data.signature;
  const hand = INSPECTION_HAND_SIGN_LABELS[tab];
  return (
    <div className="kr-sign__row">
      <div className="kr-sign__box">
        <div className="fw-600">{hand[0]}</div>
        <div className="muted text-xs">(Ký, họ tên)</div>
      </div>
      <div className="kr-sign__box">
        <div className="fw-600">Người kiểm tra</div>
        <div className="muted text-xs">(Ký, họ tên)</div>
        {valid ? (
          <>
            <div className="kr-sign__space" aria-hidden="true" />
            {sig.signerName ? <div>{sig.signerName}</div> : <div className="muted text-sm">Ký tay trên bản in</div>}
            <div className="muted text-xs">Chốt lúc {formatDateTime(sig.signedAt)}</div>
          </>
        ) : (
          <div className="muted text-sm kr-sign__empty">Chưa xác nhận</div>
        )}
      </div>
      <div className="kr-sign__box">
        <div className="fw-600">{hand[1]}</div>
        <div className="muted text-xs">(Ký, họ tên)</div>
      </div>
    </div>
  );
}

/**
 * Hộp chốt mẫu kiểm thực: dòng ngữ cảnh (mẫu · điểm trường · ngày · số dòng), khung nói chốt xong thì sao, ô tên người ký
 * (điền sẵn tên tài khoản; xóa trống ⇒ bản in chừa chỗ để ký tay). `onConfirm(tên)` trả true khi chốt xong thì hộp tự đóng.
 */
export function InspectionSignDialog({ open, busy, formLabel, campusName, date, rowCount, defaultName, onClose, onConfirm }) {
  const [name, setName] = useState(defaultName || '');
  useEffect(() => {
    if (open) setName(defaultName || '');
  }, [open, defaultName]);
  const confirm = async () => {
    if (await onConfirm(name.trim())) onClose();
  };
  return (
    <Modal
      open={open}
      title="Chốt mẫu kiểm thực"
      onClose={busy ? undefined : onClose}
      closeOnBackdrop={false}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>
            Hủy
          </Button>
          <Button variant="primary" icon={PenLine} loading={busy} onClick={confirm}>
            Chốt mẫu
          </Button>
        </>
      }
    >
      <div className="kr-reopen">
        <p className="kr-reopen__ctx">
          <b>{formLabel}</b>
          {campusName && ` · ${campusName}`}
          {date && ` · ${formatDate(date)}`}
          {rowCount > 0 && ` · ${rowCount} dòng`}
        </p>
        <div className="alert alert--info kr-reopen__alert" role="note">
          <Info size={18} />
          <div>
            Chốt xong:
            <ul>
              <li>Mẫu bị khóa, không sửa được ô nào.</li>
              <li>Tên người ký in ở ô Người kiểm tra cuối mẫu; để trống thì in ra rồi ký tay.</li>
              <li>Muốn sửa phải bấm Sửa lại, ghi lý do; lần chốt cũ mất hiệu lực và phải chốt lại.</li>
            </ul>
          </div>
        </div>
        <TextField
          label="Tên người ký (Người kiểm tra)"
          value={name}
          maxLength={MAX_SIGNER_NAME}
          disabled={busy}
          placeholder="Để trống nếu ký tay trên bản in"
          hint="Không bắt buộc, tối đa 100 ký tự"
          onChange={(e) => setName(e.target.value)}
        />
      </div>
    </Modal>
  );
}
