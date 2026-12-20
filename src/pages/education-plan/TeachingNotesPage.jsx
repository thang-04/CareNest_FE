import { useEffect } from 'react';
import '@/styles/modules/education-plan.css';

// Chỉ báo cửa sổ đã sẵn sàng. Kế hoạch được kết xuất từ trang đang dạy, không truyền nội dung kế hoạch qua URL.
export default function TeachingNotesPage() {
  useEffect(() => {
    document.title = 'Kế hoạch dạy học · CareNest';
    const signal = (type) => window.opener?.postMessage(type, window.location.origin);
    const detach = () => signal('teaching-notes:closed');
    signal('teaching-notes:ready');
    window.addEventListener('pagehide', detach);
    return () => {
      window.removeEventListener('pagehide', detach);
      detach();
    };
  }, []);
  return (
    <>
      <div id="teaching-notes" />
      <p className="ga-notes-hint">Mở “Xem kế hoạch dạy học” từ trang Dạy học để kết nối với bài trình chiếu.</p>
    </>
  );
}
