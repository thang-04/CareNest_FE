import { test } from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import mammoth from 'mammoth';
import { jsPDF } from 'jspdf';
import { previewFormat, clampPage, clampZoom, convertWord } from '../../src/models/education-plan/documentPreview.mjs';

test('EDU-86: định dạng theo MIME và đuôi tệp, không đổi link hoặc tệp khác', () => {
  for (const ext of ['docx', 'pdf', 'pptx'])
    assert.equal(previewFormat({ fileName: 'Gia đình.' + ext.toUpperCase(), contentType: 'application/octet-stream' }), ext);
  assert.equal(previewFormat({ contentType: 'application/pdf; charset=UTF-8' }), 'pdf');
  assert.equal(previewFormat({ contentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }), 'docx');
  assert.equal(previewFormat({ contentType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }), 'pptx');
  assert.equal(previewFormat({ kind: 'LINK', fileName: 'video.pdf' }), null);
  assert.equal(previewFormat({ fileName: 'ảnh.jpg', contentType: 'image/jpeg' }), null);
  assert.equal(previewFormat({ fileName: 'bang.xlsx' }), null);
});
test('EDU-86: giới hạn số trang và thu phóng', () => {
  assert.deepEqual(
    [0, 2, 6].map((n) => clampPage(n, 5)),
    [1, 2, 5],
  );
  assert.deepEqual([25, 125, 275].map(clampZoom), [50, 125, 250]);
});
test('EDU-86: Word có chữ tiếng Việt, bảng và ảnh nhúng', async () => {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="png" ContentType="image/png"/></Types>',
  );
  zip.file(
    'word/document.xml',
    '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:v="urn:schemas-microsoft-com:vml"><w:body><w:p><w:r><w:t>Gia đình</w:t><w:pict><v:shape><v:imagedata r:id="i"/></v:shape></w:pict></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Chồi 1</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>',
  );
  zip.file(
    'word/_rels/document.xml.rels',
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="i" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/example.png"/></Relationships>',
  );
  zip.file(
    'word/media/example.png',
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/ZpQAAAAASUVORK5CYII=', 'base64'),
  );
  const { value } = await convertWord(mammoth, { buffer: await zip.generateAsync({ type: 'nodebuffer' }) });
  assert.match(value, /Gia đình/);
  assert.match(value, /<table>.*Chồi 1/);
  assert.match(value, /data:image\/png;base64,/);
});
test('EDU-86: PDF đọc được hai trang và vẽ trang sau', async () => {
  const pdf = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const source = new jsPDF();
  source.addPage();
  source.rect(2, 3, 5, 6);
  const task = pdf.getDocument({ data: source.output('arraybuffer'), disableWorkerRendering: true, useWasm: false });
  try {
    const file = await task.promise;
    assert.equal(file.numPages, 2);
    const page = await file.getPage(2);
    const viewport = page.getViewport({ scale: 0.5 });
    const { canvas } = file.canvasFactory.create(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvas, viewport }).promise;
    assert.ok(canvas.width > 0);
  } finally {
    await task.destroy();
  }
});
test('EDU-86: PowerPoint đọc hai slide theo thứ tự bản gốc', async (t) => {
  const { DOMParser } = await import('@xmldom/xmldom');
  // Node không có DOMParser. Bổ sung hai API DOM mà bộ đọc XML sử dụng.
  globalThis.DOMParser = class extends DOMParser {
    parseFromString(xml, type) {
      const doc = super.parseFromString(xml, type);
      doc.querySelector = (tag) => doc.getElementsByTagName(tag)[0];
      for (const element of Array.from(doc.getElementsByTagName('*')))
        element.children = Array.from(element.childNodes).filter((n) => n.nodeType === 1);
      return doc;
    }
  };
  t.after(() => {
    delete globalThis.DOMParser;
  });
  const { parseZip, buildPresentation, RECOMMENDED_ZIP_LIMITS } = await import('@aiden0z/pptx-renderer/browser');
  const zip = new JSZip();
  const prefix = 'http://schemas.openxmlformats.org/';
  const ns = 'xmlns:p="' + prefix + 'presentationml/2006/main" xmlns:r="' + prefix + 'officeDocument/2006/relationships"';
  zip.file(
    'ppt/presentation.xml',
    '<p:presentation ' +
      ns +
      '><p:sldIdLst><p:sldId id="256" r:id="a"/><p:sldId id="257" r:id="b"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/></p:presentation>',
  );
  zip.file(
    'ppt/_rels/presentation.xml.rels',
    '<Relationships xmlns="' +
      prefix +
      'package/2006/relationships">' +
      ['a', 'b']
        .map(
          (id, i) =>
            '<Relationship Id="' +
            id +
            '" Type="' +
            prefix +
            'officeDocument/2006/relationships/slide" Target="slides/slide' +
            (2 - i) +
            '.xml"/>',
        )
        .join('') +
      '</Relationships>',
  );
  for (const i of [1, 2])
    zip.file('ppt/slides/slide' + i + '.xml', '<p:sld ' + ns + '><p:cSld name="Bài ' + i + '"><p:spTree/></p:cSld></p:sld>');
  const model = buildPresentation(await parseZip(await zip.generateAsync({ type: 'arraybuffer' }), RECOMMENDED_ZIP_LIMITS));
  assert.equal(model.slides.length, 2);
  assert.match(JSON.stringify(model.slides[0]), /slide2.xml|Bài 2/);
});
