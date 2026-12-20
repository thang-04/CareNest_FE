import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { classPlanVersionPath, classTeamPlanSelection } from '../../src/models/education-plan/planVersions.mjs';
import { educationSchoolYears, previousSchoolYears } from '../../src/models/education-plan/schoolYearScope.mjs';

globalThis.window = new EventTarget();
const storage = new Map();
globalThis.localStorage = { getItem: (key) => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };

const { axiosClient } = await import('../../src/services/http/axiosClient.js');
const { educationPlanApi } = await import('../../src/services/education-plan/api/educationPlanApi.js');

const YEARS = [
  { id: 99, label: '2097 - 2098', name: '2097-2098', startDate: '2097-09-01', status: 'CLOSED' },
  { id: 5, label: '2098 - 2099', name: '2098-2099', startDate: '2098-09-01', status: 'ACTIVE' },
  { id: 2, label: '2099 - 2100', name: '2099-2100', startDate: '2099-09-01', status: 'PLANNED' },
];
const principal = { id: 'principal', role: 'PRINCIPAL', fullName: 'Hiệu trưởng thử' };
const summary = (id, schoolYearId, planLevel = 'TEAM') => ({
  id,
  schoolYearId,
  schoolYearName: YEARS.find((year) => year.id === schoolYearId)?.name,
  planLevel,
  ageGroupId: 3,
  title: `Kế hoạch ${id}`,
  status: 'REVIEW',
  permissions: { canApprove: true },
});
const response = (config, data) => ({ config, headers: {}, status: 200, data: { code: 200, data } });
const goalUrl = '/education-plans/goals';

test('API hàng chờ truyền ID và không mở chi tiết kết quả khác năm', async () => {
  const calls = [];
  axiosClient.defaults.adapter = async (config) => {
    calls.push(config);
    if (config.url === '/education-plans/config') return response(config, { schoolYears: YEARS, ageGroups: [{ id: 3, code: 'ag-3' }] });
    if (config.url.endsWith('/review-queue')) return response(config, [summary(1, 5), summary(2, 99)]);
    return response(config, summary(Number(config.url.split('/').at(-1)), 5));
  };

  assert.deepEqual((await educationPlanApi.getReviewQueue(principal, '5')).map((plan) => plan.schoolYearId), [5]);
  assert.deepEqual(calls.find((call) => call.url.endsWith('/review-queue')).params, { schoolYearId: 5 });
  assert.deepEqual(calls.filter((call) => /^\/education-plans\/goals\/\d+$/.test(call.url)).map((call) => call.url), [`${goalUrl}/1`]);
  assert.deepEqual(await educationPlanApi.getReviewQueue(principal, 2), []);
});

test('API kế hoạch ở trang quá hạn truyền cùng ID tới mọi trang và cả hai cấp', async () => {
  const calls = [];
  axiosClient.defaults.adapter = async (config) => {
    calls.push(config.params);
    const { planLevel, page } = config.params;
    return response(config, {
      items: [summary(planLevel === 'TEAM' ? 10 + page : 20 + page, 5, planLevel), summary(99, 99, planLevel)],
      totalPages: 2,
    });
  };

  const { goals } = await educationPlanApi.getAll(principal, { schoolYearId: 5 });
  assert.deepEqual(goals.map(({ id }) => id).sort(), ['10', '11', '20', '21']);
  assert.deepEqual(calls.map(({ planLevel, page }) => [planLevel, page]), [
    ['TEAM', 0], ['SCHOOL_YEAR', 0], ['TEAM', 1], ['SCHOOL_YEAR', 1],
  ]);
  assert.ok(calls.every(({ schoolYearId }) => schoolYearId === 5));
});

test('năm trước dựa theo ngày bắt đầu, dù thứ tự ID hoặc nhãn không phản ánh thời gian', () => {
  assert.deepEqual(previousSchoolYears(YEARS, '5').map(({ id }) => id), [99]);
  assert.deepEqual(previousSchoolYears(YEARS, 2).map(({ id }) => id), [5, 99]);
  assert.deepEqual(previousSchoolYears(YEARS, 'unknown'), []);
});

test('hồ sơ chờ duyệt ghim đúng bản tổ cũ cùng năm, không ghim bản cùng nhóm tuổi khác năm', () => {
  const cls = { id: 'class', ageGroupId: 'ag-3' };
  const base = { ageGroupId: cls.ageGroupId, schoolYearId: 5, planLevel: 'TEAM', status: 'APPROVED' };
  const old = { ...base, id: 'old', versionNo: 1 };
  const current = { ...base, id: 'current', versionNo: 2 };
  const prior = { ...base, id: 'prior', schoolYearId: 99, versionNo: 9 };
  const annual = { ...base, id: 'annual', planLevel: 'SCHOOL_YEAR', versionNo: 10 };
  const plans = [old, current, prior, annual];
  assert.equal(classTeamPlanSelection(plans, cls, '5', 'old').listed, old);
  for (const requested of ['prior', 'annual', null]) {
    assert.equal(classTeamPlanSelection(plans, cls, '5', requested).listed, current);
  }
  assert.equal(classTeamPlanSelection(plans, cls, 5, null).previous, old);
  assert.equal(classTeamPlanSelection(plans, cls, 2, 'old').listed, null);
});

const compileComponent = async (relativePath, imports) => {
  const source = await readFile(new URL(relativePath, import.meta.url), 'utf8');
  const isolated = source.replace(/^import '[^']+';\r?\n/gm, '').replace(/^import [\s\S]*? from '[^']+';\r?\n/gm, '');
  const { code } = await transformWithOxc(imports + `
const useYearAgeGroups = () => ({ groups: null, error: null }), withSelected = (groups) => [...(groups || [])];
` + isolated, relativePath, {
    lang: 'jsx',
    jsx: { runtime: 'classic' },
  });
  return import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
};

const hookStubs = `
import React from ${JSON.stringify(import.meta.resolve('react'))};
let cursor, instance;
export function componentState() { return { hooks: [], cleanups: [], writes: 0 }; }
export function render(component, state, props = {}) {
  cursor = 0;
  instance = state;
  return component(props);
}
export function unmount(state) { state.cleanups.forEach((cleanup) => cleanup()); }
const useMemo = (build, deps) => {
  const key = cursor++;
  const saved = instance.hooks[key];
  if (saved && deps.every((dep, i) => Object.is(dep, saved.deps[i]))) return saved.value;
  const value = build();
  instance.hooks[key] = { value, deps };
  return value;
};
const useCallback = (fn, deps) => useMemo(() => fn, deps);
const useRef = (current) => useMemo(() => ({current}), []);
const useState = (initial) => {
  const state = instance;
  const ref = useRef(typeof initial === 'function' ? initial() : initial);
  return [ref.current, (next) => { state.writes += 1; ref.current = typeof next === 'function' ? next(ref.current) : next; }];
};
const useEffect = (fn, deps) => {
  useMemo(() => { const cleanup = fn(); if (cleanup) instance.cleanups.push(cleanup); }, deps);
};
const useId = () => 'year-case';
`;

const deferred = () => {
  let resolve;
  const promise = new Promise((done) => { resolve = done; });
  return { promise, resolve };
};

const compileProvider = () => compileComponent('../../src/hooks/education-plan/useEducationPlan.jsx', hookStubs + `
import {loadClassRelease} from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/classRelease.mjs'))};
import {educationSchoolYears,sameSchoolYearId} from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/schoolYearScope.mjs'))};
const USE_MOCK=false;
const { createContext, useContext } = React;
export const state = {
  year: '2098-2099', data: { goals: [] }, getClassPlans: () => {},
  years: [{id:'2098-2099',beId:5,label:'2098 - 2099'},{id:'2097-2098',beId:99,label:'2097 - 2098'}],
  getEducationPlans: () => ({goals:[]}), getEduConfig: () => ({}),
};
export let loadCurrent;
const actor = { id:'principal', role:'PRINCIPAL', fullName:'Hiệu trưởng thử' };
const useAuth = () => ({user: actor}), useToast = () => ({success:message=>state.toast=message,error:()=>state.failed=true});
const useSchoolYear = () => ({schoolYear:state.year, schoolYears:state.years, setSchoolYear:() => {}});
const service = {
  extensionRequestedToday: async target => state.check(target),
  requestGoalExtension: async (id, body) => state.send(id, body),
  getClassDocRelease: (id) => state.readRelease(id),
  saveClassDoc: async (_, doc) => doc,
  actOnClassDoc: async (_, id) => ({id, status:'REVIEW'}),
  saveGoal: async (item) => item,
  getClassPlans: (...args) => state.getClassPlans(...args),
  getEducationPlans: (...args) => state.getEducationPlans(...args),
  getEduConfig: (...args) => state.getEduConfig(...args),
  getEduConfigCached: (...args) => state.getEduConfig(...args),
};
const useAsync = (load) => {
  loadCurrent = load;
  return {
    data: state.data, loading: false, error: null,
    setData: (apply) => { state.data = typeof apply === 'function' ? apply(state.data) : apply; },
    reload: () => { state.reloads = (state.reloads || 0) + 1; },
  };
};
const ROLES={}, ROLE_LABELS={}, AGE_GROUPS=[], EDU_STATUS={APPROVED:'APPROVED'};
const mergeGoals=(prev,next)=>next, withDefaults=(value)=>value, applyEduConfig=()=>{};
const toEduYear=(value)=>value, fromEduYear=(value)=>value;
const LoadingState=()=>null, ErrorState=()=>null;
`);

test('giữ ID BE khi bộ chọn dùng tên năm', () => {
  const a = { id: '2026-2027', beId: 42, label: '2026 - 2027' };
  const b = { id: '17', label: '2025 - 2026' };
  const invalid = { id: 'không rõ' };
  assert.deepEqual(educationSchoolYears([a, b, invalid]).map(({ id, headerId }) => [id, headerId]), [
    [42, '2026-2027'], [17, '17'],
  ]);
});

test('header giữ beId từ danh mục mà vẫn dùng khóa lựa chọn cũ', async () => {
  const app = await compileComponent('../../src/contexts/SchoolYearContext.jsx', hookStubs + `
const {createContext,useContext} = React;
const account = { id:'test' };
const useAuth=()=>({user:account});
const rows=[{id:'2026-2027',beId:42,name:'2026-2027',status:'ACTIVE'},{id:17,name:'2025-2026',status:'CLOSED'}];
const getSchoolYears=async()=>rows;
const readPickedSchoolYear=()=>null, savePickedSchoolYear=()=>{}, DB_CHANGED_EVENT='storage-change';
const lockedYearOf=()=>null, preparingYearOf=()=>null;
`);
  const instance = app.componentState();
  app.render(app.SchoolYearProvider, instance);
  await Promise.resolve();
  const { props: { value } } = app.render(app.SchoolYearProvider, instance);
  assert.equal(value.schoolYear, '2026-2027');
  assert.equal(value.schoolYears[0].beId, 42);
  assert.equal(value.schoolYears[1].id, 17);
});

test('provider dùng cùng ID cho kế hoạch và lớp, bỏ truy vấn theo năm ở trang dùng chung hoặc lúc thiếu năm hợp lệ', async () => {
  const app = await compileProvider();
  const instance = app.componentState();
  const calls = [];
  app.state.getEducationPlans = async (_user, filter) => (calls.push(['plans', filter.schoolYearId]), { goals: [] });
  app.state.getClassPlans = async (id) => (calls.push(['classes', id]), {});
  app.state.getEduConfig = async () => (calls.push(['config']), { ready: true });
  const render = (props = {}) => app.render(app.EducationPlanProvider, instance, props).props.value;
  for (const [picked, id] of [['2098-2099', 5], ['2097-2098', 99]]) {
    app.state.year = picked;
    assert.equal(render().schoolYearId, id);
    await app.loadCurrent();
    assert.deepEqual(calls.splice(0), [['plans', id], ['classes', id], ['config']]);
  }
  assert.equal(render({ yearScoped: false }).schoolYearId, null);
  assert.deepEqual((await app.loadCurrent()).eduConfig, { ready: true });
  assert.deepEqual(calls.splice(0), [['config']]);
  app.state.year = '2100-2101';
  assert.equal(render().schoolYearId, null);
  await app.loadCurrent();
  assert.deepEqual(calls.splice(0), [['config']]);
});

test('hai trang dùng chung tắt truy vấn theo năm tại layout', async () => {
  const app = await compileComponent('../../src/components/education-plan/EducationPlanLayout.jsx', hookStubs + `
export const route = { path: '' };
const Outlet='outlet', EducationPlanProvider='provider';
const useMatch = (path) => path === route.path;
const useSearchParams = () => [new URLSearchParams()];
const document = new EventTarget(), window = new EventTarget();
class ResizeObserver {
  observe() {}
  unobserve() {}
  disconnect() {}
}
`);
  for (const path of ['/education/settings', '/education/curriculum-sources', '/education/resources', '/education/plan-reviews']) {
    app.route.path = path;
    const provider = app.render(app.default, app.componentState());
    assert.equal(provider.props.yearScoped, !/settings|curriculum-sources/.test(path), path);
    assert.equal(provider.props.reviewView, path === '/education/plan-reviews', path);
  }
});

test('liên kết trong gói giữ phiên bản tổ cũ, truy vấn học kỳ và vị trí mở', () => {
  assert.equal(classPlanVersionPath('/education/theme-plans/c1?hk=2', 'old'), '/education/theme-plans/c1?hk=2&plan=old');
  assert.equal(classPlanVersionPath('/education/class/c1/weeks/2098-10-12#cov-day-0', 'old'), '/education/class/c1/weeks/2098-10-12?plan=old#cov-day-0');
  assert.equal(classPlanVersionPath('/education/class/c1/themes/t1?plan=other', 'old'), '/education/class/c1/themes/t1?plan=old');
});

test('lưu và gửi chỉ nạp hồ sơ lớp một lần mỗi thao tác, lỗi đọc không làm mất kết quả ghi', async () => {
  const app = await compileProvider();
  Object.assign(app.state, { year: '2098-2099', reloads: 0, data: { goals: [] } });
  const instance = app.componentState();
  const provider = () => app.render(app.EducationPlanProvider, instance).props.value;
  let reads = 0;
  app.state.getClassPlans = async () => ({ dayPlans: [{ id: 'day', version: ++reads }] });
  await provider().saveClassDoc('day', { id: 'day' });
  await provider().actOnClassDoc('semester', 'sem', { action: 'submit' });
  assert.equal(reads, 2);
  assert.equal(app.state.data.dayPlans[0].version, 2);
  assert.equal(app.state.reloads ?? 0, 0);
  app.state.getClassPlans = async () => { throw new Error('offline'); };
  assert.equal((await provider().saveClassDoc('day', { id: 'day' })).id, 'day');
  assert.equal(app.state.reloads, 1);
});

test('duyệt trung gian và trả lại cập nhật tại chỗ, ban hành nạp cả dữ liệu liên quan', async () => {
  const app = await compileProvider();
  Object.assign(app.state, { year: '2098-2099', reloads: 0, data: { goals: [] } });
  const instance = app.componentState();
  const provider = () => app.render(app.EducationPlanProvider, instance).props.value;
  for (const [action, status] of [['approve', 'REVIEW'], ['reject', 'DRAFT']]) {
    await provider().saveGoal({ id: 'p', status }, { action });
    assert.equal(app.state.data.goals[0].status, status);
  }
  assert.equal(app.state.reloads ?? 0, 0);
  for (const action of ['approve', 'publish']) {
    await provider().saveGoal({ id: 'p', status: 'APPROVED' }, { action });
  }
  assert.equal(app.state.reloads, 2);
});

test('phản hồi hồ sơ lớp đang tải của lần chọn A cũ không ghi đè khi chọn A → B → A', async () => {
  const app = await compileProvider();
  const instance = app.componentState();
  const provider = () => app.render(app.EducationPlanProvider, instance).props.value;
  const stale = deferred();
  app.state.getClassPlans = () => stale.promise;
  const pending = provider().refreshClassDocs();

  app.state.year = '2097-2098';
  app.state.getClassPlans = async () => ({ classes: [{ id: 'class-B' }] });
  await provider().refreshClassDocs();
  assert.deepEqual(app.state.data.classes, [{ id: 'class-B' }]);

  app.state.year = '2098-2099';
  app.state.getClassPlans = async () => ({ classes: [{ id: 'class-A-latest' }] });
  await provider().refreshClassDocs();
  stale.resolve({ classes: [{ id: 'class-A-old' }] });
  await pending;
  assert.deepEqual(app.state.data.classes, [{ id: 'class-A-latest' }]);
});

const descendants = (node) =>
  React.isValidElement(node) ? [node, ...React.Children.toArray(node.props.children).flatMap(descendants)] : [];

test('kho học liệu tải theo năm trên header trước khi chọn chủ đề và đặt lại bộ lọc khi chuyển năm', async () => {
  const app = await compileComponent('../../src/pages/education-plan/ResourceLibraryPage.jsx', hookStubs + `
import {sameSchoolYearId} from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/schoolYearScope.mjs'))};
export const state={schoolYearId:42,user:{id:'teacher'},requests:[]};
const useEducationPlan=()=>state, ageRangeOptions=()=>[];
const api={list:(_user,query)=>state.requests.push(query)};
const useAsync=(load,_deps,options)=>{if(options.enabled) load(); return {data:null};};
const PageHead='header', FilterSelect='select', FilterText='filter-text', SearchSubmit='search-box', FilterChips='div', Card='section', EmptyState='div';
const AGE_GROUPS=[{id:'MG_4_5',name:'Mẫu giáo 4-5 tuổi'},{id:'MG_3_4',name:'Mẫu giáo 3-4 tuổi'}];
const fixedAgeScope=(u,cl)=>u.fixedGroups?{ageGroups:u.fixedGroups,classes:[],home:null}:u.role==='TEAM_LEADER'?{ageGroups:[u.ageGroupId],classes:cl.filter(c=>c.ageGroupId===u.ageGroupId),home:null}:null;
`);
  const render = () => {
    const wrapper = app.render(app.default, app.componentState());
    return [wrapper.key, app.render(wrapper.type, app.componentState(), wrapper.props)];
  };
  const [firstKey] = render();
  assert.equal(app.state.requests[0].schoolYearId, 42);
  assert.equal(app.state.requests[0].teachThemeName, undefined);
  app.state.schoolYearId = 17;
  const [secondKey] = render();
  assert.notEqual(secondKey, firstKey);
  assert.equal(app.state.requests[1].schoolYearId, 17);
  app.state.schoolYearId = null;
  render();
  assert.equal(app.state.requests.length, 2);

  // EDU-98 ngoại lệ Tổ trưởng: nhóm tuổi cố định theo nhóm được giao, không có ô chọn
  app.state.schoolYearId = 42;
  app.state.user = { id: 'leader', role: 'TEAM_LEADER', ageGroupId: 'MG_4_5' };
  const [, page] = render();
  assert.equal(app.state.requests.at(-1).ageGroupId, 'MG_4_5');
  const nodes = descendants(page);
  assert.ok(nodes.some((n) => n.type === 'filter-text' && n.props.label === 'Nhóm tuổi'));
  assert.ok(!nodes.some((n) => n.type === 'select' && n.props.label === 'Nhóm tuổi'));

  // Giáo viên dạy lớp của hai nhóm tuổi: khóa hẳn, hiện cả hai nhóm, không gửi bộ lọc nhóm
  app.state.user = { id: 'teacher', role: 'TEACHER', fixedGroups: ['MG_3_4', 'MG_4_5'] };
  const multi = descendants(render()[1]);
  assert.equal(app.state.requests.at(-1).ageGroupId, null);
  assert.ok(multi.some((n) => n.type === 'filter-text' && n.props.value === 'Mẫu giáo 3-4 tuổi, Mẫu giáo 4-5 tuổi'));
  assert.ok(!multi.some((n) => n.type === 'select' && n.props.label === 'Nhóm tuổi'));
});

test('EDU-112: gửi thiếu giữ nguyên tuần, chỉ chọn liên kết lỗi mới mở hoạt động', async () => {
  const app = await compileComponent('../../src/pages/education-plan/DayPlansPage.jsx', hookStubs + `
    import { yearWeeks, firstMissingActivity } from '@/models/education-plan/classPlan';
    const EDU_ERROR_CODE = { DAY_PLAN_SECTION_EMPTY: 7390 };
    export const plan = { id: 'p', themes: [{ id: 't', start: '2026-12-28', end: '2027-01-15' }] };
    export const state = { params: new URLSearchParams('plan=p') };
    const useParams = () => ({ classId: 'c' }), useSearchParams = () => [state.params];
    const useNavigate = () => ({ search }) => { state.params = new URLSearchParams(search); };
    const useEducationPlan = () => ({}), useClassPlanContext = () => ({ cls: {}, yearPlan: plan });
    const WeekPlanInner = 'week', todayIso = () => '2026-12-28';
  `);
  const parent = app.componentState();
  const page = () => app.render(app.default, parent);
  const detail = () => {
    const node = page();
    return app.render(node.type, app.componentState(), node.props).props;
  };
  const error = { errorCode: 7390, details: { details: [{ date: '2027-01-06', section: 'goc' }] } };
  assert.equal(page().props.reportIssue(error, app.plan, 't', { openActivity: true }), true);
  assert.equal(app.state.params.get('plan'), 'p');
  assert.equal(detail().weekStart, '2027-01-04');
  assert.deepEqual(detail().focusTarget, { weekStart: '2027-01-04', index: 2, section: 'goc' });
  detail().onFocused();
  assert.equal(detail().focusTarget, null);
  assert.equal(detail().submissionIssue, error);
  // Gửi ở trang chi tiết luôn giữ nguyên tuần và tab, cả khi không có thay đổi chưa lưu.
  app.state.params.set('tab', 'week');
  assert.equal(detail().onSubmissionIssue(error), false);
  assert.equal(detail().focusTarget, null);
  assert.equal(app.state.params.get('tab'), 'week');
  const earlier = { errorCode: 7390, details: { details: [{ date: '2026-12-28', section: 'hoc' }] } };
  assert.equal(detail().onSubmissionIssue(earlier), false);
  assert.equal(detail().weekStart, '2027-01-04');
  assert.equal(detail().focusTarget, null);
  assert.equal(detail().submissionIssue, earlier);
  assert.equal(app.state.params.get('tab'), 'week');
  assert.equal(detail().onSubmissionIssue(earlier, { openActivity: true }), true);
  assert.equal(app.state.params.has('tab'), false);
  assert.equal(detail().weekStart, '2026-12-28');
  assert.deepEqual(detail().focusTarget, { weekStart: '2026-12-28', index: 0, section: 'hoc' });
  assert.equal(detail().onSubmissionIssue({ errorCode: 409 }), false);
  assert.equal(detail().focusTarget, null);
  detail().onSubmissionIssue(null);
  assert.equal(detail().submissionIssue, null);
});

test('EDU-109: chỉ mở hạn từ chi tiết được bỏ lý do, luôn cần hạn mới', async () => {
  const app = await compileComponent('../../src/components/education-plan/DeadlineWidgets.jsx', hookStubs + `
    const Button='button', Modal='dialog', Field='field', DateInput='date-input';
    const todayIso=()=> '2026-12-19', addDays=(date,n)=>n>0?'2026-12-20':'2026-12-30';
    const isIsoDate=(date)=>!!date, formatDate=(date)=>date;
  `);
  const sent = [];
  const action = app.componentState();
  const renderAction = () => app.render(app.ExtendDeadlineAction, action, {
    canExtend: true, extensionBefore: '2026-12-31', onExtend: (input) => sent.push(input),
  });
  descendants(renderAction()).find((node) => node.type === 'button').props.onClick();
  const detail = descendants(renderAction()).find((node) => node.type === app.ExtendDeadlineModal);
  for (const props of [{ extensionBefore: '2026-12-31', onConfirm: (input) => sent.push(input) }, detail.props]) {
    const state = app.componentState();
    const render = () => app.render(app.ExtendDeadlineModal, state, props);
    const field = () => descendants(render()).find((node) => node.props.htmlFor === 'extend-note').props;
    const submit = () => descendants(render().props.footer).find((node) => node.props.className === 'btn btn--primary').props.onClick();
    const before = sent.length;
    await submit();
    assert.equal(sent.length, before);
    descendants(render()).find((node) => node.type === 'date-input').props.onChange('2026-12-22');
    await submit();
    if (props === detail.props) {
      assert.equal(field().required, false);
      assert.equal(field().error, undefined);
      assert.deepEqual(sent.at(-1), { note: '', deadline: '2026-12-22', fromDetail: true });
    } else {
      assert.equal(sent.length, before);
      assert.equal(field().required, true);
      assert.equal(field().error, 'Vui lòng ghi lý do');
      field().children.props.onChange({ target: { value: '  Bổ sung  ' } });
      await submit();
      assert.deepEqual(sent.at(-1), { note: 'Bổ sung', deadline: '2026-12-22' });
    }
  }
});

test('R-01 mở hạn hàng loạt giữ đúng đích khi đổi năm và không ghi kết quả vào năm mới', async () => {
  const app = await compileComponent('../../src/pages/education-plan/OverduePlansPage.jsx', hookStubs + `
import { clickableRowProps } from ${JSON.stringify(import.meta.resolve('../../src/utils/clickableRow.js'))};
const useNavigate=()=>to=>state.destination=to;
import { earliestExtensionBefore, overdueRows, filterOverdue, OVERDUE_DEADLINE_LABEL, OVERDUE_KIND_LABEL } from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/overdue.mjs'))};
export const state = {schoolYearId:5, user:{id:'principal'}, goals:[], classes:[], semesterPackages:[], themeDossiers:[], loading:false};
const useEducationPlan=()=>state, useGoalDetails=()=>{}, usePolling=()=>{};
const useSearchParams=()=>[new URLSearchParams(), ()=>{}];
const useAsync=()=>{ const items=overdueRows({yearPlans:state.goals,today:'2098-10-19'}); return {data:{rows:{items,totalElements:items.length},overdueCount:items.length,extendedCount:0,semesters:[]},reload:state.reload}; };
const todayIso=()=> '2098-10-19';
const ageRangeOptions=()=>[], sameAgeRange=(a,b)=>a===b, planRoute=()=>'/education/goals';
const Button='button', SelectField='select', RowMenu='row-menu', Unlock='i', Card='section', PageHead='header', FilterMore='aside';
const EduStatusBadge='span', YearPlanStatusBadge='span', EmptyState='p', ErrorState='p', LoadingState='p';
const ExtendDeadlineModal='test-modal', fmtDate=(x)=>x, fmtDateTime=fmtDate;
const Pagination='nav', paginate=(items,page,size)=>items.slice((page-1)*size,page*size);
`);
  const first = deferred();
  const attempted = [];
  app.state.unlockGoal = async (id) => { attempted.push(id); return attempted.length === 1 ? first.promise : false; };
  app.state.reloads = 0;
  app.state.reload = () => app.state.reloads++;
  const overdue = (id) => ({ id, title:id, timeLock:{ canUnlock:true, deadline:'2098-10-10' }, status:'DRAFT' });
  app.state.goals = [overdue('A-1'), overdue('A-2')];
  const wrapper = () => app.render(app.default, app.componentState());
  const scopedA = wrapper();
  const stateA = app.componentState();
  const renderA = () => app.render(scopedA.type, stateA, scopedA.props);
  const menu = descendants(renderA()).filter((node) => node.type === 'row-menu')[1];
  assert.deepEqual(menu.props.items.map((item) => item.label), ['Mở hạn']);
  const row = descendants(renderA()).filter((n) => n.type === 'tr' && n.props.onClick)[1];
  const currentTarget = { contains: (node) => !node.portal, closest: () => null };
  for (const cell of ['.cell--actions', '[data-select-row]']) {
    row.props.onClick({ currentTarget, target: { closest: (selector) => selector.includes(cell) } });
  }
  row.props.onClick({ currentTarget, target: { portal: true } });
  assert.equal(app.state.destination, undefined);
  row.props.onClick({ currentTarget, target: currentTarget });
  assert.equal(app.state.destination, '/education/goals/A-2?overdue=1');
  menu.props.items[0].onClick();
  const single = descendants(renderA()).find((node) => node.type === 'test-modal');
  assert.match(single.props.title, /A-2/);
  single.props.onClose();
  descendants(renderA()).find((node) => node.type === 'input' && node.props.type === 'checkbox').props.onChange();
  descendants(renderA()).find((node) => node.props['data-testid'] === 'overdue-plans-extend-selected').props.onClick();
  const modal = descendants(renderA()).find((node) => node.type === 'test-modal');
  const pending = modal.props.onConfirm({ note:'Gia hạn', deadline:'2098-10-21' });
  assert.deepEqual(attempted, ['A-1']);

  app.unmount(stateA);
  app.state.schoolYearId = 99;
  app.state.goals = [overdue('B-1')];
  const scopedB = wrapper();
  const stateB = app.componentState();
  const renderB = () => app.render(scopedB.type, stateB, scopedB.props);
  assert.notEqual(scopedA.key, scopedB.key);
  renderB();
  const writesWhenSwitched = stateA.writes;
  first.resolve(false);
  await pending;

  assert.deepEqual(attempted, ['A-1', 'A-2']);
  assert.equal(stateA.writes, writesWhenSwitched);
  const next = descendants(renderB());
  next.find((n) => n.props.id?.endsWith('-deadline-status')).props.onChange({ target: { value: 'extended' } });
  const extended = descendants(renderB());
  assert.ok(!extended.some((n) => n.type === 'row-menu' || n.props.className === 'cell--actions'));
  const extendedRow = extended.find((n) => n.type === 'tr' && n.props.onKeyDown);
  for (const key of ['Enter', ' ']) {
    app.state.destination = null;
    extendedRow.props.onKeyDown({ key, currentTarget, target: currentTarget, preventDefault() {} });
    assert.equal(app.state.destination, '/education/goals/B-1?overdue=1');
  }
  assert.ok(next.every((node) => node.type !== 'test-modal'));
  assert.ok(next.filter((node) => node.type === 'input' && node.props.type === 'checkbox').every((node) => !node.props.checked));
  assert.ok(next.some((node) => React.Children.toArray(node.props.children).includes('B-1')));
  assert.equal(app.state.reloads, 0);
});

const compileClassDocList = () => compileComponent('../../src/pages/education-plan/ClassDocListPage.jsx', hookStubs + `
import {canDiscardRevision,discardRevisionMessage} from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/classDocSummary.mjs'))};
const RowMenu='row-menu', Trash2='trash';
import {DEFAULT_VERSION_VIEW, OLD_FETCH_SIZE, VERSION_VIEW, VERSION_VIEW_OPTIONS, currentOnlyOf, pageSlice, workingVersionOf} from ${JSON.stringify(import.meta.resolve('../../src/models/education-plan/versionView.mjs'))};
export const state={schoolYearId:42,requests:[],user:{id:'leader',role:'TEAM_LEADER',ageGroupId:'MG_4_5'},
  classes:[{id:'c1',ageGroupId:'MG_4_5',name:'4A'},{id:'c2',ageGroupId:'MG_3_4',name:'3A'}]};
const useEducationPlan=()=>state, useNavigate=()=>(path)=>{state.path=path;}, clearDocEditing=()=>{};
const sameAgeRange=(a,b)=>String(a)===String(b), ageRangeOptions=()=>[];
const AGE_GROUPS=[{id:'MG_4_5',name:'Mẫu giáo 4-5 tuổi'}];
const fixedAgeScope=(u,cl)=>u.role==='TEAM_LEADER'?{ageGroups:[u.ageGroupId],classes:cl.filter(c=>c.ageGroupId===u.ageGroupId),home:null}:null;
const getClassDocSummaries=(_y,_u,query)=>{
  state.requests.push(query);
  const items=(state.docs || []).filter(d=>!query.currentOnly || !d.superseded);
  return {items, totalElements:items.length};
};
const useAsync=(load,_deps,options)=>({data:options.enabled ? load() : null, reload:()=>state.reloads++});
const PageHead='header', FilterSelect='select', FilterText='filter-text', Card='section', EmptyState='div', LoadingState='div',
  ErrorState='div', Pagination='div', Checkbox='input', DataTable='table', Link='a', EduStatusBadge='span', DeadlineBadge='span', fmtDate=(d)=>d;
`);

test('danh sách hồ sơ lớp: tổ trưởng không chọn nhóm tuổi, chỉ lấy lớp của nhóm được giao (EDU-98 ngoại lệ Tổ trưởng)', async () => {
  const app = await compileClassDocList();
  const nodes = descendants(app.render(app.default, app.componentState(), { kind: 'semester' }));
  assert.deepEqual(app.state.requests.at(-1).classIds, ['c1']);
  assert.ok(nodes.some((n) => n.type === 'filter-text' && n.props.label === 'Nhóm tuổi' && n.props.value === 'Mẫu giáo 4-5 tuổi'));
  assert.ok(!nodes.some((n) => n.type === 'select' && n.props.label === 'Nhóm tuổi'));
  const classSelect = nodes.find((n) => n.type === 'select' && n.props.label === 'Lớp');
  assert.deepEqual(classSelect.props.options.map((o) => o.value), ['', 'c1']);

  app.state.user = { id: 'vp', role: 'VICE_PRINCIPAL' };
  const vpNodes = descendants(app.render(app.default, app.componentState(), { kind: 'semester' }));
  assert.ok(vpNodes.some((n) => n.type === 'select' && n.props.label === 'Nhóm tuổi'));
  assert.deepEqual(app.state.requests.at(-1).classIds, []);
});

test('EDU-112: mở dòng V1 mang mã bản ban hành, dòng V2 vẫn mở bản nháp', async () => {
  for (const kind of ['semester', 'dossier']) {
    const app = await compileClassDocList();
    app.state.docs = [{ id:'doc', classId:'c1', themeId:'10', semesterNo:1, yearPlanId:'2', status:'DRAFT', releases:[{id:11,version:1}] }];
    const nodes = descendants(app.render(app.default, app.componentState(), { kind }));
    const { rows, onRowClick } = nodes.find(n=>n.type==='table').props;
    const url = kind === 'semester' ? '/education/theme-plans/c1?hk=1&plan=2' : '/education/day-plans/c1?theme=10&plan=2';
    onRowClick(rows.find(row=>row.release));
    assert.equal(app.state.path, url + '&release=11');
    onRowClick(rows.find(row=>!row.release));
    assert.equal(app.state.path, url);
  }
});

test('EDU-112: phân biệt hai gói V1 cùng học kỳ theo phiên bản tổ nguồn và lọc bản cũ', async () => {
  const app = await compileClassDocList();
  app.state.classes[0].name = 'Lớp Chồi 1';
  const base = { classId:'c1', semesterNo:1, themeIds:[1,2], status:'APPROVED', yearPlanVersion:2 };
  app.state.docs = [
    { ...base, id:'old', yearPlanVersion:1, superseded:true, status:'DRAFT' },
    { ...base, id:'new', releases:[{id:1, version:1}] },
    { ...base, id:'second', semesterNo:2, releases:[{id:2, version:1},{id:3, version:2}] },
  ];
  const state = app.componentState();
  const render = (kind='semester') => descendants(app.render(app.default, state, { kind }));
  const labels = (nodes) => {
    const { rows, columns } = nodes.find(n=>n.type==='table').props;
    return rows.map(d=>renderToStaticMarkup(columns[0].render(d)).replaceAll('</div><div>', '\n').replace(/<[^>]+>/g, ''));
  };
  const nodes = render();
  const filter = nodes.find(n=>n.props.label==='Phiên bản');
  assert.equal(filter.props.value, 'current');
  assert.equal(labels(nodes).length, 2);
  assert.match(labels(nodes)[0], /KHT phiên bản 2 · KHCD phiên bản 1$/);
  filter.props.onChange('all');
  const all = labels(render());
  assert.equal(all.length, 4);
  assert.doesNotMatch(all.join(" "), /Hiện hành|Bản cũ/);
  assert.match(all[0], /KHT phiên bản 1 · KHCD phiên bản 1$/);
  assert.match(all[2], /KHT phiên bản 2 · KHCD phiên bản 2$/);
  assert.match(all[3], /KHT phiên bản 2 · KHCD phiên bản 1$/);
  filter.props.onChange('old');
  assert.deepEqual(labels(render()), [all[0], all[3]]);
  app.state.docs = [{
    ...base, id:'ds', superseded:true, yearPlanVersion:7, semesterVersion:3,
    releases:[{ id:11, version:1, semesterVersion:1 }, { id:12, version:2, semesterVersion:2 }],
  }];
  const daily = labels(render('dossier'));
  assert.match(daily[0], /KHCD phiên bản 2 · KH ngày phiên bản 2$/);
  assert.match(daily[1], /KHCD phiên bản 1 · KH ngày phiên bản 1$/);
  assert.doesNotMatch(daily.join(' '), /Bản cũ|Hiện hành|Nháp/);
  app.state.docs[0].status = 'DRAFT';
  assert.match(labels(render('dossier'))[0], /KHCD phiên bản 3 · KH ngày phiên bản 3$/);
  app.state.docs[0].semesterVersion = 1;
  assert.match(labels(render('dossier'))[0], /KHCD phiên bản 1 · KH ngày phiên bản 3$/);
  delete app.state.docs[0].semesterVersion;
  assert.match(labels(render('dossier'))[0], /Chưa xác định được KHCD · KH ngày phiên bản 3$/);
});

test('EDU-109: kiểm tra trước khi mở hộp, đã gửi thì báo ngay, lỗi không tự gửi', async () => {
  const provider = await compileProvider();
  const { requestExtension } = provider.render(provider.EducationPlanProvider, provider.componentState(), {}).props.value;
  const ui = await compileComponent('../../src/components/education-plan/DeadlineWidgets.jsx', hookStubs + `
const Button='button', Modal='dialog', TextAreaField='textarea';
`);
  const state = ui.componentState();
  const target = { id: '41' };
  let sent = 0;
  provider.state.check = doc => { assert.equal(doc, target); return true; };
  provider.state.send = () => { sent++; return { result:'SENT' }; };
  const render = () => descendants(ui.render(ui.RequestExtensionAction, state, {
    title: 'Đề nghị mở hạn', onRequest: (note, options) => requestExtension(target, note, options),
  }));
  const click = () => render().find(n => n.type === 'button').props.onClick();
  const modal = () => render().find(n => n.type === 'dialog');
  await click();
  assert.equal(modal(), undefined);
  assert.match(provider.state.toast, /Hôm nay đã gửi đề nghị/);
  provider.state.check = () => { throw Error('Mất mạng'); };
  await click();
  assert.equal(provider.state.failed, true);
  assert.equal(modal(), undefined);
  provider.state.check = () => false;
  await click();
  assert.ok(modal());
  assert.equal(sent, 0);
  await descendants(modal().props.footer).find(n => n.props.children === 'Gửi đề nghị').props.onClick();
  assert.equal(sent, 1);
  assert.equal(modal(), undefined);
});

test('EDU-116: menu xóa chỉ trên bản điều chỉnh, xác nhận đúng gốc và nạp lại danh sách', async () => {
  const app = await compileClassDocList();
  for (const kind of ['semester', 'dossier']) {
    const calls = [];
    app.state.reloads = 0;
    app.state.actOnClassDoc = async (...args) => calls.push(args);
    const doc = { id: kind + '_1', classId: 'c1', semesterNo: 2, themeName: 'Gia đình',
      status: 'DRAFT', canDiscardRevision: true, version: 8, releases: [{ id: 4, version: 1 }] };
    app.state.docs = [doc];
    const table = () => descendants(app.render(app.default, app.componentState(), { kind })).find(n => n.type === 'table').props;
    const { rows, columns } = table();
    const actions = columns.find(c => c.key === 'actions');
    assert.equal(actions.render(rows[1]), null);
    const item = actions.render(rows[0]).props.items[0];
    assert.equal(item.danger, true);
    assert.match(item.confirm.title, kind === 'semester' ? /Học kỳ 2/ : /Gia đình/);
    assert.equal(calls.length, 0);
    await item.onClick();
    assert.deepEqual(calls, [[kind, doc.id, { action: 'discard_revision' }, app.state.user, { version: 8 }]]);
    assert.equal(app.state.reloads, 1);
    doc.canDiscardRevision = false;
    assert.ok(!table().columns.some(c => c.key === 'actions'));
  }
});

test('EDU-116: chỉ bỏ bản soạn tạm và thoát chỉnh sửa sau khi xóa thành công', async () => {
  const app = await compileComponent('../../src/components/education-plan/DiscardRevisionButton.jsx', hookStubs + `
    const Button='button', ConfirmationModal='confirm', Trash2='trash', discardRevisionMessage='Xác nhận';
  `);
  for (const name of ['học kỳ 1', 'kế hoạch giáo dục ngày "Gia đình"']) {
    const calls = [];
    const state = app.componentState();
    let success = false;
    const props = { name, saver: { saving: false, discardBackup: () => calls.push('drop') },
      act: async (action) => { calls.push(action); return success; }, onDiscarded: () => calls.push('exit') };
    const render = () => app.render(app.DiscardRevisionButton, state, props).props.children;
    assert.equal(render()[1].props.open, false);
    render()[0].props.onClick();
    const modal = render()[1].props;
    assert.equal(modal.open, true);
    assert.ok(modal.title.includes(name));
    modal.onClose();
    assert.deepEqual(calls, []);
    for (success of [false, true]) {
      render()[0].props.onClick();
      await render()[1].props.onConfirm();
      assert.equal(render()[1].props.open, false);
      assert.deepEqual(calls.splice(0), success ? ['discard_revision', 'drop', 'exit'] : ['discard_revision']);
    }
    props.saver.saving = true;
    assert.equal(render()[0].props.disabled, true);
  }
});

test('EDU-82/83: thêm học liệu chỉ báo một lần sau khi gắn thành công, đếm theo phản hồi của kho', async () => {
  const app = await compileComponent('../../src/components/education-plan/DayResources.jsx', hookStubs + `
    export const messages = [], api = { list: async () => [] };
    const useEducationPlan = () => ({ toast: (text) => messages.push(text) });
    const FileImage='file', Link2='link', Eye='eye', Plus='plus', Button='button',
      ResourcePickerModal='picker', ConfirmationModal='confirm', MAX_PER_SECTION=20;
    const sectionKey=(date,key)=>date+'#'+key, resourcesOf=()=>[];
  `);
  const state = app.componentState();
  const props = { enabled: true, editable: true, user: {}, docKey: 'day', date: '2026-12-21',
    children: (actions) => actions({ key: 'goc', label: 'Hoạt động góc' }) };
  const render = () => descendants(app.render(app.DayResources, state, props));
  const picker = () => render().find((node) => node.type === 'picker').props;
  const open = () => render().find((node) => node.props['aria-label']?.startsWith('Thêm học liệu')).props.onClick();
  render();
  await Promise.resolve();
  open();
  picker().onClose();
  assert.deepEqual(app.messages, []);
  open();
  const upload = deferred();
  app.api.upload = () => upload.promise;
  const pending = picker().onUpload({}, 'Tranh');
  assert.deepEqual(app.messages, []);
  upload.resolve({ id: 1 });
  assert.equal(await pending, true);
  assert.deepEqual(app.messages.splice(0), ['Đã thêm học liệu thành công']);
  app.api.addLink = async () => ({ id: 2 });
  assert.equal(await picker().onAddLink({ url: 'https://example.org' }), true);
  assert.deepEqual(app.messages.splice(0), ['Đã thêm học liệu thành công']);
  app.api.attach = async () => [{ id: 3 }];
  assert.equal(await picker().onAttach([3]), true);
  assert.deepEqual(app.messages.splice(0), ['Đã thêm học liệu thành công']);
  app.api.attach = async () => [{ id: 4 }, { id: 5 }];
  assert.equal(await picker().onAttach([4, 5, 5]), true);
  assert.deepEqual(app.messages.splice(0), ['Đã thêm 2 học liệu thành công']);
  app.api.attach = async () => { throw new Error('Không thể gắn'); };
  assert.equal(await picker().onAttach([6]), false);
  assert.equal(picker().error, 'Không thể gắn');
  assert.deepEqual(app.messages, []);
});


test('EDU-112: lưu V2, mở lại V1, quay về V2 và lưu tiếp không đổi V1', async () => {
  const app = await compileProvider();
  const instance = app.componentState();
  const scope = { classId: '6', yearPlanId: '2' };
  const pkg = { ...scope, id: 'sp', kind: 'semester', themeIds: ['10'], status: 'DRAFT', releases: [{ id: 11, version: 1 }] };
  const theme = { ...scope, id: 'tp_6_10', themeId: '10', rows: { a: 'gốc' }, permissions: { canEdit: true } };
  app.state.data = { goals: [], classThemePlans: [theme], semesterPackages: [pkg] };
  app.state.getClassPlans = async () => structuredClone(app.state.data);
  const provider = (options = {}) => app.render(app.EducationPlanProvider, instance, { classId: '6', ...options });
  const live = () => provider().props.value;
  for (const a of ['lần một', 'lần hai']) {
    await live().saveClassDoc('theme', { ...live().classThemePlans[0], rows: { a } });
    const page = provider({ releaseId: '11', releaseKind: 'semester', releasePlanId: '2' });
    const working = app.state.data;
    const read = deferred();
    app.state.readRelease = (id) => {
      assert.equal(id, 11);
      return read.promise;
    };
    const view = app.componentState();
    // Mô phỏng dữ liệu riêng của useAsync trong trang phiên bản.
    app.state.data = null;
    try {
      const pending = app.render(page.type, view, page.props);
      assert.equal(pending.type.name, 'LoadingState');
      const loaded = app.loadCurrent();
      read.resolve({ id: 11, members: [
        { kind: 'semester', docKey: 'sp' },
        { kind: 'theme', docKey: theme.id, content: { rows: { a: 'gốc' } } },
      ] });
      app.state.data = await loaded;
      const issued = app.render(page.type, view, page.props).props.value;
      assert.equal(issued.classThemePlans[0].rows.a, 'gốc');
      assert.equal(issued.classThemePlans[0].permissions.canEdit, false);
      assert.equal(issued.semesterPackages[0].releaseVersion, 1);
    } finally {
      app.state.data = working;
      delete app.state.readRelease;
    }
    assert.equal(live().classThemePlans[0].rows.a, a);
    assert.equal(live().classThemePlans[0].permissions.canEdit, true);
  }
});
