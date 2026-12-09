import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { request } from '@playwright/test';

// Bộ dữ liệu dev của CareNest_BE (BE docs/TAI_KHOAN_DEV.md, sinh bởi scripts/dev/gen-dev-dataset.mjs): đăng nhập bằng tên đăng nhập (admin, principal, viceprincipal, teacher1, teacher2…), mật khẩu chung của realm dev
export const BE_URL = process.env.E2E_BE_URL || 'http://localhost:8080/api';
const KC_TOKEN_URL = process.env.E2E_KC_TOKEN_URL || 'http://localhost:8180/realms/carenest/protocol/openid-connect/token';
// Mật khẩu chung của realm dev chỉ lấy từ môi trường, không ghi trong repo
export function devPassword() {
  if (!process.env.E2E_DEV_PASSWORD)
    throw new Error('Đặt biến môi trường E2E_DEV_PASSWORD = mật khẩu chung của realm dev trước khi chạy e2e');
  return process.env.E2E_DEV_PASSWORD;
}
const PG_CONTAINER = process.env.E2E_PG_CONTAINER || 'carenest_be-postgres-1';
const PG_DB = process.env.E2E_PG_DB || 'carenest';
const PG_USER = process.env.E2E_PG_USER || 'postgres';

export const USERS = {
  vp: 'viceprincipal',
  principal: 'principal',
  teacher1: 'teacher1',
  teacher2: 'teacher2',
};

// Dữ liệu riêng của bộ test: năm học 2027-2028 (đang chuẩn bị), nhóm Mẫu giáo nhỡ (ag-4), Lớp Chồi 1 của năm đó (teacher1 phụ trách chính, teacher2 dạy cùng)
export const E2E = {
  titlePrefix: '[E2E]',
  schoolYear: '2027-2028',
  ageGroupCode: 'ag-4',
  classroomName: 'Lớp Chồi 1',
  weekStart: '2027-09-06',
  // Phân công tạm do bộ test thêm; valid_from đặc biệt để nhận diện và xóa đúng các dòng này
  markerDate: '2026-01-01',
};

const tokens = new Map();
export async function tokenOf(email) {
  const cached = tokens.get(email);
  if (cached && cached.exp > Date.now() + 30_000) return cached.value;
  const res = await fetch(KC_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: 'carenest-dev', grant_type: 'password', username: email, password: devPassword() }), // carenest:allow-secret
  });
  const body = await res.json();
  if (!body.access_token) throw new Error(`Không lấy được token cho ${email}: ${body.error || res.status}`);
  tokens.set(email, { value: body.access_token, exp: Date.now() + body.expires_in * 1000 });
  return body.access_token;
}

/** Gọi BE thật như FE: bóc envelope { code, errorCode, desc, data }; trả { status, data, desc, errorCode }. */
export async function api(email, method, path, { body, headers } = {}) {
  const ctx = await request.newContext();
  try {
    const res = await ctx.fetch(`${BE_URL}${path}`, {
      method,
      headers: { Authorization: `Bearer ${await tokenOf(email)}`, ...(headers || {}) },
      ...(body !== undefined ? { data: body } : {}),
    });
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = { raw: text };
    }
    return { status: res.status(), data: json?.data ?? json, desc: json?.desc, errorCode: json?.errorCode ?? null };
  } finally {
    await ctx.dispose();
  }
}

/** Header phiên sửa kế hoạch năm (EDU-10): X-Edit-Session, X-Plan-Revision, Idempotency-Key. */
export const editHeaders = (session, revision) => ({
  'X-Edit-Session': session,
  'X-Plan-Revision': String(revision ?? 0),
  'Idempotency-Key': randomUUID(),
});
export const newSession = () => randomUUID();

const ACTIVE_LEADER =
  `s.staff_role = 'AGE_GROUP_TEAM_LEADER' and s.valid_from <= current_date and (s.valid_to is null or s.valid_to >= current_date)`;

/** Tài khoản Tổ trưởng đang phân công của nhóm tuổi trong năm học (phân công đổi theo dữ liệu dev); không có ⇒ ''. */
export const teamLeaderOf = (ageGroupId, schoolYearId) =>
  sql(
    `select u.username from staff_assignments s join user_accounts u on u.id = s.user_id where ${ACTIVE_LEADER} ` +
      `and s.age_group_id = ${Number(ageGroupId)} and s.school_year_id = ${Number(schoolYearId)} order by s.valid_from desc limit 1`,
  );

/** Tổ trưởng đang phân công của nhóm tuổi của lớp. */
export const teamLeaderOfClass = (classId) => {
  const [ageGroupId, schoolYearId] = sql(`select age_group_id, school_year_id from classrooms where id = ${Number(classId)}`).split('|');
  return teamLeaderOf(ageGroupId, schoolYearId);
};

const CLASS_DOC_LISTS = ['branchPlans', 'semesterPackages', 'themeDossiers', 'dayPlans', 'weekPlans', 'classThemePlans'];

/**
 * Danh sách tài liệu lớp còn trả tài liệu của kế hoạch tổ đã có phiên bản mới; Web chỉ dùng bản hiện hành
 * (planUi: yearPlanId = kế hoạch đang xem) ⇒ test lọc giống vậy. Không xác định được bản hiện hành thì giữ nguyên.
 */
export async function classDocsOf(email, path = '/education-plans/class-docs') {
  const res = await api(email, 'GET', path);
  const teams = await api(email, 'GET', '/education-plans/goals?planLevel=TEAM&size=100');
  const current = new Set((teams.data?.items || []).filter((p) => p.current).map((p) => String(p.id)));
  if (res.data && current.size)
    for (const key of CLASS_DOC_LISTS)
      if (Array.isArray(res.data[key]))
        res.data[key] = res.data[key].filter((d) => d.yearPlanId == null || current.has(String(d.yearPlanId)));
  return res;
}

export function sql(query) {
  return execFileSync('docker', ['exec', PG_CONTAINER, 'psql', '-U', PG_USER, '-d', PG_DB, '-At', '-v', 'ON_ERROR_STOP=1', '-c', query], {
    encoding: 'utf8',
  }).trim();
}

export async function beReachable() {
  try {
    const res = await fetch(BE_URL.replace(/\/api$/, '') + '/actuator/health');
    return res.ok;
  } catch {
    return false;
  }
}

const userId = (username) => sql(`select id from user_accounts where username = '${username}'`);
export const ids = () => {
  const year = sql(`select id from school_years where name = '${E2E.schoolYear}'`);
  const ageGroup = sql(`select id from age_groups where code = '${E2E.ageGroupCode}'`);
  const classroom = sql(`select id from classrooms where name = '${E2E.classroomName}' and school_year_id = ${year}`);
  return {
    year: Number(year),
    ageGroup: Number(ageGroup),
    classroom: Number(classroom),
    teacher1: Number(userId('teacher1')),
    teacher2: Number(userId('teacher2')),
  };
};

/**
 * Xóa tài liệu lớp và kế hoạch tổ/năm theo danh sách id (SQL con). Tài liệu lớp tách bảng theo loại (V233–V239):
 * lịch nhánh, gói học kỳ, kế hoạch chủ đề, kế hoạch tuần, hồ sơ chủ đề, giáo án ngày, bản ban hành.
 */
export function deletePlans(teams, years) {
  const days = `select id from edu_day_plans where team_plan_id in (${teams})`;
  sql(
    `begin;` +
      `delete from edu_resource_attachments where day_plan_id in (${days});` +
      `delete from edu_week_resource_attachments where day_plan_id in (${days});` +
      `delete from daily_activity_results where week_plan_id in (select id from edu_week_plans where team_plan_id in (${teams}));` +
      `delete from edu_class_doc_releases where semester_package_id in (select id from edu_semester_packages where team_plan_id in (${teams})) ` +
      `or day_dossier_id in (select id from edu_day_dossiers where team_plan_id in (${teams}));` +
      `delete from edu_day_plans where team_plan_id in (${teams});` +
      `delete from edu_day_dossiers where team_plan_id in (${teams});` +
      `delete from edu_week_plans where team_plan_id in (${teams});` +
      `update edu_theme_plans set semester_package_id = null, source_doc_id = null where team_plan_id in (${teams});` +
      `delete from edu_theme_plans where team_plan_id in (${teams});` +
      `delete from edu_semester_packages where team_plan_id in (${teams});` +
      `delete from edu_branch_calendars where team_plan_id in (${teams});` +
      `delete from edu_team_review_items where team_plan_id in (${teams}) or source_plan_id in (${years});` +
      `delete from edu_team_plans where id in (${teams});` +
      `delete from edu_year_plans where id in (${years});` +
      `commit;`,
  );
}

/** Xóa dữ liệu bộ test để lại (chỉ kế hoạch có tiêu đề [E2E] và phân công có ngày đánh dấu). */
export function cleanup() {
  const { year, ageGroup } = ids();
  const years = `select id from edu_year_plans where title like '${E2E.titlePrefix}%' and school_year_id = ${year} and age_group_id = ${ageGroup}`;
  // Ban hành kế hoạch năm tự sinh bản tổ (không mang tiền tố [E2E]) trỏ về bản năm nguồn
  const teams =
    `select id from edu_team_plans where (title like '${E2E.titlePrefix}%' or curriculum_source_plan_id in (${years})) ` +
    `and school_year_id = ${year} and age_group_id = ${ageGroup}`;
  deletePlans(teams, years);
  sql(
    `delete from staff_assignments where valid_from = '${E2E.markerDate}' and staff_role = 'AGE_GROUP_TEAM_LEADER';` +
      // Khôi phục phân công Tổ trưởng bị tạm ngưng (dời valid_from +100 năm) về đúng ngày cũ
      `update staff_assignments set valid_from = valid_from - interval '100 years', valid_to = valid_to - interval '100 years' where staff_role = 'AGE_GROUP_TEAM_LEADER' and valid_from >= '2100-01-01';`,
  );
}

/** Tổ trưởng tạm cho nhóm tuổi của bộ test (chỉ dòng có ngày đánh dấu). */
export function addTeamLeader(user) {
  const { ageGroup, year } = ids();
  const id = user === 'teacher1' ? ids().teacher1 : ids().teacher2;
  // Gắn đúng năm học của bộ test: dòng không có năm học được tính cho năm đang hoạt động
  sql(
    `insert into staff_assignments (user_id, staff_role, age_group_id, school_year_id, valid_from) values (${id}, 'AGE_GROUP_TEAM_LEADER', ${ageGroup}, ${year}, '${E2E.markerDate}')`,
  );
}
/** Web (shim đăng nhập dev) chỉ đọc phân công Tổ trưởng đầu tiên ⇒ tạm ngưng phân công Tổ trưởng khác của user; cleanup() khôi phục. */
export function suspendOtherTeamLeads(user) {
  const id = user === 'teacher1' ? ids().teacher1 : ids().teacher2;
  sql(
    // Dời cả valid_to (nếu có) để giữ ràng buộc valid_from ≤ valid_to
    `update staff_assignments set valid_from = valid_from + interval '100 years', valid_to = valid_to + interval '100 years' where user_id = ${id} and staff_role = 'AGE_GROUP_TEAM_LEADER' and valid_from <> '${E2E.markerDate}' and valid_from < '2100-01-01'`,
  );
}

export function removeTeamLeader(user) {
  const id = user === 'teacher1' ? ids().teacher1 : ids().teacher2;
  sql(`delete from staff_assignments where user_id = ${id} and valid_from = '${E2E.markerDate}' and staff_role = 'AGE_GROUP_TEAM_LEADER'`);
}

/** Nội dung kế hoạch năm tối thiểu đủ để gửi/ban hành: 1 mục tiêu, 1 chủ đề đúng 1 tuần học. */
export async function yearPlanBody(title, { domainId } = {}) {
  const { year, ageGroup } = ids();
  let domain = domainId;
  if (!domain) {
    const cfg = await api(USERS.vp, 'GET', '/education-plans/config');
    domain = cfg.data.domains[0].id;
  }
  return {
    schoolYearId: year,
    ageGroupId: ageGroup,
    title,
    description: 'Dữ liệu kiểm thử tự động',
    domains: [
      {
        domainId: domain,
        rows: [{ kind: 'goal', text: 'Trẻ tự phục vụ (E2E)', contents: [{ text: 'Tự cất đồ dùng (E2E)', themeKeys: ['t1'] }] }],
      },
    ],
    themes: [
      { key: 't1', name: 'Trường mầm non (E2E)', abbr: 'TMN', startDate: E2E.weekStart, endDate: '2027-09-10', festivals: '', note: '' },
    ],
    breaks: [],
  };
}
