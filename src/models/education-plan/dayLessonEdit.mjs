import { partsOff } from './classPlan.js';

// Textarea dùng LF cho cả xuống dòng Windows. Giữ nguyên phần văn bản ngoài vùng chọn.
export function lessonSelection(value, start, end) {
  const text = value || '';
  if (start === end) return { text, start: 0, end: text.length };
  const offset = (position) => {
    let raw = position;
    for (let i = 0; i < raw; i++) {
      if (text[i] === '\r' && text[i + 1] === '\n') { raw++; i++; }
    }
    return raw;
  };
  return { text, start: offset(start), end: offset(end) };
}

export function lessonEditContext({ context, activity, source, section, rowIndex, label }) {
  const off = partsOff(section);
  const goals = source.goals.map((goal) => [goal.text, context.contentsOf?.(goal)].filter(Boolean).join(' — '));
  return [
    ['Nhóm tuổi', context.ageGroup], ['Chủ đề', context.theme], ['Nhánh', context.branch],
    ['Hoạt động', activity], ['Nội dung tuần', [source.main || source.name, source.combined].filter(Boolean).join('\n')],
    ['Mục tiêu và nội dung giáo dục', goals.join('\n')],
    ['Mục đích', !off.includes('aims') && section.aims], ['Chuẩn bị', !off.includes('prep') && section.prep],
    ...(!off.includes('rows') ? section.rows.flatMap((row, i) => [
      [`Bước ${i + 1}`, row.title], ['Cô', row.teacher], ['Trẻ', row.child], ['Ghi chú', row.note],
    ]) : []),
    ['Vị trí sửa', label], ['Dòng', rowIndex == null ? null : rowIndex + 1],
  ].filter(([, value]) => value).map(([name, value]) => name + ': ' + value).join('\n');
}

export function lessonEditPreview(selection, current, replacement, max) {
  const { text, start, end } = selection;
  if ((current || '') !== text) {
    return { error: 'Ô đã thay đổi. Hãy chọn lại nội dung cần sửa.' };
  }
  if (!replacement?.trim()) return { error: 'AI chưa trả về nội dung. Hãy thử lại.' };
  const next = text.slice(0, start) + replacement + text.slice(end);
  if (next.length > max) return { error: `Ô sau khi sửa vượt ${max} ký tự. Hãy yêu cầu AI viết ngắn hơn.` };
  return { next };
}
