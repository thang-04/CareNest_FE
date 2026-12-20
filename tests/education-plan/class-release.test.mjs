import test from 'node:test';
import assert from 'node:assert/strict';
import { loadClassRelease } from '../../src/models/education-plan/classRelease.mjs';
import { classPlanVersionPath } from '../../src/models/education-plan/planVersions.mjs';

const scope = { classId: '6', yearPlanId: '2' };
const start = '2026-12-21';
const selection = { classId: '6', planId: '2', kind: 'semester', releaseId: '11' };
const old = { id: 11, version: 1, releasedAt: '2026-12-01T00:00:00Z' };
const day = { id: 13, version: 1, releasedAt: '2026-12-10T00:00:00Z' };
const draft = { ...scope, status: 'DRAFT', permissions: { canEdit: true, canExport: true }, canRevise: true, history: ['V2'] };
function fixture() {
  const data = {
    semesterPackages: [{ ...draft, kind: 'semester', id: 'sp', semesterNo: 1, themeIds: ['10', '20'], releases: [old] }],
    themeDossiers: [{ ...draft, kind: 'dossier', id: 'ds', themeId: '10', releases: [day] }],
    classThemePlans: [{ ...draft, id: 'tp_6_10', rows: { a: 'V2' }, envOut: 'V2' }],
    weekPlans: [{ ...draft, id: 'wp', weekStart: start, aims: 'V2', grid: { hoc: 'V2' } }],
    dayPlans: [{ ...draft, id: 'dd', weekStart: start, days: ['V2'], isDayAuthor: true }],
    branchPlans: [{ names: { [start]: 'V2' } }],
  };
  const snapshots = {
    11: {
      id: 11,
      members: [
        { kind: 'semester', docKey: 'sp', printSnapshot: { name: 'V1' } },
        { kind: 'branch', names: { [start]: 'V1' }, content: { branches: [] } },
        { kind: 'theme', docKey: 'tp_6_20', content: { rows: { a: 'khác' } } },
        { kind: 'theme', docKey: 'tp_6_10', content: { rows: { a: 'V1' }, activities: ['V1'], canEdit: true } },
        { kind: 'week', docKey: 'wp', weekStart: start, content: { aims: 'V1', grid: { hoc: 'V1' }, picks: ['V1'] } },
      ],
    },
    13: {
      id: 13,
      members: [
        { kind: 'dossier', docKey: 'ds' },
        { kind: 'day', docKey: 'dd', weekStart: start, content: { days: ['V1'], week: { prep: 'riêng' } } },
      ],
    },
  };
  return { data, fetch: async (id) => snapshots[id] };
}

test('EDU-112: V1 chọn đúng từng chủ đề và tuần, không trộn bản nháp V2 khi xem hoặc in', async () => {
  const { data, fetch } = fixture();
  const result = await loadClassRelease(data, selection, fetch);
  assert.equal(JSON.stringify(result).includes('V2'), false);
  assert.deepEqual(
    result.classThemePlans.map((t) => [t.themeId, t.rows.a]),
    [
      ['20', 'khác'],
      ['10', 'V1'],
    ],
  );
  assert.equal(result.classThemePlans[1].envOut, undefined);
  assert.equal(result.classThemePlans[1].permissions.canExport, true);
  assert.equal(result.semesterPackages[0].printSnapshot.name, 'V1');
  assert.equal(result.semesterPackages[0].branchNames[start], 'V1');
  assert.equal(result.weekPlans[0].grid.hoc, 'V1');
  assert.equal(result.weekPlans[0].permissions.canEdit, false);
  assert.deepEqual(result.dayPlans, []);
  assert.equal(data.weekPlans[0].permissions.canEdit, true);
  assert.equal(data.classThemePlans[0].rows.a, 'V2');
});

test('EDU-112: ngày đã ban hành dùng tuần có hiệu lực khi ký và giữ phần điều chỉnh riêng', async () => {
  const { data, fetch } = fixture();
  data.semesterPackages[0].releases.push({ id: 12, version: 2, releasedAt: '2026-12-20T00:00:00Z' });
  const result = await loadClassRelease(data, { ...selection, kind: 'dossier', releaseId: '13' }, fetch);
  assert.equal(result.semesterPackages[0].releaseVersion, 1);
  assert.equal(result.weekPlans[0].aims, 'V1');
  assert.deepEqual(result.dayPlans[0].days, ['V1']);
  assert.equal(result.dayPlans[0].week.prep, 'riêng');
  assert.equal(result.dayPlans[0].themeId, '10');
  assert.equal(result.dayPlans[0].isDayAuthor, true);
  assert.equal(result.dayPlans[0].permissions.canEdit, false);
});

test('EDU-112: sai lớp, nguồn, hồ sơ hoặc thiếu bản ban hành thì không mở nháp thay thế', async () => {
  const { data, fetch } = fixture();
  for (const change of [{ classId: '7' }, { planId: '3' }, { releaseId: '13' }, { releaseId: '' }]) {
    await assert.rejects(loadClassRelease(data, { ...selection, ...change }, fetch), /Không tìm thấy/);
  }
  await assert.rejects(
    loadClassRelease(data, selection, async () => ({ id: 11, members: [{ kind: 'semester', docKey: 'other' }] })),
    /Không tìm thấy/,
  );
});

test('EDU-112: liên kết bảng phủ giữ phiên bản tổ, chủ đề và vị trí ngày', () => {
  assert.equal(classPlanVersionPath('/weeks/w?tab=coverage#cov-day-1', '2', 11), '/weeks/w?tab=coverage&plan=2&release=11#cov-day-1');
});
