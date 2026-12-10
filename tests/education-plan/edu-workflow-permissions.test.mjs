import assert from 'node:assert/strict';
import { test } from 'node:test';

const { isEduVicePrincipal, canEduApprove, canPrincipalPublish } = await import('@/utils/education-plan/eduPermissions');

test('FR6: PHT không có mã nào chỉ xem; mock không có bePermissions giữ hành vi cũ', () => {
  const vp = { role: 'VICE_PRINCIPAL' };
  assert.equal(isEduVicePrincipal(vp), true);
  assert.equal(isEduVicePrincipal({ ...vp, bePermissions: [] }), false);
  assert.equal(isEduVicePrincipal({ ...vp, bePermissions: ['EDU_THEME_PLAN_EDIT'] }), true);
  assert.equal(canEduApprove({ ...vp, bePermissions: ['EDU_THEME_PLAN_EDIT'] }), false);
});

test('EDU-111 (5): người chỉ xem đọc lịch nhánh hiện tại của lớp ở mọi trạng thái', async () => {
  const { readFileSync } = await import('node:fs');
  const page = readFileSync(new URL('../../src/pages/education-plan/BranchPlanPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /adaptCalendar\(saved \|\| emptyBranchPlan\(\{ classId, yearPlanId: ctx\.yearPlan\.id \}\), ctx\.yearPlan\)/);
});

test('EDU-111 (5): GV phụ trách chính chưa lưu ⇒ người xem thấy chủ đề nhánh lấy từ kế hoạch tổ như người soạn', async () => {
  const { adaptCalendar, seedTeamBranchTemplates } = await import('@/models/education-plan/branchCalendar.mjs');
  const { emptyBranchPlan } = await import('@/models/education-plan/classPlan');
  const plan = {
    id: 'p1',
    themes: [{ id: 't1', name: 'Gia đình', start: '2026-09-07', end: '2026-09-18' }],
    breaks: [],
    branchTemplates: [{ id: 'bt1', themeId: 't1', name: 'Bé và gia đình', startDate: '2026-09-07', endDate: '2026-09-11' }],
  };
  const seeded = seedTeamBranchTemplates(adaptCalendar(emptyBranchPlan({ classId: 'c2', yearPlanId: 'p1' }), plan), plan);
  assert.deepEqual(
    seeded.branches.map((b) => b.name),
    ['Bé và gia đình'],
  );
  assert.equal(seeded.names['2026-09-07'], 'Bé và gia đình');
  // Bản GV đã lưu thì giữ nguyên, không chèn mẫu
  const saved = { ...seeded, branches: [{ ...seeded.branches[0], name: 'Nhà của bé' }] };
  assert.deepEqual(
    seedTeamBranchTemplates(adaptCalendar(saved, plan), plan).branches.map((b) => b.name),
    ['Nhà của bé'],
  );
});

test('EDU-14 (Tiền 30/11/2026): lớp đã lưu lịch nhánh (kể cả bỏ hết nhánh) thì không chèn lại mẫu tổ', async () => {
  const { adaptCalendar, seedTeamBranchTemplates } = await import('@/models/education-plan/branchCalendar.mjs');
  const plan = {
    id: 'p1',
    themes: [{ id: 't1', name: 'Gia đình', start: '2026-09-07', end: '2026-09-18' }],
    breaks: [],
    branchTemplates: [{ id: 'bt1', themeId: 't1', name: 'Bé và gia đình', startDate: '2026-09-07', endDate: '2026-09-11' }],
  };
  const cleared = { id: 'bp_c2_p1', classId: 'c2', yearPlanId: 'p1', version: 3, schemaVersion: 2, themeSchedules: [], branches: [] };
  const out = seedTeamBranchTemplates(adaptCalendar(cleared, plan), plan);
  assert.deepEqual(out.branches, []);
  assert.equal(out.names['2026-09-07'], undefined);
});

test('EDU-118: lý do chưa soạn được giáo án ngày mới theo dayComposeBlocked của BE', async () => {
  const { dayComposeText } = await import('@/models/education-plan/deadline.mjs');
  assert.equal(dayComposeText(null), 'Chưa xác định được học kỳ của chủ đề.');
  assert.equal(dayComposeText(null, 2), 'Kế hoạch giáo dục chủ đề của học kỳ 2 chưa được duyệt.');
  assert.equal(dayComposeText({ dayComposeBlocked: null, themeSemesterNo: 1 }), null);
  assert.equal(
    dayComposeText({ dayComposeBlocked: 'SEMESTER_NOT_RELEASED', themeSemesterNo: 2 }),
    'Kế hoạch giáo dục chủ đề của học kỳ 2 chưa được duyệt.',
  );
  assert.equal(dayComposeText({ dayComposeBlocked: 'SEMESTER_UNKNOWN' }), 'Chưa xác định được học kỳ của chủ đề.');
});

test('publishedBranchCalendar: chỉ gói học kỳ đã ban hành', async () => {
  const { publishedBranchCalendar } = await import('@/models/education-plan/branchCalendar.mjs');
  const plan = { themes: [{ id: 't1', startDate: '2026-09-07', endDate: '2026-09-18' }], breaks: [] };
  const cal = publishedBranchCalendar(plan, [
    { status: 'APPROVED', themeIds: ['t1'], branchNames: { '2026-09-07': 'Nhánh A' } },
    { status: 'REVIEW', themeIds: ['t2'], branchNames: { '2026-10-05': 'Nhánh chờ' } },
  ]);
  assert.deepEqual([...cal.themeIds], ['t1']);
  assert.equal(cal.names['2026-10-05'], undefined);
});

const ht = { role: 'PRINCIPAL' };
const htCreates = { creators: ['PRINCIPAL'], reviewers: [] };

test('EDU-110 (8): HT soạn, chuỗi rỗng ⇒ HT tác giả thấy Ban hành ở Nháp', () => {
  assert.equal(canPrincipalPublish({ user: ht, policy: htCreates, status: 'DRAFT', author: true }), true);
  assert.equal(canPrincipalPublish({ user: ht, policy: htCreates, status: 'DRAFT', author: false }), false);
});

test('EDU-110 (10): hồ sơ Chờ duyệt mà chuỗi đã rỗng ⇒ HT ban hành không cần là tác giả', () => {
  assert.equal(canPrincipalPublish({ user: ht, policy: htCreates, status: 'REVIEW', author: false }), true);
  assert.equal(canPrincipalPublish({ user: ht, policy: htCreates, status: 'APPROVED', author: true }), false);
});

test('Không ban hành thẳng khi người soạn không phải HT, còn chuỗi duyệt, hoặc người xem không phải HT', () => {
  assert.equal(
    canPrincipalPublish({ user: ht, policy: { creators: ['VICE_PRINCIPAL'], reviewers: [] }, status: 'DRAFT', author: true }),
    false,
  );
  assert.equal(
    canPrincipalPublish({ user: ht, policy: { creators: ['PRINCIPAL'], reviewers: ['VICE_PRINCIPAL'] }, status: 'DRAFT', author: true }),
    false,
  );
  assert.equal(canPrincipalPublish({ user: { role: 'VICE_PRINCIPAL' }, policy: htCreates, status: 'REVIEW', author: true }), false);
  assert.equal(canPrincipalPublish({ user: ht, policy: undefined, status: 'DRAFT', author: true }), false);
});

test('EDU-98 ngoại lệ Tổ trưởng: chưa chọn lớp ⇒ mở lớp đang dạy trong nhóm, không có thì lớp đầu tiên', async () => {
  const { fixedAgeScope, fixedAgeHomePath } = await import('@/models/education-plan/fixedAgeScope.mjs');
  const classes = [
    { id: 'c0', ageGroupId: 'MG_3_4', teacherIds: ['7'] },
    { id: 'c1', ageGroupId: 'MG_4_5', teacherIds: [] },
    { id: 'c2', ageGroupId: 'MG_4_5', teacherIds: [7] },
  ];
  const leader = { id: 7, role: 'TEAM_LEADER', ageGroupId: 'MG_4_5' };
  const scope = fixedAgeScope(leader, classes);
  // Tiền 30/11/2026: Tổ trưởng dạy lớp c0 ở nhóm khác vẫn thấy lớp đó; nhóm cố định gồm nhóm được giao + nhóm lớp mình dạy
  assert.deepEqual(scope.ageGroups, ['MG_4_5', 'MG_3_4']);
  assert.deepEqual(
    scope.classes.map((c) => c.id),
    ['c0', 'c1', 'c2'],
  );
  assert.equal(scope.home.id, 'c2');
  const other = fixedAgeScope({ ...leader, id: 9 }, classes);
  assert.deepEqual(other.ageGroups, ['MG_4_5']);
  assert.deepEqual(
    other.classes.map((c) => c.id),
    ['c1', 'c2'],
  );
  assert.equal(other.home.id, 'c1');
  // Nhóm được giao không có lớp: vào lớp mình dạy ở nhóm khác; không dạy lớp nào thì không có lớp mặc định
  assert.equal(fixedAgeScope({ ...leader, ageGroupId: 'NT' }, classes).home.id, 'c0');
  assert.equal(fixedAgeScope({ ...leader, id: 9, ageGroupId: 'NT' }, classes).home, null);
  assert.equal(fixedAgeScope({ id: 1, role: 'VICE_PRINCIPAL' }, classes), null);
  // Giáo viên: nhóm tuổi của các lớp đang dạy, mở lớp đầu tiên; chưa có lớp ⇒ giữ ô chọn
  const teacher = fixedAgeScope({ id: 7, role: 'TEACHER' }, classes);
  assert.deepEqual(teacher.ageGroups, ['MG_3_4', 'MG_4_5']);
  assert.deepEqual(
    teacher.classes.map((c) => c.id),
    ['c0', 'c2'],
  );
  assert.equal(teacher.home.id, 'c0');
  assert.equal(fixedAgeScope({ id: 99, role: 'TEACHER' }, classes), null);
  assert.equal(
    fixedAgeHomePath('/education/day-plans', scope.home, new URLSearchParams('ageGroup=MG_3_4&week=2026-09-07')),
    '/education/day-plans/c2?week=2026-09-07',
  );
});

test('EDU-98 (Tiền 29/11/2026): ô nhóm tuổi theo năm học, giữ giá trị đang chọn ngoài năm, chưa tải thì không rơi về toàn bộ danh mục', async () => {
  const { AGE_GROUPS, setAgeGroups, ageRangeOptions } = await import('@/models/education-plan/educationPlanConstants');
  const { toCatalogGroups, withSelected } = await import('@/models/education-plan/yearAgeGroups.mjs');
  const saved = [...AGE_GROUPS];
  setAgeGroups([
    { id: 'NT', name: 'Nhà trẻ', ageFromMonths: 24, ageToMonths: 36 },
    { id: 'MG_3_4', name: 'Mẫu giáo bé', ageFromMonths: 36, ageToMonths: 48 },
    { id: 'MG_4_5', name: 'Mẫu giáo nhỡ', ageFromMonths: 48, ageToMonths: 60 },
  ]);
  try {
    // BE /age-groups?schoolYearId= trả id số + mã; ô chọn dùng mã như danh mục, tên riêng của năm
    const year = toCatalogGroups([{ id: 7, code: 'MG_4_5', name: 'Lớp Nhỡ 2026', ageFromMonths: 48, ageToMonths: 60 }]);
    assert.deepEqual(
      year.map((g) => [g.id, g.databaseId]),
      [['MG_4_5', 7]],
    );
    assert.deepEqual(
      ageRangeOptions(withSelected(year)).map((g) => g.name),
      ['Lớp Nhỡ 2026'],
    );
    // Giá trị đang chọn không thuộc năm (đường dẫn cũ, nhãn học liệu cũ) vẫn có trong ô
    assert.deepEqual(
      withSelected(year, 'NT', '', null).map((g) => g.id),
      ['MG_4_5', 'NT'],
    );
    assert.deepEqual(
      withSelected(year, 'MG_4_5').map((g) => g.id),
      ['MG_4_5'],
    );
    // Đang tải: chỉ còn giá trị đang chọn
    assert.deepEqual(
      withSelected(null, 'MG_3_4').map((g) => g.id),
      ['MG_3_4'],
    );
    assert.deepEqual(withSelected(null), []);
  } finally {
    setAgeGroups(saved);
  }
});

test('EDU-14 (Tiền 30/11/2026): lớp chưa lưu lịch nhánh ⇒ tab tuần trang chủ đề/tuần có tên nhánh của mẫu tổ, tạo được tuần', async () => {
  const { adaptCalendar, seedTeamBranchTemplates } = await import('@/models/education-plan/branchCalendar.mjs');
  const { createBlocker, emptyBranchPlan, themeBranchGroups } = await import('@/models/education-plan/classPlan');
  const plan = {
    id: 'p1',
    themes: [{ id: 't1', name: 'Gia đình', start: '2026-09-07', end: '2026-09-18' }],
    breaks: [],
    branchTemplates: [{ id: 'bt1', themeId: 't1', name: 'Bé và gia đình', startDate: '2026-09-07', endDate: '2026-09-11' }],
  };
  const branch = seedTeamBranchTemplates(adaptCalendar(emptyBranchPlan({ classId: 'c2', yearPlanId: 'p1' }), plan), plan);
  assert.deepEqual(
    themeBranchGroups(plan, branch, 't1').map((g) => g.name),
    ['Bé và gia đình', ''],
  );
  const ctxs = { branchPlans: [branch], classThemePlans: [{ classId: 'c2', yearPlanId: 'p1', themeId: 't1' }], yearPlan: plan };
  assert.equal(createBlocker('week', { classId: 'c2', yearPlanId: 'p1', themeId: 't1', weekStart: '2026-09-07' }, ctxs), null);
  assert.equal(createBlocker('week', { classId: 'c2', yearPlanId: 'p1', themeId: 't1', weekStart: '2026-09-14' }, ctxs).need, 'branch');
});
