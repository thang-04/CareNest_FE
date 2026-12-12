// Bỏ dấu tiếng Việt từng ký tự để chỉ số trong chuỗi gốc và chuỗi đã chuẩn hoá khớp nhau (dùng để tô chữ khớp)
export const fold = (s) =>
  Array.from(s, (ch) =>
    ch
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .toLowerCase()
      .charAt(0),
  ).join('');

/** Tách câu gõ thành các từ đã chuẩn hoá, bỏ từ rỗng. */
export const queryWords = (query) => fold(query.trim()).split(/\s+/).filter(Boolean);

/** Hạng khớp: số nhỏ đứng trước. */
export const RANK = { LABEL_PREFIX: 1, LABEL_WORDS: 2, KEYWORD: 3, PARTIAL: 4 };

const isWordChar = (ch) => !!ch && /[a-z0-9]/.test(ch);
// Vị trí `word` bắt đầu ở đầu một chữ trong `text` (đã chuẩn hoá), -1 nếu không có; `whole` = phải trọn chữ
const wordStart = (text, word, whole = false) => {
  for (let at = text.indexOf(word); at >= 0; at = text.indexOf(word, at + 1)) {
    if (!isWordChar(text[at - 1]) && (!whole || !isWordChar(text[at + word.length]))) return at;
  }
  return -1;
};

/**
 * Xếp hạng một mục { label, group, keywords? } theo câu gõ; null nếu không khớp.
 * Khớp khi mọi từ gõ khớp đầu một chữ trong tên trang, tên nhóm hoặc một từ khóa (không cần đúng thứ tự).
 * Hạng: tên bắt đầu bằng cụm gõ → tên chứa đủ từ → một từ khóa chứa nguyên cụm gõ → khớp rải rác qua nhóm/từ khóa.
 */
export function rankItem(item, query) {
  const words = queryWords(query);
  if (!words.length) return null;
  const phrase = words.join(' ');
  const label = fold(item.label);
  const group = fold(item.group || '');
  const keywords = (item.keywords || []).map((k) => ({ raw: k, folded: fold(k) }));
  // Từ cuối có thể đang gõ dở nên khớp đầu chữ; các từ trước phải trọn chữ ("kho nhap" không khớp "Tài khoản")
  const last = words.length - 1;
  const has = (text, w) => wordStart(text, w, words.indexOf(w) !== last) >= 0;
  const inLabelOrGroup = (w) => has(label, w) || has(group, w);

  if (!words.every((w) => inLabelOrGroup(w) || keywords.some((k) => has(k.folded, w)))) return null;
  if (label.startsWith(phrase)) return { rank: RANK.LABEL_PREFIX, matchedKeyword: null };
  if (words.every((w) => has(label, w))) return { rank: RANK.LABEL_WORDS, matchedKeyword: null };
  const whole = keywords.find((k) => wordStart(k.folded, phrase) >= 0);
  if (whole) return { rank: RANK.KEYWORD, matchedKeyword: whole.raw };
  // Chỉ nêu từ khóa ở dòng phụ khi có từ gõ không thấy trong tên trang lẫn tên nhóm
  const missing = words.filter((w) => !inLabelOrGroup(w));
  const hit = missing.length ? keywords.find((k) => missing.some((w) => has(k.folded, w))) : null;
  return { rank: RANK.PARTIAL, matchedKeyword: hit ? hit.raw : null };
}

/**
 * Lọc + xếp hạng danh sách; cùng hạng giữ thứ tự gốc (thứ tự menu).
 * Câu gõ rỗng ⇒ trả nguyên danh sách, không gắn hạng.
 */
export function searchItems(items, query) {
  if (!queryWords(query).length) return items.map((item) => ({ item, rank: null, matchedKeyword: null }));
  return items
    .map((item, order) => ({ item, order, ...rankItem(item, query) }))
    .filter((r) => r.rank)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map(({ item, rank, matchedKeyword }) => ({ item, rank, matchedKeyword }));
}

/** Đoạn [start, end) trong tên gốc cần tô cho từng từ đã gõ, đã gộp đoạn chồng nhau. */
export function highlightRanges(text, query) {
  const folded = fold(text);
  const ranges = queryWords(query)
    .map((w) => {
      const at = wordStart(folded, w);
      return at < 0 ? null : [at, at + w.length];
    })
    .filter(Boolean)
    .sort((a, b) => a[0] - b[0]);
  return ranges.reduce((acc, r) => {
    const last = acc[acc.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else acc.push([...r]);
    return acc;
  }, []);
}
