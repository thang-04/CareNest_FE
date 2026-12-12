import { AlertCircle, CircleCheck, Info } from '@/components/ui/icons';
import { APPLIED_STRUCTURE_COLUMNS, DEFAULT_CONVERSION_FACTORS, quyDoiGam } from '@/utils/menu-planning/nutritionSetup';
import { DataTable, DecimalField, StatusBadge, Tooltip } from '@/components';

const TONE = { protein: 'p', lipid: 'l', glucid: 'g' };
const num = (v, digits = 0) => Number(v).toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const gram = (v) => num(v, 2);
// Tỷ lệ, hệ số: bỏ số 0 thừa (4,1 · 15 · 12,5)
const pct = (v) => Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const blank = (v) => v === '' || v == null;
// Mỗi chất một nhóm dòng: dòng Tổng, đạm và béo thêm dòng động vật / thực vật theo hệ số chia
const NUTRIENTS = [
  {
    key: 'protein',
    factor: 'proteinKcalPerG',
    parts: [
      { key: 'animalProteinG', label: 'Động vật', share: (f) => f.animalProteinShare },
      { key: 'plantProteinG', label: 'Thực vật', share: (f) => 1 - f.animalProteinShare },
    ],
  },
  {
    key: 'lipid',
    factor: 'lipidKcalPerG',
    parts: [
      { key: 'animalLipidG', label: 'Động vật', share: (f) => f.animalLipidShare },
      { key: 'plantLipidG', label: 'Thực vật', share: (f) => 1 - f.animalLipidShare },
    ],
  },
  { key: 'glucid', factor: 'glucidKcalPerG', grams: 'glucidG', parts: [] },
];
const labelOf = (key) => APPLIED_STRUCTURE_COLUMNS.find((c) => c.key === key)?.label;

function FactorTip({ factors }) {
  return (
    <span className="td-applied__tip">
      <b>Hệ số quy đổi</b>
      <span>
        Đạm {pct(factors.proteinKcalPerG)} · Béo {pct(factors.lipidKcalPerG)} · Bột đường {pct(factors.glucidKcalPerG)} kcal/g
      </span>
      <span>
        Đạm động vật / thực vật: {pct(factors.animalProteinShare * 100)}% / {pct((1 - factors.animalProteinShare) * 100)}%
      </span>
      <span>
        Béo động vật / thực vật: {pct(factors.animalLipidShare * 100)}% / {pct((1 - factors.animalLipidShare) * 100)}%
      </span>
      <span>Hệ số mặc định của hệ thống, không quy định trong Thông tư 28.</span>
    </span>
  );
}

/**
 * Cơ cấu áp dụng P:L:G và hàm lượng quy đổi trong một bảng: gõ tỷ lệ năng lượng là số gam ở hai mốc kcal của trường tính
 * lại ngay (xem trước, cùng công thức BE NUT-27). Rê số gam xem cách tính; tổng khác 100% thì chưa quy đổi.
 */
export function NutritionAppliedStructure({ applied, norms, kcal, factors, canEdit, error, onChange }) {
  const f = factors || DEFAULT_CONVERSION_FACTORS;
  const marks = (kcal || []).map((k) => (blank(k) ? null : Number(k)));
  const converted = marks.map((k) => (k == null ? null : quyDoiGam(k, applied, f)));
  const values = APPLIED_STRUCTURE_COLUMNS.map((c) => applied?.[c.key]);
  const total = values.some(blank) ? null : values.reduce((sum, v) => sum + Number(v), 0);
  const totalOk = total != null && Math.abs(total - 100) < 1e-9;

  const outside = (key) => {
    const [min, max] = norms?.[key] || [];
    const v = applied?.[key];
    if (blank(v)) return false;
    return (!blank(min) && Number(v) < Number(min)) || (!blank(max) && Number(v) > Number(max));
  };
  const totalGrams = (n, c) => (n.grams ? c[n.grams] : n.parts.reduce((sum, part) => sum + c[part.key], 0));
  // Ô gam của dòng Tổng (part bỏ trống) hoặc dòng động vật / thực vật; rê chuột xem cách tính
  const gramCell = (n, i, part) => {
    const c = converted[i];
    if (!c) return <span className="muted">—</span>;
    const sum = totalGrams(n, c);
    const value = part ? c[part.key] : sum;
    const formula = part
      ? `${gram(sum)} × ${pct(part.share(f) * 100)}% = ${gram(value)} g`
      : `${pct(marks[i])} × ${pct(applied[n.key])}% ÷ ${pct(f[n.factor])} = ${gram(value)} g`;
    return (
      <Tooltip content={formula}>
        <span className={`td-applied__gram ${part ? '' : 'td-applied__gram--total'}`} tabIndex={0}>
          {gram(value)}
          {!part && <small>g</small>}
        </span>
      </Tooltip>
    );
  };
  // Mỗi chất một dòng Tổng kèm các dòng động vật / thực vật; ô tên chất và ô tỷ lệ gộp dọc qua cả nhóm
  const rows = NUTRIENTS.flatMap((n) => [
    { key: n.key, n, span: n.parts.length + 1 },
    ...n.parts.map((part) => ({ key: part.key, n, part, span: 0 })),
  ]);
  const columns = [
    {
      key: 'name',
      header: (
        <>
          Chất dinh dưỡng
          <small className="td-applied__head-sub">khoảng cho phép</small>
        </>
      ),
      rowSpan: (r) => r.span,
      render: ({ n }) => {
        const [min, max] = norms?.[n.key] || [];
        const bad = outside(n.key);
        return (
          <>
            <span className="td-applied__name">
              <i className={`td-applied__dot td-applied__dot--${TONE[n.key]}`} aria-hidden="true" />
              {labelOf(n.key)}
            </span>
            <span className={`td-applied__range ${bad ? 'td-applied__bad' : ''}`}>
              {blank(min) || blank(max) ? '—' : `${bad ? 'ngoài khoảng ' : ''}${min}–${max}%`}
            </span>
          </>
        );
      },
    },
    {
      key: 'ratio',
      header: 'Tỷ lệ năng lượng',
      rowSpan: (r) => r.span,
      render: ({ n }) => {
        const invalid = !!error || outside(n.key);
        return (
          <span className={`input-unit td-applied__value ${invalid ? 'is-invalid' : ''}`}>
            <DecimalField
              value={applied?.[n.key] ?? ''}
              readOnly={!canEdit}
              aria-label={`Cơ cấu áp dụng ${labelOf(n.key).toLowerCase()}`}
              aria-invalid={invalid}
              aria-describedby={error ? 'applied-structure-error' : undefined}
              onChange={(v) => onChange(n.key, v)}
            />
            <span>%</span>
          </span>
        );
      },
    },
    {
      key: 'part',
      header: 'Phần',
      render: ({ part }) =>
        part ? (
          <span className="td-applied__part">
            {part.label} ({pct(part.share(f) * 100)}%)
          </span>
        ) : (
          <b>Tổng</b>
        ),
    },
    ...[0, 1].map((i) => ({
      key: `kcal${i}`,
      header: (
        <>
          {`${i ? 'Mức cao' : 'Mức thấp'} · ${marks[i] == null ? '—' : num(marks[i])} kcal`}
          <small className="td-applied__head-sub">gam / trẻ / ngày</small>
        </>
      ),
      className: 'num',
      render: ({ n, part }) => gramCell(n, i, part),
    })),
  ];

  return (
    <div className="td-applied">
      <div className="td-applied__summary">
        <b>Tổng tỷ lệ</b>
        {total == null ? (
          <span className="muted">—</span>
        ) : totalOk ? (
          <StatusBadge tone="green" icon={CircleCheck} label="100%" />
        ) : (
          <StatusBadge tone="red" icon={AlertCircle} label={`${pct(total)}% · cần đúng 100%`} />
        )}
        <Tooltip content={<FactorTip factors={f} />}>
          <span className="td-applied__factor" tabIndex={0}>
            <Info size={14} aria-hidden="true" /> Hệ số quy đổi
          </span>
        </Tooltip>
      </div>
      <DataTable columns={columns} rows={rows} rowKey="key" className="table--compact td-applied__table" />
      {error && (
        <p id="applied-structure-error" className="field__error td-applied__error" role="alert">
          {error}
        </p>
      )}
      <p className="td-applied__note">
        {totalOk ? 'Rê chuột vào số gam để xem cách tính.' : 'Tổng chưa đúng 100% nên chưa quy đổi ra gam.'}
      </p>
    </div>
  );
}
