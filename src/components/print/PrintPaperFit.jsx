import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ArrowAutofitWidth, ZoomIn, ZoomOut } from '@/components/ui/icons';
import { createPaperMeasure, innerWidthOf, reserveScrollbarGutter, scrollParentOf } from '@/components/print/paperFit';
import { ZOOM_MAX, ZOOM_MIN, autoZoom, clampZoom, stepZoom } from '@/components/print/printZoom';

// Bề ngang tối đa cho tờ giấy. Hộp `size="print"` co theo tờ, nên đo theo nền hộp (bề rộng tối đa của hộp), không theo cỡ hộp hiện tại.
function availableWidth(frame) {
  const inner = innerWidthOf(frame);
  const modal = frame.closest('.modal--print');
  const backdrop = modal?.parentElement;
  if (!backdrop) return inner;
  return innerWidthOf(backdrop) - (modal.offsetWidth - inner);
}

/**
 * Khung xem trước giấy in: tờ `.print-sheet` giữ khổ thật (để In/PDF ngắt trang đúng), cả tờ thu/phóng bằng transform.
 * Mở ra ở 100%, khung hẹp hơn tờ thì thu vừa khung (user chốt 09/12/2026); người dùng chỉnh bằng thanh thu phóng.
 * Bọc đúng một tờ giấy; `sheetRef` của tờ vẫn dùng cho PrintToolbar như cũ.
 */
export function PrintPaperFit({ children }) {
  const frameRef = useRef(null);
  const stageRef = useRef(null);
  const boxRef = useRef(null);
  // null = tự động (cỡ thật, hoặc thu vừa khung); số = mức người dùng chọn
  const [zoom, setZoom] = useState(null);
  const [applied, setApplied] = useState(1);
  const fitRef = useRef(1);

  useLayoutEffect(() => reserveScrollbarGutter(scrollParentOf(frameRef.current)), []);

  // Ghi thẳng vào DOM (không qua state) để mỗi lần đổi cỡ khung không render lại cả tờ giấy
  useLayoutEffect(() => {
    const frame = frameRef.current;
    const stage = stageRef.current;
    const box = boxRef.current;
    if (!frame || !stage || !box) return undefined;
    const measure = createPaperMeasure(frame, stage, box, undefined, {
      availOf: availableWidth,
      scaleFor: (avail, naturalW) => zoom ?? autoZoom(avail, naturalW),
      onScale: (scale, fit) => {
        fitRef.current = fit;
        setApplied(scale);
      },
    });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(box);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [children, zoom]);

  const percent = Math.round(applied * 100);
  return (
    <div className="print-preview__fit">
      <div className="print-zoom no-print" role="group" aria-label="Thu phóng bản xem trước">
        <Button
          size="sm"
          icon={ZoomOut}
          aria-label="Thu nhỏ"
          title="Thu nhỏ"
          disabled={applied <= ZOOM_MIN}
          onClick={() => setZoom(stepZoom(applied, -1))}
        />
        <span className="print-zoom__value" aria-live="polite">
          {percent}%
        </span>
        <Button
          size="sm"
          icon={ZoomIn}
          aria-label="Phóng to"
          title="Phóng to"
          disabled={applied >= ZOOM_MAX}
          onClick={() => setZoom(stepZoom(applied, 1))}
        />
        <Button size="sm" onClick={() => setZoom(1)} disabled={percent === 100}>
          100%
        </Button>
        <Button size="sm" icon={ArrowAutofitWidth} onClick={() => setZoom(clampZoom(fitRef.current))}>
          Vừa khung
        </Button>
      </div>
      <div className="print-preview__paper" ref={frameRef}>
        <div className="print-preview__stage" data-print-fit ref={stageRef}>
          <div className="print-preview__scale" ref={boxRef}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
