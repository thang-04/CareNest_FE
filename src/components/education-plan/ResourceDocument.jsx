import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { ArrowLeft, ArrowRight, Download, MinusCircle, Plus } from '@/components/ui/icons';
import { clampPage, clampZoom, wordContent } from '@/models/education-plan/documentPreview.mjs';

async function openDocument(format, url, host, signal) {
  const response = await fetch(url, { signal, referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Document unavailable');
  const bytes = await response.arrayBuffer();
  signal.throwIfAborted();
  if (format === 'docx') {
    const fragment = await wordContent(bytes);
    signal.throwIfAborted();
    if (!fragment.textContent.trim() && !fragment.querySelector('img[src]')) throw new Error('Empty document');
    host.replaceChildren(fragment);
    return { count: 1 };
  }
  if (format === 'pptx') {
    const { PptxViewer, RECOMMENDED_ZIP_LIMITS } = await import('@aiden0z/pptx-renderer/browser');
    signal.throwIfAborted();
    const viewer = new PptxViewer(host, {
      zipLimits: RECOMMENDED_ZIP_LIMITS,
      externalMedia: 'block',
      pdfjs: false,
      lazyMedia: true,
      lazySlides: true,
    });
    signal.addEventListener('abort', () => viewer.destroy(), { once: true });
    await viewer.open(bytes, { renderMode: 'slide', signal });
    if (!viewer.slideCount) throw new Error('Empty presentation');
    return { count: viewer.slideCount, viewer };
  }
  const [pdf, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  signal.throwIfAborted();
  pdf.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdf.getDocument({ data: bytes, disableWorkerRendering: true, useWasm: false });
  signal.addEventListener(
    'abort',
    () => {
      void task.destroy();
    },
    { once: true },
  );
  const file = await task.promise;
  return { count: file.numPages, file };
}

export function DocumentControls({ format, page, count, zoom, onPage, onZoom }) {
  return (
    <>
      {format !== 'docx' && (
        <>
          <Button
            size="sm"
            variant="ghost"
            icon={ArrowLeft}
            aria-label="Trang tài liệu trước"
            disabled={page === 1}
            onClick={() => onPage(clampPage(page - 1, count))}
          />
          <span aria-live="polite">
            {format === 'pptx' ? 'Slide' : 'Trang'} {page} / {count}
          </span>
          <Button
            size="sm"
            variant="ghost"
            icon={ArrowRight}
            aria-label="Trang tài liệu tiếp theo"
            disabled={page === count}
            onClick={() => onPage(clampPage(page + 1, count))}
          />
        </>
      )}
      {format === 'pdf' && (
        <>
          <Button
            size="sm"
            variant="ghost"
            icon={MinusCircle}
            aria-label="Thu nhỏ"
            disabled={zoom <= 50}
            onClick={() => onZoom(clampZoom(zoom - 25))}
          />
          <span>{zoom}%</span>
          <Button
            size="sm"
            variant="ghost"
            icon={Plus}
            aria-label="Phóng to"
            disabled={zoom >= 250}
            onClick={() => onZoom(clampZoom(zoom + 25))}
          />
        </>
      )}
    </>
  );
}

// Mỗi URL có một phiên đọc riêng. Hủy tải, tác vụ vẽ và bộ nhớ trình xem khi đổi học liệu.
export function ResourceDocument({ format, url, name }) {
  const host = useRef(null);
  const viewport = useRef(null);
  const [doc, setDoc] = useState(null);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const node = host.current;
    openDocument(format, url, node, signal)
      .then((result) => {
        if (!signal.aborted) setDoc(result);
      })
      .catch(() => {
        if (!signal.aborted) {
          setFailed(true);
          controller.abort();
        }
      });
    return () => {
      controller.abort();
      node.replaceChildren();
    };
  }, [format, url]);

  useEffect(() => {
    if (!doc || failed || format === 'docx') return;
    const node = host.current;
    const frame = viewport.current;
    frame.scrollTop = 0;
    frame.scrollLeft = 0;
    let active = true;
    let render;
    let revision = 0;
    const draw = async () => {
      const ticket = ++revision;
      const width = frame.clientWidth;
      if (!width || !frame.clientHeight) return;
      if (doc.viewer) {
        const { slideWidth, slideHeight } = doc.viewer;
        node.style.width = Math.floor(Math.min(width, (frame.clientHeight * slideWidth) / slideHeight)) + 'px';
        if (doc.viewer.currentSlideIndex !== page - 1) await doc.viewer.goToSlide(page - 1);
        return;
      }
      render?.cancel();
      const sheet = await doc.file.getPage(page);
      if (!active || ticket !== revision) return;
      const base = sheet.getViewport({ scale: 1 });
      const displayWidth = (width * zoom) / 100;
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt((12000000 * base.width) / base.height) / displayWidth);
      const view = sheet.getViewport({ scale: (displayWidth * ratio) / base.width });
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(view.width);
      canvas.height = Math.ceil(view.height);
      canvas.style.width = displayWidth + 'px';
      canvas.setAttribute('aria-label', 'Trang ' + page);
      node.replaceChildren(canvas);
      render = sheet.render({ canvas, viewport: view });
      await render.promise;
    };
    const observer = new ResizeObserver(() =>
      draw().catch((error) => {
        if (active && error.name !== 'RenderingCancelledException') setFailed(true);
      }),
    );
    observer.observe(frame);
    return () => {
      active = false;
      observer.disconnect();
      render?.cancel();
    };
  }, [doc, page, zoom, format, failed]);

  const nativePdf = failed && format === 'pdf' && navigator.pdfViewerEnabled;
  return (
    <section className="ga-document" aria-label={'Xem tài liệu ' + name}>
      <div className="ga-document-tools">
        {doc && !failed && <DocumentControls format={format} page={page} count={doc.count} zoom={zoom} onZoom={setZoom} onPage={setPage} />}
        <a className="btn btn--sm btn--outline-primary" href={url} download={name} target="_blank" rel="noreferrer">
          <Download size={16} /> Tải bản gốc
        </a>
      </div>
      <div className="ga-document-viewport" ref={viewport}>
        {nativePdf ? (
          <object data={url} type="application/pdf" aria-label={name} width="100%" height="100%">
            <p>Không mở được PDF. Hãy tải bản gốc.</p>
          </object>
        ) : failed ? (
          <p role="alert">Chưa xem được tài liệu. Bạn có thể mở lại học liệu hoặc tải bản gốc.</p>
        ) : (
          !doc && <p role="status">Đang mở tài liệu…</p>
        )}
        <div ref={host} hidden={failed} className={'ga-document-' + format} />
      </div>
    </section>
  );
}
