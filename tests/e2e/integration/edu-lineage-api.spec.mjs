import { test, expect } from '@playwright/test';
import { sql } from '../support/realBe.mjs';

// Chỉ đọc thống kê trên bản sao QA. Không ghi nội dung hồ sơ vào báo cáo.
const checks = [
  [
    'EDU-98 ngày thuộc đúng tuần và không lặp ngày trong hồ sơ',
    `(select *, count(*) over (partition by day_dossier_id,day_date) as copies from edu_day_plans) d`,
    `copies=1 and extract(isodow from week_start)=1 and day_date between week_start and week_start+6`,
  ],
  [
    'EDU-98 ngày có tuần, chủ đề và hồ sơ cùng lớp, tổ và chủ đề',
    `edu_day_plans d
     left join edu_plan_documents a on a.id=d.id
     left join edu_plan_documents b on b.id=d.day_dossier_id
     left join edu_week_plans w on w.id=d.week_plan_id
     left join edu_plan_documents c on c.id=w.id
     left join edu_theme_plans t on t.id=w.theme_plan_id
     left join edu_plan_documents e on e.id=t.id`,
    `a.doc_type='DAY' and b.doc_type='DOSSIER' and c.doc_type='WEEK' and e.doc_type='THEME'
      and w.week_start=d.week_start and (w.day_dossier_id is null or w.day_dossier_id=d.day_dossier_id)
      and (a.classroom_id,a.team_plan_id,a.theme_id)=(b.classroom_id,b.team_plan_id,b.theme_id)
      and (a.classroom_id,a.team_plan_id,a.theme_id)=(c.classroom_id,c.team_plan_id,c.theme_id)
      and (a.classroom_id,a.team_plan_id,a.theme_id)=(e.classroom_id,e.team_plan_id,e.theme_id)`,
  ],
  [
    'EDU-98 kế hoạch chủ đề có gói học kỳ đúng lớp và tổ',
    `edu_theme_plans t left join edu_plan_documents a on a.id=t.id
     left join edu_plan_documents b on b.id=t.semester_package_id`,
    `a.doc_type='THEME' and b.doc_type='SEMESTER' and a.classroom_id=b.classroom_id and a.team_plan_id=b.team_plan_id`,
  ],
  [
    'EDU-79 tuần của hồ sơ ngày có đúng lớp và chủ đề nguồn',
    `edu_week_plans w left join edu_theme_plans t on t.id=w.theme_plan_id
     left join edu_plan_documents a on a.id=w.id left join edu_plan_documents b on b.id=t.id`,
    `a.doc_type='WEEK' and b.doc_type='THEME' and
      (a.classroom_id,a.team_plan_id,a.theme_id)=(b.classroom_id,b.team_plan_id,b.theme_id)`,
  ],
  [
    'EDU-111 ghi chú được lưu ở cấp nhánh',
    `(values ('edu_branches')) t(n) left join information_schema.columns c on c.table_schema='public' and c.table_name=t.n and c.column_name='note'`,
    'c.column_name is not null',
  ],
  [
    'EDU-14 nhánh chép sẵn của lớp có nguồn cùng tổ và chủ đề',
    `(select * from edu_branches where classroom_id is not null and source_branch_id is not null) a
     left join edu_branches b on b.id=a.source_branch_id`,
    `b.classroom_id is null and b.team_plan_id=a.team_plan_id and a.theme_id=b.theme_id`,
  ],
  [
    'EDU-116 kế hoạch năm và tổ đều có cờ xóa mềm',
    `(values ('edu_year_plans'),('edu_team_plans')) t(n)
     left join information_schema.columns c on c.table_schema='public' and c.table_name=t.n and c.column_name='disabled'`,
    "data_type='boolean'",
  ],
];

for (const [title, source, invariant] of checks) {
  test(title, async ({}, info) => {
    const [total, invalid] = sql(`select count(*),count(*) filter(where (${invariant}) is not true) from ${source}`).split('|').map(Number);
    info.annotations.push({ type: 'rows', description: String(total) });
    test.skip(total === 0, 'Bản sao chưa có dữ liệu đối chiếu');
    expect(invalid, 'Số dòng sai liên kết hoặc cấu trúc').toBe(0);
  });
}
