import { useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { Trash2 } from '@/components/ui/icons';
import { discardRevisionMessage } from '@/models/education-plan/classDocSummary.mjs';

export function DiscardRevisionButton({ name, saver, act, onDiscarded }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline-danger" size="sm" icon={Trash2} disabled={saver.saving} onClick={() => setOpen(true)}>
        Xóa phiên bản điều chỉnh
      </Button>
      <ConfirmationModal
        open={open}
        danger
        title={`Xóa phiên bản điều chỉnh ${name}?`}
        message={discardRevisionMessage}
        confirmLabel="Xóa phiên bản"
        confirmDisabled={saver.saving}
        onConfirm={async () => {
          if (await act('discard_revision')) {
            saver.discardBackup();
            onDiscarded?.();
          }
          setOpen(false);
        }}
        onClose={() => setOpen(false)}
      />
    </>
  );
}
