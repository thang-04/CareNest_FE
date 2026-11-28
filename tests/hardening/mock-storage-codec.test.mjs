import assert from 'node:assert/strict';
import { test } from 'node:test';

const storage = new Map();
globalThis.localStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
};
globalThis.window = new EventTarget();

const { buildSeedDatabase } = await import('@/mocks/seed');
const { buildSeedChildRecords } = await import('@/mocks/childrenSeed');
const { packDb, unpackDb } = await import('@/mocks/storageCodec');

const seededDb = () => {
  const db = buildSeedDatabase();
  return { ...db, ...buildSeedChildRecords({ children: db.children, classes: db.classes }) };
};
const stored = (db) => JSON.parse(JSON.stringify(packDb(db)));
const size = (value) => JSON.stringify(value).length;

test('nén DB demo rồi đọc lại ra đúng bản gốc (mọi phiếu khám, hành chính, số đo)', () => {
  const db = seededDb();
  assert.deepEqual(unpackDb(stored(db)), db);
});

test('đọc lại được bản đã sửa sau khi nén: hành chính riêng của một phiếu không lẫn sang phiếu khác cùng trẻ', () => {
  const db = seededDb();
  const [first, second] = db.healthMeasurements.filter((m) => m.exam && m.childId === 'ch_014');
  first.exam.admin.address.street = 'Số 1 đường Thử';
  first.exam.conclusion.doctorName = 'BS. Thử';
  const back = unpackDb(stored(db));
  const find = (id) => back.healthMeasurements.find((m) => m.id === id);
  assert.equal(find(first.id).exam.admin.address.street, 'Số 1 đường Thử');
  assert.equal(find(first.id).exam.conclusion.doctorName, 'BS. Thử');
  assert.notEqual(find(second.id).exam.admin.address.street, 'Số 1 đường Thử');
});

test('DB cất trước khi có nén vẫn đọc được nguyên trạng', () => {
  const db = seededDb();
  assert.deepEqual(unpackDb(JSON.parse(JSON.stringify(db))), db);
});

// Hạn mức localStorage của Chromium ~5,24 triệu ký tự; dữ liệu mẫu sinh khi tải trang chủ (điểm danh, đánh giá…) đã ~2,9 triệu.
// Seed sức khỏe sau nén phải dưới mốc này, nếu không màn Trẻ/Sức khỏe lại báo hết bộ nhớ trên trình duyệt mới (FE-BUG-261119).
const HEALTH_SEED_BUDGET = 1_600_000;

test('seed sức khỏe sau nén nằm trong ngân sách bộ nhớ demo', () => {
  const db = seededDb();
  const packed = stored(db);
  const health = size(packed.healthMeasurements) + size(packed.$examAdmins);
  assert.ok(health < HEALTH_SEED_BUDGET, `seed sức khỏe ${health} ký tự, vượt ngân sách ${HEALTH_SEED_BUDGET}`);
  assert.ok(health < size(db.healthMeasurements) * 0.65, 'nén phải bớt ít nhất 35% phần số đo');
});
