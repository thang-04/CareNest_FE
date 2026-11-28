import { useLayoutEffect, useRef } from 'react';
import { createPaperMeasure, reserveScrollbarGutter, scrollParentOf } from '@/components/print/paperFit';

/**
 * Khung xem trước giấy in: tờ `.print-sheet` giữ nguyên khổ thật (để In/PDF ngắt trang đúng),
 * cả tờ được phóng/thu bằng transform cho vừa chiều rộng khung chứa nên không còn dải trắng hai bên.
 * Bọc đúng một tờ giấy; `sheetRef` của tờ vẫn dùng cho PrintToolbar như cũ.
 */
export function PrintPaperFit({ children }) {
  const frameRef = useRef(null);
  const stageRef = useRef(null);
  const boxRef = useRef(null);

  useLayoutEffect(() => reserveScrollbarGutter(scrollParentOf(frameRef.current)), []);

  // Ghi thẳng vào DOM (không qua state) để mỗi lần đổi cỡ khung không render lại cả tờ giấy
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const stage = stageRef.current;
    const box = boxRef.current;
    if (!frame || !stage || !box) return undefined;
    const measure = createPaperMeasure(frame, stage, box);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(box);
    return () => observer.disconnect();
  }, [children]);

  return (
    <div className="print-preview__paper" ref={frameRef}>
      <div className="print-preview__stage" data-print-fit ref={stageRef}>
        <div className="print-preview__scale" ref={boxRef}>
          {children}
        </div>
      </div>
    </div>
  );
}
