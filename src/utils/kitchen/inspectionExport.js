import {
  INSPECTION_COLUMNS,
  INSPECTION_COMBINED_COLUMNS,
  INSPECTION_DECISION,
  INSPECTION_FORMS,
  INSPECTION_PRINT_VARIANTS,
  INSPECTION_VARIANT_FORMS,
} from '@/models/kitchen/inspectionConstants';
import { MEAL_SESSION_LABELS } from '@/models/kitchen/kitchenRecordConstants';
import { buildHeader } from '@/utils/kitchen/inspectionForm';
import { formatDate, formatDateTime, formatQty } from '@/utils/format';

/*
 * Nội dung in và xuất Excel của biểu mẫu kiểm thực M1–M3, M5 và các bản in M3 gộp lưu mẫu, M4 nhãn mẫu: chép lại đúng dữ liệu đã
 * lưu, ô tích in dấu "x" như biểu mẫu giấy. Dùng chung cho bản in và file Excel để hai bản không lệch nhau.
 * variant: 'main' (chính mẫu) | 'combined' (M3 + lưu mẫu, cần dữ liệu M5) | 'label' (M4 nhãn, dữ liệu từ `serveLabelData`).
 */
const longDate = (iso) => {
  const [y, m, d] = String(iso).split('-');
  return y && m && d ? `Ngày ${d} tháng ${m} năm ${y}` : '';
};

const SAMPLE_KEYS = ['weight', 'container', 'temperature', 'takenAt', 'destroyedAt', 'qualityNote'];

/** Cột của bản in: M3 gộp có thêm các cột lưu mẫu. */
export const inspectionColumns = (tab, variant = 'main') =>
  variant === 'combined' ? INSPECTION_COMBINED_COLUMNS : INSPECTION_COLUMNS[tab];

const SAMPLE_DISH_JOIN = ', ';

// Ô sổ M5 của một lần lấy nhiều món: các món khác giá trị thì BE ghi "Tên món: giá trị; …" ⇒ lấy phần của món này
const sampleValueForDish = (value, dishName, dishes) => {
  const text = String(value ?? '');
  const parts = text.split('; ');
  const perDish = parts.some((part) => dishes.some((dish) => part.startsWith(`${dish}: `)));
  if (!perDish) return text;
  return parts.find((part) => part.startsWith(`${dishName}: `))?.slice(dishName.length + 2) ?? '';
};

/**
 * Dòng của bản in: M3 gộp ghép mỗi dòng M3 (món theo khối) với dòng M5 cùng bữa có món đó. Không ghép theo `key`:
 * BE đặt khóa M3 theo bữa:khối:món còn M5 theo lần lấy mẫu (một lần nhiều món, tên món nối ", ").
 */
export const inspectionRows = (tab, variant, data, sampleData) => {
  if (variant !== 'combined') return data.rows;
  const samples = (sampleData?.rows || []).map((row) => ({ row, dishes: String(row.dishName ?? '').split(SAMPLE_DISH_JOIN) }));
  return data.rows.map((row) => {
    const match = samples.find((s) => s.row.session === row.session && s.dishes.includes(row.dishName));
    const sample = Object.fromEntries(
      SAMPLE_KEYS.map((key) => [key, match ? sampleValueForDish(match.row[key], row.dishName, match.dishes) : '']),
    );
    return { ...row, ...sample };
  });
};

/** Chữ trong một ô thân bảng theo cột lá (leaf của buildHeader). */
export const inspectionCellText = (leaf, row) => {
  const { col } = leaf;
  const value = row[col.key];
  if (col.type === 'check' || col.type === 'passfail') return value === leaf.value ? 'x' : '';
  if (col.type === 'timestamp') return value ? formatDateTime(value) : '';
  if (col.readOnly) return col.type === 'number' ? (value == null ? '' : formatQty(value)) : String(value ?? '');
  if (value == null || value === '') return '';
  if (col.type === 'select') return col.options.find((o) => o.value === value)?.label || '';
  if (col.type === 'date') return formatDate(value);
  if (col.type === 'number') return `${formatQty(value)}${col.unitKey && row[col.unitKey] ? ` ${row[col.unitKey]}` : ''}`;
  return String(value);
};

/** Tên cột lá cho dòng tiêu đề phẳng (Excel): "Nơi cung cấp · Tên cơ sở", "Kiểm tra cảm quan · Đạt". */
export const inspectionLeafLabels = (columns) =>
  buildHeader(columns).leaves.map((leaf) => {
    const base = leaf.col.group ? `${leaf.col.group} · ${leaf.col.label}` : leaf.col.label;
    return leaf.col.type === 'passfail' ? `${base} · ${leaf.text}` : base;
  });

/** Thông tin tiêu đề biểu mẫu để in: số hiệu, mẫu, tiêu đề, ngày. */
export const inspectionTitle = (tab, date, variant = 'main') => {
  const meta = variant === 'main' ? INSPECTION_FORMS[tab] : INSPECTION_VARIANT_FORMS[variant];
  return {
    decision: `Số: ${INSPECTION_DECISION}`,
    form: meta.form,
    title: meta.step ? `${meta.step}: ${meta.title}` : meta.title,
    part: meta.part,
    date: longDate(date),
  };
};

/** Tên các mẫu thức ăn trên một nhãn M4 nối với nhau bằng dấu này, giống bản in PMS. */
export const SAMPLE_DISH_SEPARATOR = '; ';

/** Thời gian lấy mẫu trên nhãn M4: có giờ thì in giờ; chưa có thì để trống giờ, phút nhưng đã in sẵn ngày của biên bản. */
export const sampleTakenText = (takenAt, date) => {
  if (takenAt) return formatDateTime(takenAt);
  const [y, m, d] = String(date).split('-');
  return y && m && d ? `…. giờ …… phút ….. ngày ${d} tháng ${m} năm ${y}` : '…. giờ …… phút ….. ngày …… tháng …… năm ……';
};

/** Dữ liệu nhãn M4: bữa, món theo M3 (thực đơn đã công bố); giờ lấy mẫu lấy từ sổ M5 của bữa nếu bếp đã ghi. */
export const serveLabelData = (serve, sample) => {
  const takenAt = new Map();
  (sample?.rows || []).forEach((row) => {
    if (row.takenAt && !takenAt.has(row.session)) takenAt.set(row.session, row.takenAt);
  });
  return {
    rows: (serve?.rows || []).map((row) => ({
      session: row.session,
      // Nhãn theo bữa: bỏ phần khối "· Nhà trẻ / Mẫu giáo" của dòng M3
      sessionLabel: MEAL_SESSION_LABELS[row.session] || row.sessionLabel,
      dishName: row.dishName,
      takenAt: takenAt.get(row.session) || '',
    })),
  };
};

/** M4: mỗi bữa một nhãn gồm tên các mẫu thức ăn và giờ lấy mẫu (BE ghi theo bữa, các món cùng một giờ). */
export const inspectionLabels = (data) => {
  const groups = new Map();
  data.rows.forEach((row) => {
    if (!groups.has(row.session))
      groups.set(row.session, { key: row.session, sessionLabel: row.sessionLabel, dishes: [], takenAt: row.takenAt });
    // Món chung của Nhà trẻ và Mẫu giáo chỉ ghi một lần trên nhãn
    const { dishes } = groups.get(row.session);
    if (!dishes.includes(row.dishName)) dishes.push(row.dishName);
  });
  return [...groups.values()];
};

/** Lý do chưa in được nhãn M4: mẫu chưa nấu thì chưa có gì để lấy, nên ngày sau hôm nay bị khóa; '' khi in được. */
export const labelPrintBlock = (date, today) => (date > today ? 'Chưa đến ngày lấy mẫu.' : '');

const LABELS_PER_SHEET = 4;

/** Tờ M4 luôn đủ 4 nhãn như mẫu PMS: thiếu thì chèn nhãn trống lên đầu để ghi tay. */
export const withBlankLabels = (labels) => [
  ...Array.from({ length: Math.max(LABELS_PER_SHEET - labels.length, 0) }, (_, index) => ({
    key: `blank-${index}`,
    sessionLabel: '',
    dishes: [],
    takenAt: '',
  })),
  ...labels,
];

const variantLabel = (tab, variant) => INSPECTION_PRINT_VARIANTS[tab].find((v) => v.key === variant)?.label || '';

/** Dòng cho file Excel: tiêu đề, phần đầu, bảng, người ký. Dòng tiêu đề bảng nằm ở `headerRow`. */
export const inspectionExportRows = (tab, data, { date, campusName, variant = 'main', sampleData } = {}) => {
  const head = inspectionTitle(tab, date, variant);
  const fileBase = `kiem-thuc-${tab}${variant === 'main' ? '' : `-${variant}`}-${date}`;
  const sheetName = variantLabel(tab, variant).replace(/[·]/g, '-').slice(0, 31);
  if (variant === 'label') {
    const intro = [[head.title], [`${head.decision} · ${head.form}`], [head.date]];
    return {
      rows: [
        ...intro,
        ['Bữa ăn', 'Tên mẫu thức ăn', 'Thời gian lấy mẫu'],
        ...withBlankLabels(inspectionLabels(data)).map((l) => [
          l.sessionLabel,
          l.dishes.join(SAMPLE_DISH_SEPARATOR),
          sampleTakenText(l.takenAt, date),
        ]),
      ],
      headerRow: intro.length,
      fileBase,
      sheetName,
    };
  }
  const columns = inspectionColumns(tab, variant);
  const { leaves } = buildHeader(columns);
  const rowsOut = inspectionRows(tab, variant, data, sampleData);
  const intro = [
    [head.title],
    [`${head.decision} · ${head.form}`],
    [head.date],
    ['Tên đơn vị', campusName || ''],
    ['Thời gian kiểm tra', data.header?.checkedAt ? formatDateTime(data.header.checkedAt) : ''],
    ['Địa điểm kiểm tra', data.header?.place || ''],
    ...(head.part ? [[head.part]] : []),
  ];
  const sig = data.signature && data.signature.valid !== false ? data.signature : null;
  const rows = [
    ...intro,
    ['TT', ...inspectionLeafLabels(columns)],
    ...rowsOut.map((row, index) => [index + 1, ...leaves.map((leaf) => inspectionCellText(leaf, row))]),
    [],
    ['Người kiểm tra', sig ? `${sig.signerName || '(ký tay trên bản in)'} — chốt lúc ${formatDateTime(sig.signedAt)}` : 'Chưa xác nhận'],
  ];
  return { rows, headerRow: intro.length, fileBase, sheetName };
};
