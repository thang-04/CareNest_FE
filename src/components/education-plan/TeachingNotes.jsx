import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { BookOpen } from '@/components/ui/icons';

export function TeachingNotes({ activity, rows, onMove, index, total }) {
  const popup = useRef(null);
  const [target, setTarget] = useState(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => () => popup.current?.close(), []);
  const open = () => {
    if (popup.current && !popup.current.closed) {
      popup.current.focus();
      return;
    }
    const win = window.open('', '_blank', 'popup,width=560,height=760');
    setBlocked(!win);
    if (!win) return;
    popup.current = win;
    win.document.title = 'Kế hoạch dạy học';
    win.document.documentElement.lang = 'vi';
    const style = win.document.createElement('style');
    style.textContent =
      'body{font:18px/1.55 system-ui;color:CanvasText;padding:0 18px;overflow-wrap:anywhere} nav{position:sticky;top:0;background:Canvas;padding:12px 0;border-bottom:1px solid silver} button{font:inherit;padding:6px 12px} p{white-space:pre-wrap}';
    win.document.head.append(style);
    win.addEventListener(
      'pagehide',
      () => {
        if (popup.current === win) {
          popup.current = null;
          setTarget(null);
        }
      },
      { once: true },
    );
    setTarget(win.document.body);
  };
  return (
    <>
      <Button size="sm" variant="outline-primary" icon={BookOpen} onClick={open}>
        Xem kế hoạch dạy học
      </Button>
      {blocked && <span role="alert">Cho phép cửa sổ bật lên rồi thử lại.</span>}
      {target &&
        createPortal(
          <>
            <nav>
              <Button disabled={!index} onClick={() => onMove(-1)}>
                ← Trước
              </Button>{' '}
              {index + 1} / {total}{' '}
              <Button disabled={index + 1 === total} onClick={() => onMove(1)}>
                Tiếp →
              </Button>
            </nav>
            <main key={activity.key}>
              <h2>{activity.text || activity.label}</h2>
              {!rows.length && <p>Chưa có nội dung tiến hành.</p>}
              {rows.map((r, i) => (
                <section key={r.id || i}>
                  <h3>
                    {i + 1}. {r.title || r.name || 'Tiến hành'}
                  </h3>
                  {r.teacher && (
                    <p>
                      <strong>Cô</strong> · {r.teacher}
                    </p>
                  )}
                  {r.child && (
                    <p>
                      <strong>Trẻ</strong> · {r.child}
                    </p>
                  )}
                  {r.note && (
                    <p>
                      <strong>Ghi chú</strong> · {r.note}
                    </p>
                  )}
                </section>
              ))}
            </main>
          </>,
          target,
        )}
    </>
  );
}
