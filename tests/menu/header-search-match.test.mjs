import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMenuForRole } from '@/layouts/menuConfig';
import { getQuickActionsForRole } from '@/layouts/quickActions';
import { RANK, highlightRanges, searchItems } from '@/layouts/headerSearchMatch';
import { ROLES } from '@/models/User';

// Index giống HeaderSearch: trang trong menu của vai trò + thao tác tạo nhanh
const pagesOf = (role, user = { role }) =>
  getMenuForRole(role, user).flatMap((e) => [
    ...(e.to ? [{ label: e.label, to: e.to, group: 'Trang chính', keywords: e.keywords }] : []),
    ...(e.children || []).map((c) => ({ label: c.label, to: c.to, group: e.label, keywords: c.keywords })),
  ]);
const labels = (results) => results.map((r) => r.item.label);

const SAMPLE = [
  { label: 'Tổng hợp điểm danh', group: 'Điểm danh' },
  { label: 'Sổ suất ăn', group: 'Điểm danh' },
  { label: 'Điểm danh & báo ăn', group: 'Điểm danh', keywords: ['có mặt', 'vắng'] },
  { label: 'Phiếu nhập', group: 'Kho khô', keywords: ['nhập hàng', 'hóa đơn'] },
  { label: 'Tồn kho khô', group: 'Kho khô' },
  { label: 'Phiếu nhập kho', group: 'Kho khô' },
  { label: 'Ảnh bữa ăn', group: 'Vận hành bếp' },
];

test('gõ các từ không theo thứ tự, không dấu vẫn ra trang', () => {
  assert.ok(labels(searchItems(SAMPLE, 'kho nhap')).includes('Phiếu nhập kho'));
  assert.ok(labels(searchItems(SAMPLE, 'diem danh')).includes('Điểm danh & báo ăn'));
});

test('gõ từ đồng nghĩa ra trang và trả về từ khóa đã khớp (có dấu như khai báo)', () => {
  const [hit] = searchItems(SAMPLE, 'nhap hang');
  assert.equal(hit.item.label, 'Phiếu nhập');
  assert.equal(hit.rank, RANK.KEYWORD);
  assert.equal(hit.matchedKeyword, 'nhập hàng');
});

test('xếp hạng: tên bắt đầu bằng cụm gõ → tên chứa đủ từ → từ khóa chứa nguyên cụm → khớp rải rác; cùng hạng giữ thứ tự menu', () => {
  const result = searchItems(SAMPLE, 'diem danh');
  assert.deepEqual(
    result.map((r) => [r.item.label, r.rank]),
    [
      ['Điểm danh & báo ăn', RANK.LABEL_PREFIX],
      ['Tổng hợp điểm danh', RANK.LABEL_WORDS],
      ['Sổ suất ăn', RANK.PARTIAL],
    ],
  );
  const vang = searchItems(SAMPLE, 'vang');
  assert.deepEqual(labels(vang), ['Điểm danh & báo ăn']);
  assert.equal(vang[0].rank, RANK.KEYWORD);
});

test('từ gõ phải khớp ở đầu chữ: "kho" không khớp giữa "Tài khoản"', () => {
  const items = [{ label: 'Tài khoản phụ huynh', group: 'Quản lý trẻ', keywords: ['đăng nhập'] }, ...SAMPLE];
  assert.ok(!labels(searchItems(items, 'kho nhap')).includes('Tài khoản phụ huynh'));
});

test('khớp rải rác qua nhóm không gắn nhãn từ khóa; giữ thứ tự menu', () => {
  const items = [
    { label: 'Phiếu nhập', group: 'Kho khô', keywords: ['nhập hàng'] },
    { label: 'Lịch sử nhập/trừ', group: 'Kho khô', keywords: ['xuất kho'] },
  ];
  const result = searchItems(items, 'kho nhap');
  assert.deepEqual(labels(result), ['Phiếu nhập', 'Lịch sử nhập/trừ']);
  assert.ok(result.every((r) => r.rank === RANK.PARTIAL && r.matchedKeyword === null));
});

test('mục không có từ khóa vẫn tìm theo tên; không khớp thì rỗng', () => {
  assert.deepEqual(labels(searchItems(SAMPLE, 'ton kho')), ['Tồn kho khô']);
  assert.deepEqual(searchItems(SAMPLE, 'zzz'), []);
});

test('câu gõ rỗng hoặc chỉ khoảng trắng trả nguyên danh sách, đúng thứ tự', () => {
  assert.deepEqual(
    labels(searchItems(SAMPLE, '')),
    SAMPLE.map((s) => s.label),
  );
  assert.deepEqual(
    labels(searchItems(SAMPLE, '   ')),
    SAMPLE.map((s) => s.label),
  );
});

test('đã gõ thì trả đủ mọi mục khớp, không cắt ở 7', () => {
  const many = Array.from({ length: 12 }, (_, i) => ({ label: `Kế hoạch ${i + 1}`, group: 'Kế hoạch giáo dục' }));
  assert.equal(searchItems(many, 'ke hoach').length, 12);
});

test('tô đậm từng từ đã gõ trong tên gốc', () => {
  assert.deepEqual(highlightRanges('Phiếu nhập kho', 'kho nhap'), [
    [6, 10],
    [11, 14],
  ]);
  assert.deepEqual(highlightRanges('Phiếu nhập kho', 'zzz'), []);
});

test('menu thật của Phó hiệu trưởng: "nhập hàng" và "nhap phieu" đều ra Phiếu nhập', () => {
  const pages = pagesOf(ROLES.VICE_PRINCIPAL);
  const byKeyword = searchItems(pages, 'nhập hàng').find((r) => r.item.label === 'Phiếu nhập');
  assert.ok(byKeyword, 'Phiếu nhập phải khớp qua từ khóa');
  assert.equal(byKeyword.matchedKeyword, 'nhập hàng');
  assert.ok(labels(searchItems(pages, 'nhap phieu')).includes('Phiếu nhập'));
});

test('thao tác tạo nhanh mang từ khóa: "hóa đơn" ra Phiếu nhập kho', () => {
  const actions = getQuickActionsForRole(ROLES.VICE_PRINCIPAL, { role: ROLES.VICE_PRINCIPAL });
  assert.ok(labels(searchItems(actions, 'hoa don')).includes('Phiếu nhập kho'));
});
