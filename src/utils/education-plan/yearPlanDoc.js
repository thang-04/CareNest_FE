/*
 * Xuất kế hoạch giáo dục năm học theo bố cục bản Word mẫu (MN Thái Dương): quốc hiệu, tên kế hoạch,
 * A. Mục tiêu – nội dung (cột chủ đề thực hiện), B. Dự kiến chủ đề – sự kiện, chữ ký người xây dựng.
 * Một nguồn HTML dùng cho cả file .doc (Word mở được) và trang in / lưu PDF.
 */
import { DEFAULT_PRINT_TEMPLATE } from '@/config/printTemplate';
import { AGE_GROUPS, DOMAINS, domainLabel, publishedDomainLabels } from '@/models/education-plan/educationPlanConstants';
import { domainRoman, themeAbbr, themeGoalIds, weekCount } from '@/models/education-plan/goalTable';
import { SIGN_ROLES, getEduConfig, soleSignerName } from '@/models/education-plan/eduConfig';

export const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const fmt = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
// Tên xã của trường lấy từ địa chỉ mẫu in ("…, xã Thượng Hồng, …") cho dòng cơ quan chủ quản và nơi ký
export const commune = (DEFAULT_PRINT_TEMPLATE.address.match(/xã ([^,]+)/i) || [])[1] || '';

/** Khung tài liệu Word / trang in chung: A4 ngang, Times New Roman, bảng viền đen. */
export const docShell = (title, body) => `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"/><title>${esc(title)}</title>
<!--[if gte mso 9]><xml><w:WordDocument><w:View>Print</w:View><w:Zoom>100</w:Zoom></w:WordDocument></xml><![endif]-->
<style>
@page Section1 { size: 841.9pt 595.3pt; mso-page-orientation: landscape; margin: 1.5cm 1.5cm 1.5cm 2cm; }
@page { size: A4 landscape; margin: 1.5cm 1.5cm 1.5cm 2cm; }
div.Section1 { page: Section1; }
body { font-family: 'Times New Roman', serif; font-size: 13pt; color: #000; }
p { margin: 0 0 6pt; }
.c { text-align: center; }
h1 { font-size: 14pt; text-align: center; margin: 0; }
h2 { font-size: 13pt; margin: 12pt 0 6pt; }
table { border-collapse: collapse; width: 100%; }
table.grid td, table.grid th { border: 1px solid #000; padding: 2pt 4pt; font-size: 12pt; vertical-align: top; }
table.grid th { font-weight: bold; text-align: center; vertical-align: middle; }
table.grid th.abbr, table.grid td.tick { font-size: 10pt; text-align: center; font-weight: bold; padding: 2pt 1pt; }
/* Ô để trống cho điền tay (file mẫu): giữ chiều cao một dòng chữ, Word không thu dòng trống lại */
table.grid .blank { height: 20pt; }
table.plain td { border: none; vertical-align: top; }
.sign { height: 64px; }
.sign-block { margin-top: 12pt; page-break-inside: avoid; }
thead { display: table-header-group; }
tr { page-break-inside: avoid; }
</style></head>
<body><div class="Section1">
${body}
</div></body></html>`;

/** Quốc hiệu 2 cột không viền như văn bản của trường. */
export const docHeader = () => `<table class="plain"><tr>
<td class="c" style="width:45%">${commune ? `<b>UBND XÃ ${esc(commune.toUpperCase())}</b><br/>` : ''}<b>${esc(DEFAULT_PRINT_TEMPLATE.schoolName)}</b></td>
<td class="c" style="width:55%"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b><br/><b>Độc lập - Tự do - Hạnh phúc</b></td>
</tr></table>`;

export const parseSnapshot = (raw) => {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
};

/**
 * Người xây dựng kế hoạch năm theo cấu hình hoặc snapshot đã lưu khi ban hành:
 * [{ role, title, name }]. Bản đã ban hành giữ snapshot ô ký bất biến; bản chưa ban hành
 * lấy từ cấu hình hiện tại và người thực tế.
 */
export const yearSigners = (plan, staff = []) => {
  const snapshot = parseSnapshot(plan?.review?.printSnapshot || plan?.printSnapshot);
  if (snapshot?.slots?.length) {
    return snapshot.slots.map((s) => ({
      role: s.roleKey,
      title: s.label || SIGN_ROLES[s.roleKey] || s.roleKey,
      name: (s.names || []).join(', '),
    }));
  }
  const config = getEduConfig();
  const roles =
    plan.planLevel === 'SCHOOL_YEAR'
      ? [...config.workflowPolicy.schoolYear.creators, ...config.workflowPolicy.schoolYear.reviewers]
      : config.signers.year;
  return roles.map((role) => {
    // Người gửi duyệt luôn là Tổ trưởng, người ban hành luôn là Phó HT (EDU-04/05); người soạn suy từ chức danh BE trả
    const roleOfTitle = (t = '') => (/tổ trưởng/i.test(t) ? 'TEAM_LEADER' : /phó hiệu trưởng/i.test(t) ? 'VICE_PRINCIPAL' : null);
    const people = [
      plan?.owner && { ...plan.owner, role: plan.owner.role || roleOfTitle(plan.owner.title) },
      plan?.sentBy && { ...plan.sentBy, role: plan.sentBy.role || 'TEAM_LEADER' },
      plan?.issued && { ...plan.issued, role: plan.issued.role || 'VICE_PRINCIPAL' },
    ].filter(Boolean);
    const leader = role === 'TEAM_LEADER' ? staff.find((s) => s.role === 'TEAM_LEADER' && s.ageGroupId === plan?.ageGroupId) : null;
    const name =
      people.find((p) => p.role === role)?.name || soleSignerName(role, plan?.ageGroupId, plan?.schoolYear) || leader?.fullName || '';
    return { role, title: SIGN_ROLES[role], name };
  });
};

const domainTitle = (name, labels) => `${domainRoman(name)}. Giáo dục ${domainLabel(name, labels).replace(/^P/, 'p')}`;

/**
 * Bảng A: STT | Mục tiêu giáo dục năm | Nội dung giáo dục năm | Chủ đề thực hiện (mỗi chủ đề một cột) | dòng Tổng.
 * Không gộp ô ngang (Tiền 03/11): đường kẻ dọc mọi cột liền từ tiêu đề tới cuối bảng; dòng lĩnh vực ghi ở cột mục tiêu.
 * blankRows: số dòng trống dưới mỗi lĩnh vực (file mẫu).
 */
const partA = (domains, themes, numbers, { blankRows = 0, labels } = {}) => {
  const n = themes.length;
  const ticks = (c) => themes.map((t) => `<td class="tick">${c && c.themes.includes(t.id) ? esc(themeAbbr(t)) : ''}</td>`).join('');
  const band = (html) => `<tr><td></td><td>${html}</td><td></td>${ticks(null)}</tr>`;
  const blank = `<tr><td class="blank"></td><td></td><td></td>${ticks(null)}</tr>`;
  const body = DOMAINS.map((name) => domains.find((d) => d.name === name))
    .filter(Boolean)
    .map((d) => {
      const rows = [band(`<b>${esc(domainTitle(d.name, labels))}</b>`)];
      d.rows.forEach((r) => {
        if (!r.text.trim() && !(r.kind === 'goal' && r.contents.some((c) => c.text.trim()))) return;
        if (r.kind === 'sub') rows.push(band(`<b><i>*${esc(r.text)}</i></b>`));
        else if (r.kind === 'group') rows.push(band(`<b>- ${esc(r.text)}</b>`));
        else {
          const contents = r.contents.filter((c) => c.text.trim());
          const span = Math.max(contents.length, 1);
          const no = numbers[r.id] || '';
          const head = `<td rowspan="${span}" class="c">${esc(r.displayLabel?.trim() || String(no))}</td><td rowspan="${span}">${no ? `${no}. ` : ''}${esc(r.text)}</td>`;
          if (!contents.length) rows.push(`<tr>${head}<td></td>${ticks(null)}</tr>`);
          contents.forEach((c, k) => rows.push(`<tr>${k === 0 ? head : ''}<td>- ${esc(c.text)}</td>${ticks(c)}</tr>`));
        }
      });
      for (let i = 0; i < blankRows; i++) rows.push(blank);
      return rows.join('');
    })
    .join('');
  // Dòng Tổng như file của trường: chữ ở cột STT (BE bỏ qua khi nhập lại), số mục tiêu mỗi chủ đề (file mẫu để trống)
  const total = `<tr><td class="c"><b>Tổng</b></td><td></td><td></td>${themes
    .map((t) => `<td class="tick">${blankRows ? '' : themeGoalIds(domains, t).length || ''}</td>`)
    .join('')}</tr>`;
  // Độ rộng ghi cả trên ô tiêu đề: Word bám theo ô hơn colgroup, cột không giãn theo chữ dòng lĩnh vực;
  // ô viết tắt trống (file mẫu) đặt chiều cao trực tiếp vì Word không nhận nhiều class trên một ô
  const w = { stt: 5, goal: n ? 27 : 40, content: n ? 38 : 55, theme: n ? +(30 / n).toFixed(2) : 0 };
  const themeHead = n
    ? `<th colspan="${n}">Chủ đề thực hiện</th></tr><tr>${themes
        .map(
          (t) =>
            `<th class="abbr" style="width:${w.theme}%${themeAbbr(t) ? '' : ';height:20pt'}" title="${esc(t.name)}">${esc(themeAbbr(t))}</th>`,
        )
        .join('')}`
    : '';
  const rs = n ? ' rowspan="2"' : '';
  return `<table class="grid">
<colgroup><col style="width:${w.stt}%"/><col style="width:${w.goal}%"/><col style="width:${w.content}%"/>${themes.map(() => `<col style="width:${w.theme}%"/>`).join('')}</colgroup>
<thead><tr><th${rs} style="width:${w.stt}%">STT</th><th${rs} style="width:${w.goal}%">Mục tiêu giáo dục năm</th><th${rs} style="width:${w.content}%">Nội dung giáo dục năm</th>${themeHead}</tr></thead>
<tbody>${body}${n ? total : ''}</tbody></table>`;
};

/** Bảng B: chủ đề, sự kiện; đợt nghỉ ghi vào Ghi chú của chủ đề có tuần nghỉ, đợt nghỉ ngoài mọi chủ đề thành dòng riêng. */
const partB = (domains, themes, breaks, numbers, templates = null) => {
  const overlaps = (t, b) => t.start && t.end && b.start && b.end && b.start <= t.end && t.start <= b.end;
  const breakText = (b) => `Nghỉ: ${esc(b.label || 'Đợt nghỉ')} (${fmt(b.start)} – ${fmt(b.end || b.start)})`;
  const rows = themes.map((t, i) => {
    const nos = themeGoalIds(domains, t)
      .map((id) => numbers[id])
      .filter(Boolean)
      .sort((a, b) => a - b);
    const festivals = (t.festivals || '')
      .split(/[\n;,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map((s) => `- ${esc(s)}`)
      .join('<br/>');
    const weeks = weekCount(t, breaks);
    const time = t.start ? `${weeks ? `${weeks} tuần<br/>` : ''}Từ ${fmt(t.start)}${t.end ? `<br/>đến ${fmt(t.end)}` : ''}` : '';
    const notes = [t.note ? esc(t.note) : '', ...breaks.filter((b) => overlaps(t, b)).map(breakText)].filter(Boolean).join('<br/>');
    return `<tr><td class="c">${i + 1}</td><td><b>${esc(t.name)}</b></td><td class="c">${
      templates
        ? templates
            .filter((b) => String(b.themeId) === String(t.id))
            .map((b) => esc(b.name))
            .join('<br/>')
        : nos.length
          ? `${nos.join(',')} (${nos.length}MT)`
          : ''
    }</td><td>${festivals}</td><td>${time}</td><td>${notes}</td></tr>`;
  });
  const lone = breaks.filter((b) => (b.label || b.start) && !themes.some((t) => overlaps(t, b)));
  lone.forEach((b) =>
    rows.push(
      `<tr><td></td><td><i>${esc(b.label || 'Đợt nghỉ')}</i></td><td></td><td></td><td>Từ ${fmt(b.start)}${b.end ? `<br/>đến ${fmt(b.end)}` : ''}</td><td>Đợt nghỉ</td></tr>`,
    ),
  );
  return partBTable(rows, templates !== null);
};
const partBTable = (rows, annual = false) => `<table class="grid">
<colgroup><col style="width:5%"/><col style="width:20%"/><col style="width:14%"/><col style="width:25%"/><col style="width:16%"/><col style="width:20%"/></colgroup>
<thead><tr><th>STT</th><th>Tên chủ đề</th><th>${annual ? 'Chủ đề nhánh / dự án' : 'Mục tiêu giáo dục'}</th><th>Ngày lễ hội</th><th>Thời gian</th><th>Ghi chú</th></tr></thead>
<tbody>${rows.join('')}</tbody></table>`;

// Chỗ ký tay: ngày ban hành (chưa có thì để trống), chức danh, khoảng trống ký, họ tên
const signBlock = (plan, staff, list = yearSigners(plan, staff)) => {
  const date = plan.issued?.at;
  const [y, m, d] = date ? date.slice(0, 10).split('-') : ['……', '……', '……'];
  const n = Math.max(list.length, 1);
  const col = (x) =>
    `<td class="c" style="width:${Math.floor(70 / n)}%"><b>${esc(x.title)}</b><br/><div class="sign"></div>${esc(x.name)}</td>`;
  // Một bảng, không lồng bảng: BE đọc lại được file xuất / file mẫu khi Nhập file (EDU-46)
  return `<table class="plain sign-block"><tr><td style="width:30%"></td><td colspan="${n}" class="c">
<i>${esc(commune)}, ngày ${d} tháng ${m} năm ${y}</i><br/><b>Người xây dựng kế hoạch</b></td></tr>
<tr><td></td>${list.map(col).join('')}</tr></table>`;
};

/**
 * HTML đầy đủ của kế hoạch năm học. plan: { schoolYear, ageGroupId, domains (dạng hàng), themes, breaks, owner, sentBy, issued };
 * numbers: số MT theo id mục tiêu.
 */
const annualGoals = (domains, numbers, labels) => {
  const rows = [];
  for (const d of domains) {
    rows.push(`<tr><td colspan="4"><b>${esc(domainTitle(d.name, labels))}</b></td></tr>`);
    let group = '';
    for (const row of d.rows || []) {
      if (row.kind === 'sub') {
        group = '';
        rows.push(`<tr><td colspan="4"><b>${esc(row.text)}</b></td></tr>`);
      } else if (row.kind === 'group') group = row.text;
      else if (row.kind === 'goal')
        rows.push(
          `<tr><td>${esc(group)}</td><td>${esc(row.displayLabel?.trim() || String(numbers[row.id] || ''))}</td><td>${esc(row.text)}</td><td>${(
            row.contents || []
          )
            .filter((c) => c.text.trim())
            .map((c) => esc(c.text))
            .join('<br/>')}</td></tr>`,
        );
    }
  }
  return `<table class="grid"><thead><tr><th>Nhóm kết quả mong đợi</th><th>STT</th><th>Mục tiêu giáo dục</th><th>Nội dung giáo dục</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
};
export const yearPlanHtml = (plan, numbers, staff = []) => {
  const ageName = (AGE_GROUPS.find((a) => a.id === plan.ageGroupId)?.name || '').replace(/[–—]/g, ' - ');
  const year = (plan.schoolYear || '').replace(/\s*[-–]\s*/, ' - ');
  return docShell(
    `Kế hoạch giáo dục năm học ${year}`,
    `${docHeader()}
<p>&nbsp;</p>
<h1>KẾ HOẠCH GIÁO DỤC NĂM HỌC ${esc(year)}</h1>
<h1>KHỐI ${esc(ageName.toUpperCase())}</h1>
<h2>A. MỤC TIÊU GIÁO DỤC, NỘI DUNG GIÁO DỤC</h2>
${plan.planLevel === 'SCHOOL_YEAR' ? annualGoals(plan.domains, numbers, publishedDomainLabels(plan)) : partA(plan.domains, plan.themes, numbers, { labels: publishedDomainLabels(plan) })}
<h2>B. DỰ KIẾN KẾ HOẠCH CHỦ ĐỀ, SỰ KIỆN NĂM HỌC</h2>
${partB(plan.domains, plan.themes, plan.breaks || [], numbers, plan.planLevel === 'SCHOOL_YEAR' ? plan.branchTemplates || [] : null)}
${signBlock(plan, staff)}`,
  );
};

/** Chuỗi không dấu cho tên file. */
export const asciiName = (text) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\w-]+/g, '_');

/** Tên file theo bộ file mẫu MN Thái Dương: "1. KẾ HOẠCH GIÁO DỤC NĂM HỌC 2026 - 2027 KHỐI MẪU GIÁO NHỠ". */
export const yearPlanFileName = (plan) => {
  const age = (AGE_GROUPS.find((a) => a.id === plan.ageGroupId)?.name || '').split(' (')[0];
  return fileTitle(`1. KẾ HOẠCH GIÁO DỤC NĂM HỌC ${(plan.schoolYear || '').replace(/\s*[-–]\s*/, ' - ')} KHỐI ${age.toUpperCase()}`);
};

/** Tên file có dấu như file của trường, bỏ ký tự hệ điều hành không cho dùng. */
export const fileTitle = (text) =>
  text
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Tải file .doc (HTML Word mở được, không cần thư viện). */
export const downloadDoc = (html, baseName) => {
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${baseName}.doc`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/** Mở trang in cùng bố cục (in giấy hoặc chọn "Lưu dưới dạng PDF"). Trả false khi trình duyệt chặn cửa sổ mới. */
export const printDoc = (html) => {
  const w = window.open('', '_blank');
  if (!w) return false;
  w.document.open();
  w.document.write(html);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
};

/** Tài liệu kế hoạch năm để xem trước rồi xuất / in: { html, name } (xem trước dùng đúng HTML sẽ xuất). */
export const yearPlanFile = (plan, numbers, staff) => ({ html: yearPlanHtml(plan, numbers, staff), name: yearPlanFileName(plan) });
// Số cột chủ đề của file mẫu: như file của trường (10 chủ đề/năm); cột thừa để trống
export const TEMPLATE_THEME_COLUMNS = 10;
const TEMPLATE_BLANK_ROWS = 3;
const DOTS = '……………';

/**
 * File mẫu nhập mục tiêu (BE:EDU-46, Tiền 03/11): chỉ phần cố định theo bố cục kế hoạch năm của trường — quốc hiệu, tiêu đề
 * năm học/khối để chấm, bảng A (dòng lĩnh vực theo cấu hình, dòng trống, cột chủ đề chưa đặt tên, dòng Tổng), bảng B trống,
 * nơi ký chưa ghi tên. Không lấy dữ liệu của bản đang soạn.
 */
export const goalTemplateFile = () => {
  const themes = Array.from({ length: TEMPLATE_THEME_COLUMNS }, (_, i) => ({ id: `tpl-${i}`, name: '', abbr: '' }));
  const domains = DOMAINS.map((name) => ({ name, rows: [] }));
  const signers = getEduConfig().signers.year.map((role) => ({ role, title: SIGN_ROLES[role], name: '' }));
  const emptyB = Array.from(
    { length: TEMPLATE_THEME_COLUMNS },
    () => '<tr><td class="blank"></td><td></td><td></td><td></td><td></td><td></td></tr>',
  );
  return {
    html: docShell(
      'Mẫu kế hoạch giáo dục năm học',
      `${docHeader()}
<p>&nbsp;</p>
<h1>KẾ HOẠCH GIÁO DỤC NĂM HỌC ${DOTS}</h1>
<h1>KHỐI ${DOTS}</h1>
<h2>A. MỤC TIÊU GIÁO DỤC, NỘI DUNG GIÁO DỤC</h2>
${partA(domains, themes, {}, { blankRows: TEMPLATE_BLANK_ROWS })}
<h2>B. DỰ KIẾN KẾ HOẠCH CHỦ ĐỀ, SỰ KIỆN NĂM HỌC</h2>
${partBTable(emptyB)}
${signBlock({}, [], signers)}`,
    ),
    name: 'Mẫu kế hoạch giáo dục năm học',
  };
};
export const downloadYearPlanDoc = (plan, numbers, staff) => downloadDoc(yearPlanHtml(plan, numbers, staff), yearPlanFileName(plan));
export const printYearPlan = (plan, numbers, staff) => printDoc(yearPlanHtml(plan, numbers, staff));
