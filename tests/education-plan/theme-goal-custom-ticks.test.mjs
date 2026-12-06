import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const { goalsWithoutTheme, themeActivities, themeGoalBlocks } = await import('../../src/models/education-plan/classPlan.js');
const { DOMAINS } = await import('../../src/models/education-plan/educationPlanConstants.js');

// BE:EDU-121 (Tiền 06/12/2026): tùy chỉnh mục tiêu của chủ đề theo từng nội dung; MT chỉ vào chủ đề với nội dung được chọn
const domains = [
  {
    name: DOMAINS[0],
    rows: [
      {
        kind: 'goal',
        id: 'g1',
        text: 'MT một',
        contents: [
          { id: 'c1', text: 'ND 1', themes: ['t1'] },
          { id: 'c2', text: 'ND 2', themes: ['t2'] },
        ],
      },
      {
        kind: 'goal',
        id: 'g2',
        text: 'MT hai',
        contents: [
          { id: 'c3', text: 'ND 3', themes: ['t2'] },
          { id: 'c4', text: 'ND 4', themes: [] },
        ],
      },
    ],
  },
];
const numbers = { g1: 1, g2: 2 };
const goalsOf = (ticks) => themeGoalBlocks(domains, numbers, 't1', ticks).flatMap((b) => b.goals.map((g) => [g.id, g.contents]));

test('theme goals follow the team content ticks by default', () => {
  assert.deepEqual(goalsOf(null), [['g1', ['ND 1']]]);
});

test('ticking one content of a new goal brings only that content', () => {
  assert.deepEqual(goalsOf({ c4: true }), [
    ['g1', ['ND 1']],
    ['g2', ['ND 4']],
  ]);
});

test('unticking every content removes the goal from the theme', () => {
  assert.deepEqual(goalsOf({ c1: false }), []);
});

test('legacy goal-level tick still reads, content keys win over it', () => {
  assert.deepEqual(goalsOf({ g2: true, c3: false }), [
    ['g1', ['ND 1']],
    ['g2', ['ND 4']],
  ]);
});

test('goal picker modal saves content keys, no longer warns inside the modal', async () => {
  const src = await readFile(new URL('../../src/components/education-plan/ThemeGoalPickerModal.jsx', import.meta.url), 'utf8');
  assert.match(src, /contentPicked=\{contentPicked\} onToggleContent=\{toggleContent\}/);
  assert.match(src, /if \(on !== g\.defaults\[i\]\) nextTicks\[id\] = on;/);
  assert.doesNotMatch(src, /orphaned|goalsElsewhere/);
  const page = await readFile(new URL('../../src/pages/education-plan/ClassThemePlanPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /missingGoals=\{missingGoals\}/);
});

// BE:EDU-121 (2) (Tiền 06/12/2026): MT không còn ở chủ đề nào của lớp ⇒ dòng vàng đầu bảng kế hoạch chủ đề
test('goals without any theme follow class ticks of every theme', () => {
  const plan = { themes: [{ id: 't1' }, { id: 't2' }], domains };
  const missing = (ticks) => goalsWithoutTheme(plan, numbers, (id) => ticks[id]).map((g) => g.label);
  assert.deepEqual(missing({}), []);
  // Bỏ ND 1 ở t1: g1 vẫn còn ND 2 ở t2
  assert.deepEqual(missing({ t1: { c1: false } }), []);
  // Bỏ thêm ND 2 ở t2 (bản lớp đã lưu) ⇒ g1 không còn chủ đề nào
  assert.deepEqual(missing({ t1: { c1: false }, t2: { c2: false } }), ['MT1']);
  // Tích lại ND 4 của g2 vào t1 không cứu g1
  assert.deepEqual(missing({ t1: { c1: false, c4: true }, t2: { c2: false, c3: false } }), ['MT1']);
  // g2 bỏ hết ở t2 nhưng ND 4 tích ở t1 ⇒ còn
  assert.deepEqual(missing({ t2: { c3: false }, t1: { c4: true } }), []);
  const [g1] = goalsWithoutTheme(plan, numbers, (id) => ({ t1: { c1: false }, t2: { c2: false } })[id]);
  assert.deepEqual(g1, { id: 'g1', label: 'MT1', domain: DOMAINS[0], text: 'MT một', contents: ['ND 1', 'ND 2'] });
});

// Nhãn tổ tự đặt cho MT (vd. "tc1.1") đi theo sang kế hoạch chủ đề/tuần và modal; chưa đặt thì MTn (Tiền 06/12/2026)
test('theme goals carry the team display label', async () => {
  const labelled = [{ ...domains[0], rows: [{ ...domains[0].rows[0], displayLabel: ' tc1.1 ' }, domains[0].rows[1]] }];
  const labels = (d) => themeGoalBlocks(d, numbers, 't2').flatMap((b) => b.goals.map((g) => g.label));
  assert.deepEqual(labels(labelled), ['tc1.1', 'MT2']);
  // Kế hoạch tuần: hoạt động lấy từ thẻ của chủ đề hiện nhãn MT của tổ
  const acts = themeActivities(themeGoalBlocks(labelled, numbers, 't2'), () => ({ activities: '- HĐ học:\n+ A\n' }));
  assert.deepEqual([...new Set(acts.flatMap((a) => a.goalLabels))], ['tc1.1', 'MT2']);
  const read = (f) => readFile(new URL(`../../src/${f}`, import.meta.url), 'utf8');
  assert.match(await read('components/education-plan/ThemeGoalPickerModal.jsx'), /code: goalDisplayLabel\(r, numbers\[r\.id\]\)/);
  assert.doesNotMatch(await read('components/education-plan/ThemePlanBody.jsx'), /MT\$?\{g(oal)?\.no\}/);
  assert.match(await read('utils/education-plan/classPlanDoc.js'), /esc\(g\.label \?\? `MT\$\{g\.no\}`\)/);
});

// Dữ liệu BE chỉ có id/số MT (MT chưa dạy, MT đổi phiên bản) cũng hiện nhãn tổ đặt; bảng đánh giá giữ số khi chưa đặt
test('goal labels by id fall back to MT number', async () => {
  const { goalLabelsById, labelOfGoal } = await import('../../src/models/education-plan/goalTable.js');
  const { goalColumnLabel } = await import('../../src/utils/assessment/themeEvaluationDoc.js');
  const labels = goalLabelsById([{ ...domains[0], rows: [{ ...domains[0].rows[0], displayLabel: 'tc1.1' }, domains[0].rows[1]] }]);
  assert.equal(labelOfGoal(labels, 'g1', 1), 'tc1.1');
  assert.equal(labelOfGoal(labels, 'g2', 2), 'MT2');
  assert.equal(labelOfGoal(labels, 'gone', 7), 'MT7');
  assert.equal(goalLabelsById(undefined).size, 0);
  assert.equal(goalColumnLabel({ goalNo: 3, label: 'MT3' }), '3');
  assert.equal(goalColumnLabel({ goalNo: 3, label: 'tc1.3' }), 'tc1.3');
  assert.equal(goalColumnLabel({ goalNo: 3 }), '3');
});

// Đổi chủ đề/lớp trên cùng trang sau khi chọn "Không lưu": nháp chủ đề trước không được giữ sang trang mới
test('theme page drops the previous draft when class or theme changes', async () => {
  const page = await readFile(new URL('../../src/pages/education-plan/ClassThemePlanPage.jsx', import.meta.url), 'utf8');
  assert.match(page, /if \(docKey !== `\$\{classId\}:\$\{themeId\}`\) \{\s+setDocKey\([^)]*\);\s+setDraft\(null\);\s+setDirty\(false\);/);
});
