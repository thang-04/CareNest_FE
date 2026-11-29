import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile } from 'node:fs/promises';
import { transformWithOxc } from 'vite';
import React from 'react';
import * as ageHelper from '@/utils/school-config/placementOptions';

globalThis.admissionAgeHelper = ageHelper;

// Xếp tay năm mới được khác nhóm tuổi (Cần 22/11), vẫn đúng điểm trường và giữ giới hạn sĩ số.
const source = await readFile(new URL('../../src/components/school-config/NewAdmissionPlacementPanel.jsx', import.meta.url), 'utf8');
const stubs = `import React from ${JSON.stringify(import.meta.resolve('react'))};
const useState=v=>[typeof v==='function'?v():v,()=>{}];
const useMemo=f=>f(),useEffect=f=>f(),useAuth=()=>({user:{id:'test'}}),useToast=()=>({});
const Save=()=>null,Users=()=>null,EmptyState=()=>null,Button=()=>null,savePlacements=()=>{},formatDate=v=>v;
const DataTable=()=>null,SelectField=()=>null,Tabs=()=>null,ChildAvatar=()=>null;
const {groupTargetsByAge}=globalThis.admissionAgeHelper;
`;
const { code } = await transformWithOxc(stubs + source.replace(/^import[\s\S]*?;\r?\n/gm, ''), 'NewAdmissionPlacementPanel.jsx', {
  lang: 'jsx',
  jsx: { runtime: 'classic' },
});
const { NewAdmissionPlacementPanel } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
const walk = (node) => (!React.isValidElement(node) ? [] : [node, ...React.Children.toArray(node.props.children).flatMap(walk)]);

const props = {
  yearId: 'y',
  ageGroups: [
    { id: 'g2', shortName: 'Nhà trẻ' },
    { id: 'g3', shortName: 'Mẫu giáo bé' },
  ],
  targets: [
    { id: 'm1', name: 'Lớp Mầm 1', campusId: 'c1', ageGroupId: 'g3', capacity: 25, taken: 19 },
    { id: 'm2', name: 'Lớp Mầm 2', campusId: 'c2', ageGroupId: 'g3', capacity: 25, taken: 3 },
    { id: 'n1', name: 'Lớp Nhà trẻ 1', campusId: 'c1', ageGroupId: 'g2', capacity: 2, taken: 2 },
  ],
  admissions: [
    { admissionId: 'a1', fullName: 'TEST A', campusId: 'c1', ageGroupId: 'g3', targetClassId: null },
    { admissionId: 'a2', fullName: 'TEST B', campusId: 'c1', ageGroupId: 'g2', targetClassId: null },
    { admissionId: 'a3', fullName: 'TEST C', campusId: 'c1', ageGroupId: null, targetClassId: null },
  ],
  campusName: (id) => (id === 'c1' ? 'Cơ sở 1' : 'Cơ sở 2'),
  groupName: (id) => (id === 'g2' ? 'Nhà trẻ' : 'Mẫu giáo bé'),
  editable: true,
  onDirty: () => {},
  onSaved: () => {},
};

const tablesOf = () => walk(NewAdmissionPlacementPanel(props)).filter((n) => n.props?.columns);
const selectFor = (admissionId) => {
  for (const table of tablesOf()) {
    const row = table.props.rows.find((r) => r.admissionId === admissionId);
    if (row) {
      const cell = table.props.columns.find((c) => c.key === 'classroom').render(row);
      return walk(cell).find((n) => n.props?.['aria-label']?.startsWith('Lớp năm học mới'));
    }
  }
  return null;
};

test('một bảng gom theo nhóm tuổi, trẻ không khớp nhóm nào để cuối', () => {
  const [table, ...rest] = tablesOf();
  assert.equal(rest.length, 0);
  assert.deepEqual(
    table.props.rows.map((r) => [r.admissionId, table.props.groupBy(r)]),
    [
      ['a2', 'g2'],
      ['a1', 'g3'],
      ['a3', ''],
    ],
  );
});

const groupsOf = (admissionId) => React.Children.toArray(selectFor(admissionId).props.children);
const optionsOf = (admissionId) => groupsOf(admissionId).flatMap((g) => React.Children.toArray(g.props.children));
const textOf = (node) => React.Children.toArray(node.props.children).join('');

test('ô chọn lớp chia theo độ tuổi trong cùng điểm trường, nhóm phù hợp đứng đầu', () => {
  assert.deepEqual(
    groupsOf('a1').map((g) => g.props.label),
    ['Phù hợp độ tuổi: Mẫu giáo bé', 'Nhóm khác: Nhà trẻ'],
  );
  assert.deepEqual(optionsOf('a1').map(textOf), ['Lớp Mầm 1 · còn 6 chỗ', 'Lớp Nhà trẻ 1 · hết chỗ']);
  // Trẻ nhóm nhỏ: nhóm của trẻ lên đầu
  assert.deepEqual(
    optionsOf('a2').map((o) => o.props.value),
    ['n1', 'm1'],
  );
});

test('lớp đầy không chọn được; trẻ không có nhóm gợi ý vẫn được xếp tay', () => {
  assert.equal(optionsOf('a2')[0].props.disabled, true);
  // Không khớp nhóm nào: không có nhóm "phù hợp", các nhóm xếp từ nhỏ đến lớn
  assert.deepEqual(
    groupsOf('a3').map((g) => g.props.label),
    ['Nhóm khác: Nhà trẻ', 'Nhóm khác: Mẫu giáo bé'],
  );
});

test('chỉ xem: hiện chữ, không có ô chọn lớp', () => {
  const [table] = walk(NewAdmissionPlacementPanel({ ...props, editable: false })).filter((n) => n.props?.columns);
  const cell = table.props.columns.find((c) => c.key === 'classroom').render(table.props.rows[0]);
  assert.equal(
    walk(cell).some((n) => n.props?.['aria-label']),
    false,
  );
});
