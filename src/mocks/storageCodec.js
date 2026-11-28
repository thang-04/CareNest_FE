import { buildEmptyExam } from '@/models/children/healthExamForm';

/*
 * Nén DB demo khi cất vào localStorage (hạn mức ~5,2 triệu ký tự). Chỉ đổi cách cất, không đổi dữ liệu: trong bộ nhớ luôn
 * đủ dạng, repository không biết có nén. Phiếu khám (`healthMeasurements[].exam`) là phần nặng nhất: cất phần khác phiếu
 * trống, phần hành chính giống nhau giữa các phiếu (cùng trẻ) cất một lần ở `$examAdmins`. Không nén thì seed sức khỏe
 * làm DB vượt hạn mức ⇒ màn Trẻ/Sức khỏe báo hết bộ nhớ (FE-BUG-261119).
 */
const ADMIN_TABLE = '$examAdmins';
const ADMIN_REF = '$admin';

const isPlain = (value) => !!value && typeof value === 'object' && !Array.isArray(value);

/** Phần của `value` khác `base` (đệ quy theo object; mảng, giá trị đơn so nguyên); undefined khi giống hệt. */
const diffFrom = (value, base) => {
  if (isPlain(value) && isPlain(base)) {
    const out = {};
    Object.keys(value).forEach((key) => {
      const part = diffFrom(value[key], base[key]);
      if (part !== undefined) out[key] = part;
    });
    return Object.keys(out).length ? out : undefined;
  }
  return JSON.stringify(value) === JSON.stringify(base) ? undefined : value;
};

/** Ghép phần đã cất lên `base` (bản sao mới, không đụng `base`). */
const mergeOnto = (base, part) => {
  if (!isPlain(base) || !isPlain(part)) return part === undefined ? base : part;
  const out = { ...base };
  Object.keys(part).forEach((key) => {
    out[key] = mergeOnto(base[key], part[key]);
  });
  return out;
};

const packExam = (exam, template, admins, adminIndex) => {
  const { admin, ...rest } = exam;
  const packed = diffFrom(rest, template) || {};
  if (admin !== undefined) {
    const key = JSON.stringify(diffFrom(admin, template.admin) ?? {});
    if (!adminIndex.has(key)) {
      adminIndex.set(key, admins.length);
      admins.push(JSON.parse(key));
    }
    packed[ADMIN_REF] = adminIndex.get(key);
  }
  return packed;
};

const unpackExam = (packed, template, admins) => {
  const { [ADMIN_REF]: ref, ...rest } = packed;
  const { admin: emptyAdmin, ...emptyRest } = template;
  const exam = mergeOnto(emptyRest, rest);
  return ref === undefined ? exam : { admin: mergeOnto(emptyAdmin, admins[ref]), ...exam };
};

/** DB → bản cất (không đổi `db`). */
export const packDb = (db) => {
  if (!Array.isArray(db?.healthMeasurements)) return db;
  const template = buildEmptyExam();
  const admins = [];
  const adminIndex = new Map();
  const healthMeasurements = db.healthMeasurements.map((m) =>
    isPlain(m.exam) ? { ...m, exam: packExam(m.exam, template, admins, adminIndex) } : m,
  );
  return { ...db, healthMeasurements, [ADMIN_TABLE]: admins };
};

/** Bản cất → DB đủ dạng. Bản cất cũ chưa nén (không có `$examAdmins`) giữ nguyên. */
export const unpackDb = (stored) => {
  if (!stored || !Array.isArray(stored[ADMIN_TABLE])) return stored;
  const { [ADMIN_TABLE]: admins, ...db } = stored;
  const template = buildEmptyExam();
  db.healthMeasurements = (db.healthMeasurements || []).map((m) =>
    isPlain(m.exam) ? { ...m, exam: unpackExam(m.exam, template, admins) } : m,
  );
  return db;
};
