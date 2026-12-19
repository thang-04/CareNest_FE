import { diffLines } from './planHistory.mjs';

export function changeKind(current = '', next = '') {
  if (current === next) return 'same';
  return !current ? 'add' : !next ? 'remove' : 'edit';
}

const tokens = (text) => text.match(/[\p{L}\p{M}\p{N}]+|[^\S\n]+|\n|[^\s]/gu) || [];

// Giữ nguyên dấu câu, khoảng trắng và xuống dòng để hai cột khớp đúng văn bản.
export function compareText(current = '', next = '') {
  if (changeKind(current, next) !== 'edit') return [{ current, next, kind: changeKind(current, next) }];
  const parts = [];
  for (const { type, text } of diffLines(tokens(current), tokens(next), 1_000_000)) {
    const same = type === 'same';
    if (parts.at(-1)?.same !== same) parts.push({ current: '', next: '', same });
    if (type !== 'add') parts.at(-1).current += text;
    if (type !== 'del') parts.at(-1).next += text;
  }
  return parts.map(({ current, next }) => ({ current, next, kind: changeKind(current, next) }));
}
