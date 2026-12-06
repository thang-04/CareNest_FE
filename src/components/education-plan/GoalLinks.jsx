import { Fragment, useState } from 'react';
import { Modal } from '@/components/education-plan/eduUi';
import { Button } from '@/components';

/** Số MT dạng link xanh, bấm mở chi tiết MT (lĩnh vực, câu MT, nội dung). goals: [{ id, label, domain, text, contents }]. */
export function GoalLinks({ goals }) {
  const [open, setOpen] = useState(null);
  return (
    <>
      {goals.map((g, i) => (
        <Fragment key={g.id}>
          {i > 0 && ', '}
          <Button variant="link" onClick={() => setOpen(g)}>
            {g.label}
          </Button>
        </Fragment>
      ))}
      {open && (
        <Modal title={`Mục tiêu ${open.label}`} onClose={() => setOpen(null)}>
          {open.domain && <p className="muted text-sm">{open.domain}</p>}
          <p>{open.text}</p>
          {open.contents?.length > 0 && (
            <div>
              <strong>Nội dung</strong>
              <ul>
                {open.contents.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
