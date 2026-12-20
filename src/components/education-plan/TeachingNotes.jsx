import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/Button';
import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, List, X } from '@/components/ui/icons';
import { formatDate } from '@/utils/format';

function NotesGroup({ title, expanded = false, children }) {
  return (
    <details open={expanded}>
      <summary>
        {title}
        <ChevronDown size={18} aria-hidden />
      </summary>
      <div className="ga-notes-body">{children}</div>
    </details>
  );
}

export function TeacherPanel({ activity, activities, section = {}, classLabel, themeName, date, index, total, onGo, onClose }) {
  const content = useRef(null);
  const [listing, setListing] = useState(false);
  const shown = (key) => !section.off?.includes(key);
  const rows = shown('rows') ? (section.rows || []).filter((r) => [r.teacher, r.child, r.note].some((v) => v?.trim())) : [];
  const select = (i) => {
    setListing(false);
    onGo(i);
  };
  return (
    <div className="ga-notes">
      <header>
        <h1>
          <BookOpen size={24} aria-hidden /> Kế hoạch dạy học
        </h1>
        <p>{[classLabel, themeName, formatDate(date)].filter(Boolean).join(' · ')}</p>
        <nav aria-label="Điều khiển bài giảng">
          <Button icon={ArrowLeft} variant="outline-primary" disabled={index === 0} onClick={() => select(index - 1)}>
            Trước
          </Button>
          <strong aria-live="polite">
            {index + 1} / {total}
          </strong>
          <Button variant="primary" disabled={index + 1 === total} onClick={() => select(index + 1)}>
            Tiếp <ArrowRight size={16} />
          </Button>
        </nav>
        <progress aria-label="Tiến độ trình chiếu" max={total} value={index + 1} />
      </header>
      <main ref={content} key={activity.key}>
        {listing && (
          <nav className="ga-notes-list" aria-label="Chọn hoạt động">
            {activities.map((a) => (
              <Button
                key={a.key}
                variant={activity.key === a.key ? 'primary' : 'ghost'}
                aria-current={activity.key === a.key ? 'step' : undefined}
                onClick={() => select(a.start)}
              >
                {a.label}
              </Button>
            ))}
          </nav>
        )}
        <div className="ga-notes-heading">
          <h2>{activity.label}</h2>
          {activity.text && activity.text !== activity.label && <p>{activity.text}</p>}
          {activity.combined && <p>Kết hợp · {activity.combined}</p>}
        </div>
        {shown('aims') && section.aims?.trim() && (
          <NotesGroup title="Mục đích, yêu cầu">
            <p>{section.aims}</p>
          </NotesGroup>
        )}
        {shown('prep') && section.prep?.trim() && (
          <NotesGroup title="Chuẩn bị">
            <p>{section.prep}</p>
          </NotesGroup>
        )}
        {rows.length > 0 && (
          <NotesGroup title="Tiến hành" expanded>
            {rows.map((r, i) => (
              <section key={r.id || i}>
                {(r.title?.trim() || r.name?.trim()) && (
                  <h3>
                    {i + 1}. {r.title || r.name}
                  </h3>
                )}
                {r.teacher?.trim() && (
                  <>
                    <strong>Hoạt động của cô</strong>
                    <p>{r.teacher}</p>
                  </>
                )}
                {r.child?.trim() && (
                  <>
                    <strong>Hoạt động của trẻ</strong>
                    <p>{r.child}</p>
                  </>
                )}
                {r.note?.trim() && (
                  <>
                    <strong>Ghi chú</strong>
                    <p>{r.note}</p>
                  </>
                )}
              </section>
            ))}
          </NotesGroup>
        )}
        {activity.media.length > 0 && (
          <NotesGroup title={'Học liệu đính kèm (' + activity.media.length + ')'}>
            {activity.media.map((r, i) => (
              <Button
                key={r.id}
                variant={index === activity.start + i + 1 ? 'primary' : 'ghost'}
                aria-current={index === activity.start + i + 1 ? 'step' : undefined}
                onClick={() => select(activity.start + i + 1)}
              >
                {i + 1}. {r.title || r.fileName || 'Học liệu'}
              </Button>
            ))}
          </NotesGroup>
        )}
      </main>
      <footer>
        <Button
          icon={List}
          variant="outline-primary"
          aria-expanded={listing}
          onClick={() => {
            setListing(!listing);
            content.current.scrollTop = 0;
          }}
        >
          Danh sách hoạt động
        </Button>
        <Button icon={X} variant="ghost" onClick={onClose}>
          Đóng
        </Button>
      </footer>
    </div>
  );
}

export function TeachingNotes(props) {
  const popup = useRef(null);
  const [target, setTarget] = useState(null);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const receive = (e) => {
      if (!popup.current || e.source !== popup.current || e.origin !== window.location.origin) return;
      if (e.data === 'teaching-notes:ready') setTarget(e.source.document.getElementById('teaching-notes'));
      if (e.data === 'teaching-notes:closed') setTarget(null);
    };
    const close = () => popup.current?.close();
    window.addEventListener('message', receive);
    window.addEventListener('pagehide', close);
    return () => {
      window.removeEventListener('message', receive);
      window.removeEventListener('pagehide', close);
      close();
    };
  }, []);
  const open = () => {
    if (popup.current && !popup.current.closed) {
      popup.current.focus();
      return;
    }
    setTarget(null);
    popup.current = window.open('/education/teaching-notes/' + encodeURIComponent(props.date), '_blank', 'popup,width=620,height=820');
    setBlocked(!popup.current);
  };
  return (
    <>
      <Button size="sm" variant="outline-primary" icon={BookOpen} onClick={open}>
        Xem kế hoạch dạy học
      </Button>
      {blocked && <span role="alert">Cho phép cửa sổ bật lên rồi thử lại.</span>}
      {target && createPortal(<TeacherPanel {...props} onClose={() => popup.current?.close()} />, target)}
    </>
  );
}
