import { Info } from '@/components/ui/icons';
import { APPLIED_STRUCTURE_COLUMNS, DEFAULT_CONVERSION_FACTORS, quyDoiGam } from '@/utils/menu-planning/nutritionSetup';
import { DataTable, DecimalField, Tooltip } from '@/components';

const TONE = { protein: 'p', lipid: 'l', glucid: 'g' };
const num = (v, digits = 0) => Number(v).toLocaleString('vi-VN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const gram = (v) => (v == null ? '—' : num(v, 2));
// Tỷ lệ, hệ số: bỏ số 0 thừa (4,1 · 15 · 12,5)
const pct = (v) => Number(v).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
const blank = (v) => v === '' || v == null;
// Dòng chất chính kèm dòng chia động vật / thực vật; số gam của dòng chính = tổng hai dòng con
const ROWS = [
  { key: 'protein', grams: ['animalProteinG', 'plantProteinG'] },
  { key: 'animalProteinG', parent: 'protein', label: 'động vật', share: (f) => f.animalProteinShare },
  { key: 'plantProteinG', parent: 'protein', label: 'thực vật', share: (f) => 1 - f.animalProteinShare },
  { key: 'lipid', grams: ['animalLipidG', 'plantLipidG'] },
  { key: 'animalLipidG', parent: 'lipid', label: 'động vật', share: (f) => f.animalLipidShare },
  { key: 'plantLipidG', parent: 'lipid', label: 'thực vật', share: (f) => 1 - f.animalLipidShare },
  { key: 'glucid', grams: ['glucidG'] },
  { key: 'total' },
];
const FACTOR_OF = { protein: 'proteinKcalPerG', lipid: 'lipidKcalPerG', glucid: 'glucidKcalPerG' };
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
 * lại ngay (xem trước, cùng công thức BE NUT-27). Rê ô gam xem cách tính; tổng khác 100% thì chưa quy đổi.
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
  const gramsAt = (row, i) => {
    const c = converted[i];
    if (!c) return null;
    return row.parent ? c[row.key] : row.grams.reduce((sum, k) => sum + c[k], 0);
  };
  const formula = (row, i) => {
    const k = marks[i];
    const nutrient = row.parent || row.key;
    const base = `${pct(k)} × ${pct(applied[nutrient])}% ÷ ${pct(f[FACTOR_OF[nutrient]])}`;
    return row.parent ? `${base} × ${pct(row.share(f) * 100)}%` : base;
  };
  const gramCell = (row, i) => {
    if (row.key === 'total') return null;
    const value = gramsAt(row, i);
    if (value == null) return <span className="muted">—</span>;
    return (
      <Tooltip content={`${formula(row, i)} = ${gram(value)} g`}>
        <span className="td-applied__gram" tabIndex={0}>
          {gram(value)}
        </span>
      </Tooltip>
    );
  };

  const columns = [
    {
      key: 'label',
      header: 'Chất dinh dưỡng',
      render: (row) => {
        if (row.key === 'total') return <b>Tổng</b>;
        if (row.parent) return <span className="td-applied__sub">· {row.label}</span>;
        return <b className={`td-applied__label td-col-${TONE[row.key]}`}>{labelOf(row.key)}</b>;
      },
    },
    {
      key: 'ratio',
      header: 'Tỷ lệ năng lượng',
      className: 'num',
      render: (row) => {
        if (row.parent) return null;
        if (row.key === 'total')
          return (
            <b className={totalOk ? 'td-applied__ok' : total == null ? 'muted' : 'td-applied__bad'}>
              {total == null ? '—' : `${pct(total)}%`}
            </b>
          );
        const label = labelOf(row.key);
        const invalid = !!error || outside(row.key);
        return (
          <span className={`input-unit td-applied__value ${invalid ? 'is-invalid' : ''}`}>
            <DecimalField
              className="td-applied__input"
              value={applied?.[row.key] ?? ''}
              readOnly={!canEdit}
              aria-label={`Cơ cấu áp dụng ${label.toLowerCase()}`}
              aria-invalid={invalid}
              aria-describedby={error ? 'applied-structure-error' : undefined}
              onChange={(v) => onChange(row.key, v)}
            />
            <span>%</span>
          </span>
        );
      },
    },
    {
      key: 'range',
      header: 'Khoảng cho phép',
      className: 'num',
      render: (row) => {
        if (row.parent) return null;
        if (row.key === 'total') return <span className="muted">cần 100%</span>;
        const [min, max] = norms?.[row.key] || [];
        if (blank(min) || blank(max)) return <span className="muted">—</span>;
        return <span className={outside(row.key) ? 'td-applied__bad' : 'muted'}>{`${min}–${max}%`}</span>;
      },
    },
    ...[0, 1].map((i) => ({
      key: `kcal${i}`,
      header: (
        <>
          {marks[i] == null ? `${i ? 'Đến' : 'Từ'} — kcal (g)` : `${i ? 'Đến' : 'Từ'} ${num(marks[i])} kcal (g)`}
          {i === 1 && (
            <Tooltip content={<FactorTip factors={f} />}>
              <span className="td-applied__factor" tabIndex={0} aria-label="Hệ số quy đổi">
                <Info size={14} aria-hidden="true" />
              </span>
            </Tooltip>
          )}
        </>
      ),
      className: 'num',
      render: (row) => gramCell(row, i),
    })),
  ];

  return (
    <div className="td-applied">
      <DataTable columns={columns} rows={ROWS} rowKey="key" className="table--compact td-applied__table" />
      {error && (
        <p id="applied-structure-error" className="field__error td-applied__error" role="alert">
          {error}
        </p>
      )}
      <p className="td-applied__note">
        Số gam / trẻ / ngày tính ngay khi gõ, tại hai mốc năng lượng khuyến nghị tại trường. Rê chuột vào ô gam để xem cách tính, vào biểu
        tượng ⓘ ở tiêu đề cột để xem hệ số quy đổi.
      </p>
    </div>
  );
}
