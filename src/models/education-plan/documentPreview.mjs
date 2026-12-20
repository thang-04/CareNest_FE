const formats = {
  'application/pdf': 'pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation': 'pptx',
};

export function previewFormat(resource) {
  if (resource.kind === 'LINK') return null;
  const type = resource.contentType?.split(';')[0].trim().toLowerCase();
  return Object.hasOwn(formats, type) ? formats[type] : /\.(docx|pptx|pdf)$/i.exec(resource.fileName?.trim())?.[1].toLowerCase() || null;
}

export const clampPage = (page, count) => Math.max(1, Math.min(page, count));
export const clampZoom = (value) => Math.max(50, Math.min(value, 250));

export async function wordContent(buffer) {
  const [module, { default: purify }] = await Promise.all([import('mammoth'), import('dompurify')]);
  const mammoth = module.default || module;
  const result = await convertWord(mammoth, { arrayBuffer: buffer });
  return purify.sanitize(result.value, {
    ALLOWED_TAGS: [
      'p',
      'br',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'strong',
      'em',
      'u',
      's',
      'sub',
      'sup',
      'ul',
      'ol',
      'li',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
      'img',
      'blockquote',
      'hr',
    ],
    ALLOWED_ATTR: ['src', 'alt', 'colspan', 'rowspan'],
    ALLOW_DATA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
}

export function convertWord(mammoth, input) {
  return mammoth.convertToHtml(input, {
    includeEmbeddedStyleMap: false,
    externalFileAccess: false,
    convertImage: mammoth.images.imgElement(async (image) => {
      if (!/^image\/(png|jpeg|gif|webp|bmp)$/i.test(image.contentType)) return {};
      return { src: 'data:' + image.contentType + ';base64,' + (await image.readAsBase64String()) };
    }),
  });
}
