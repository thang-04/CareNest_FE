import { History } from '@/components/ui/icons';
import { AGE_BLOCKS } from '@/models/ageGroupDisplay';
import { Switch } from '@/components/ui/Switch';
import { NutritionAppliedStructure } from '@/components/menu-planning/NutritionAppliedStructure';
import { NutritionConvertedTable } from '@/components/menu-planning/NutritionConvertedTable';
import { MEAL_SESSION_LABELS, SESSION_ORDER, formatMoney } from '@/models/menu-planning/menuPlanningConstants';
import { DAILY_KCAL_NORM, KCAL_NORM, SESSION_NORM_KEYS, STRUCTURE_NORM_COLUMNS } from '@/utils/menu-planning/nutritionSetup';
import { formatDate } from '@/utils/format';
import { Button, DataTable, TextField } from '@/components';

const NORM_TONE = { protein: 'td-col-p', lipid: 'td-col-l', glucid: 'td-col-g' };
// Nhu cầu cả ngày do người dùng nhập; năng lượng khuyến nghị và khoảng tỷ lệ P:L:G do hệ thống đặt theo Thông tư 28/2016 (chỉ xem)
const NORM_SECTIONS = [
  { key: 'daily', label: 'Nhu cầu năng lượng cả ngày (nhập)', rows: [DAILY_KCAL_NORM] },
  {
    key: 'school',
    label: 'Khuyến nghị tại trường theo Thông tư 28/2016 (hệ thống tính, chỉ xem)',
    rows: [
      { ...KCAL_NORM, derived: true },
      ...STRUCTURE_NORM_COLUMNS.map((c) => ({
        ...c,
        label: `Tỷ lệ năng lượng từ ${c.label.toLowerCase()}`,
        tone: NORM_TONE[c.key],
        derived: true,
      })),
    ],
  },
];

const money = (v) => (v === '' || Number.isNaN(Number(v)) ? v : Number(v).toLocaleString('vi-VN'));
const digits = (v) => v.replace(/\D/g, '');
// Giá suất ngày = tổng giá các bữa đã nhập (BE NUT-38 tính lại khi lưu); chưa nhập bữa nào thì giữ giá ngày nhập tay
const withSessionPrice = (x, session, value) => {
  x.sessionPrices = { ...x.sessionPrices, [session]: value };
  const set = Object.values(x.sessionPrices).filter((v) => v !== '' && v != null);
  if (set.length) x.price = String(set.reduce((sum, v) => sum + Number(v), 0));
};
const ErrorDot = () => <span className="td-tab-error" role="img" aria-label="có ô cần sửa" />;

function SetupSectionHeading({ number, title, description }) {
  return (
    <div className="td-setup-step-heading">
      <span aria-hidden="true">{number}</span>
      <div>
        <h3>{title}</h3>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}

export const rangeLabel = (values, suffix = '') =>
  values?.[0] !== '' && values?.[0] != null && values?.[1] !== '' && values?.[1] != null ? `${values[0]}–${values[1]}${suffix}` : '—';

export const versionState = (v, today) =>
  v.editable
    ? { tone: 'blue', label: 'Phiên bản chưa tới ngày hiệu lực' }
    : { tone: 'gray', label: v.effectiveFrom <= today ? 'Phiên bản đã có hiệu lực' : 'Chỉ xem' };

/** Ô số tối thiểu / tối đa của một chỉ số; chỉ xem thì hiện số. */
function MinMaxCells({ value = ['', ''], readOnly, label, invalid, max, onChange }) {
  const cell = (i) =>
    readOnly ? (
      <span>{value[i] === '' || value[i] == null ? '—' : value[i]}</span>
    ) : (
      <TextField
        type="number"
        min="0"
        max={max}
        className={`input td-norm__input ${invalid ? 'is-invalid' : ''}`}
        value={value[i] ?? ''}
        aria-label={`${label} ${i ? 'tối đa' : 'tối thiểu'}`}
        onChange={(e) => onChange(i ? [value[0], e.target.value] : [e.target.value, value[1]])}
      />
    );
  return (
    <>
      <td className={`num ${readOnly ? '' : 'td-norm__input-cell'}`}>{cell(0)}</td>
      <td className={`num ${readOnly ? '' : 'td-norm__input-cell'}`}>{cell(1)}</td>
    </>
  );
}

function NormTable({ norms, readOnly, errorOf, onChange }) {
  return (
    <div className="table-wrap">
      <table className="table table--grid table--compact td-norm td-norm--rows">
        <thead>
          <tr>
            <th>Chỉ số</th>
            <th className="num">Tối thiểu</th>
            <th className="num">Tối đa</th>
            <th>Đơn vị</th>
          </tr>
        </thead>
        {NORM_SECTIONS.map((s) => (
          <tbody key={s.key}>
            <tr className="td-nutrient-table__group">
              <th scope="colgroup" colSpan={4}>
                {s.label}
              </th>
            </tr>
            {s.rows.map((c) => {
              const error = errorOf(c.key);
              return (
                <tr key={c.key}>
                  <th scope="row" className={c.tone}>
                    {c.label}
                    {error && <span className="field__error">{error}</span>}
                  </th>
                  <MinMaxCells
                    value={norms[c.key]}
                    readOnly={readOnly || c.derived}
                    label={c.label}
                    invalid={!!error}
                    max={c.max}
                    onChange={(v) => onChange(c.key, v)}
                  />
                  <td className="muted">{c.unit}</td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
    </div>
  );
}

/**
 * Danh sách nhóm tuổi bên trái (như danh sách Mẫu thực đơn ngày): tên, độ tuổi, giá suất, trạng thái; nhóm có ô lỗi hiện chấm đỏ.
 */
export function NutritionGroupList({ items, value, onChange }) {
  const blocks = AGE_BLOCKS.map((block) => ({
    ...block,
    items: items.filter((it) => !!it.nursery === (block.key === 'NURSERY')),
  })).filter((block) => block.items.length);
  return (
    <section className="card td-tpl-list td-age-list" aria-label="Nhóm tuổi">
      <div className="card__header">
        <h2 className="card__title">Nhóm tuổi</h2>
        <span className="td-age-list__count" aria-label={`${items.length} nhóm tuổi`}>
          {items.length}
        </span>
      </div>
      <ul className="td-tpl-rows">
        {blocks.map((block) => (
          <li key={block.key}>
            <h3 className="card__header text-sm">{block.label}</h3>
            <ul className="td-tpl-rows">
              {block.items.map((it) => (
                <li key={it.key}>
                  <button
                    type="button"
                    className="td-tpl-row td-setup-row"
                    aria-current={it.key === value ? 'true' : undefined}
                    onClick={() => onChange(it.key)}
                  >
                    <span className="td-age-list__heading">
                      <span className="td-tpl-row__name">
                        {it.name} {it.hasError && <ErrorDot />}
                      </span>
                      <span
                        className={`td-age-list__status-dot ${it.status.tone === 'green' ? 'td-age-list__status-dot--on' : 'td-age-list__status-dot--off'}`}
                        role="img"
                        aria-label={it.status.label}
                        title={it.status.label}
                      />
                    </span>
                    {it.range && <span className="td-age-list__range">{it.range}</span>}
                    {it.price && <span className="td-age-list__price">{it.price}</span>}
                  </button>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Chi tiết một nhóm tuổi trong một thẻ: đầu thẻ (tên, lịch sử, áp dụng) → giá suất và nhu cầu năng lượng → bảng định mức
 * (năng lượng, khoảng P:L:G) → cơ cấu áp dụng → hàm lượng quy đổi tại trường. Chỉ hiển thị và gửi ô sửa; kiểm hợp lệ ở trang.
 */
export function NutritionSetupGroup({ group: g, info, childCount, setup, usesApi, canEdit, err, setGroup, onHistory }) {
  const upcoming = !usesApi && setup?.upcoming;
  const errorOf = (k) => err(`${g.ageGroupId}.${k}`);
  const priceError = errorOf('price');
  const priceErrorId = `nutrition-price-${g.ageGroupId}-error`;
  const sessions = SESSION_ORDER.filter((s) => (g.meals || []).some((m) => m.code === s));
  const bySession = Object.values(g.sessionPrices || {}).some((v) => v !== '' && v != null);

  return (
    <section className="card td-setup-detail">
      <div className="card__header">
        <div>
          <h2 className="card__title">{info.short}</h2>
          <span className="td-setup-detail__meta">
            {info.range && <span className="td-setup-age-badge">{info.range}</span>}
            <span className="text-sm muted">{childCount ?? '—'} trẻ</span>
          </span>
        </div>
        <div className="row td-card-tools">
          <Button variant="link" className="text-sm" onClick={onHistory}>
            <History size={15} /> {usesApi ? 'Lịch sử phiên bản' : 'Lịch sử giá'}
          </Button>
          {
            <span className="row td-switch-row fw-600 text-sm">
              Áp dụng
              <Switch
                checked={g.enabled}
                disabled={!canEdit}
                label={`Áp dụng ${info.short}`}
                onChange={(v) => setGroup(g.ageGroupId, (x) => (x.enabled = v))}
              />
            </span>
          }
        </div>
      </div>

      {!g.enabled ? (
        <p className="card__body td-muted-line">Nhóm này đang tắt: không dùng khi soạn thực đơn.</p>
      ) : (
        <>
          <div className="card__section td-setup-grid">
            <section className="td-setup-step">
              <SetupSectionHeading
                number="01"
                title="Suất ăn và nhu cầu năng lượng"
                description="Thông tin áp dụng cho một trẻ trong một ngày."
              />
              <div className="table-wrap">
                <table className="table table--grid table--compact td-setup-input-table">
                  <thead>
                    <tr>
                      <th>Chỉ tiêu</th>
                      <th className="center">Mức thiết lập</th>
                      <th className="center">Đơn vị</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <th scope="row">Giá suất ăn / trẻ / ngày</th>
                      <td className="center">
                        {canEdit && !bySession ? (
                          <TextField
                            className="input td-setup-table-input"
                            inputMode="numeric"
                            value={money(g.price)}
                            aria-label={`Giá suất ăn một ngày ${info.short}`}
                            aria-invalid={!!priceError}
                            aria-describedby={priceError ? priceErrorId : undefined}
                            onChange={(e) => setGroup(g.ageGroupId, (x) => (x.price = digits(e.target.value)))}
                          />
                        ) : (
                          <b className="nowrap">{g.price ? Number(g.price).toLocaleString('vi-VN') : '—'}</b>
                        )}
                        {bySession && <span className="td-setup-table__note">Bằng tổng giá các bữa bên dưới.</span>}
                        {priceError && (
                          <span id={priceErrorId} className="field__error td-setup-table__error" role="alert">
                            {priceError}
                          </span>
                        )}
                        {upcoming && (
                          <span className="td-setup-table__note">
                            Giá mới {formatMoney(upcoming.price)} từ {formatDate(upcoming.effectiveFrom)}
                          </span>
                        )}
                      </td>
                      <td className="center">đ</td>
                    </tr>
                    {sessions.length > 1 &&
                      sessions.map((s) => {
                        const error = errorOf(`sessionPrices.${s}`);
                        return (
                          <tr key={s}>
                            <th scope="row" className="td-setup-sub">
                              Giá {MEAL_SESSION_LABELS[s]?.toLowerCase() || s}
                            </th>
                            <td className="center">
                              {canEdit ? (
                                <TextField
                                  className="input td-setup-table-input"
                                  inputMode="numeric"
                                  placeholder="Không tách"
                                  value={money(g.sessionPrices?.[s] ?? '')}
                                  aria-label={`Giá ${MEAL_SESSION_LABELS[s] || s} ${info.short}`}
                                  aria-invalid={!!error}
                                  onChange={(e) => setGroup(g.ageGroupId, (x) => withSessionPrice(x, s, digits(e.target.value)))}
                                />
                              ) : (
                                <b className="nowrap">{g.sessionPrices?.[s] ? formatMoney(Number(g.sessionPrices[s])) : '—'}</b>
                              )}
                              {error && (
                                <span className="field__error td-setup-table__error" role="alert">
                                  {error}
                                </span>
                              )}
                            </td>
                            <td className="center">đ</td>
                          </tr>
                        );
                      })}
                    <tr>
                      <th scope="row">Phí dịch vụ / trẻ / ngày</th>
                      <td className="center">
                        {canEdit ? (
                          <TextField
                            className="input td-setup-table-input"
                            inputMode="numeric"
                            value={money(g.serviceFee ?? '')}
                            aria-label={`Phí dịch vụ một ngày ${info.short}`}
                            aria-invalid={!!errorOf('serviceFee')}
                            onChange={(e) => setGroup(g.ageGroupId, (x) => (x.serviceFee = digits(e.target.value)))}
                          />
                        ) : (
                          <b className="nowrap">{formatMoney(Number(g.serviceFee) || 0)}</b>
                        )}
                        {errorOf('serviceFee') && (
                          <span className="field__error td-setup-table__error" role="alert">
                            {errorOf('serviceFee')}
                          </span>
                        )}
                      </td>
                      <td className="center">đ</td>
                    </tr>
                    <tr>
                      <th scope="row">Biên tiền cho phép (đạt tiền)</th>
                      <td className="center">
                        {canEdit ? (
                          <TextField
                            className="input td-setup-table-input"
                            type="number"
                            min={0}
                            max={100}
                            step="0.5"
                            value={g.budgetTolerancePct ?? ''}
                            aria-label={`Biên tiền cho phép ${info.short}`}
                            aria-invalid={!!errorOf('budgetTolerancePct')}
                            onChange={(e) => setGroup(g.ageGroupId, (x) => (x.budgetTolerancePct = e.target.value))}
                          />
                        ) : (
                          <b className="nowrap">±{Number(g.budgetTolerancePct ?? 5).toLocaleString('vi-VN')}</b>
                        )}
                        {errorOf('budgetTolerancePct') && (
                          <span className="field__error td-setup-table__error" role="alert">
                            {errorOf('budgetTolerancePct')}
                          </span>
                        )}
                        <span className="td-setup-table__note">
                          Tiền thực phẩm lệch ngân sách (giá suất − phí dịch vụ) trong biên này thì đạt.
                        </span>
                      </td>
                      <td className="center">%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            <section className="td-setup-step">
              <SetupSectionHeading
                number="02"
                title="Khoảng định mức dinh dưỡng"
                description="Nhập nhu cầu cả ngày; năng lượng khuyến nghị và khoảng tỷ lệ cập nhật sau khi lưu. Thực đơn được đánh giá theo khoảng này."
              />
              <NormTable
                norms={{ ...g.norms, [DAILY_KCAL_NORM.key]: g.dailyKcal }}
                readOnly={!canEdit}
                errorOf={(k) => errorOf(k === DAILY_KCAL_NORM.key ? k : `norms.${k}`)}
                onChange={(k, v) => setGroup(g.ageGroupId, (x) => (k === DAILY_KCAL_NORM.key ? (x.dailyKcal = v) : (x.norms[k] = v)))}
              />
            </section>
            <SessionKcalSection group={g} sessions={sessions} canEdit={canEdit} errorOf={errorOf} setGroup={setGroup} />
            <section className="td-setup-step">
              <SetupSectionHeading
                number="04"
                title="Cơ cấu áp dụng P:L:G"
                description="Nhập tỷ lệ năng lượng từ đạm, béo và đường; tổng ba tỷ lệ phải bằng 100%."
              />
              <NutritionAppliedStructure
                applied={g.applied}
                canEdit={canEdit}
                error={errorOf('applied')}
                onChange={(k, v) => setGroup(g.ageGroupId, (x) => (x.applied[k] = v))}
              />
            </section>
            <section className="td-setup-step">
              <SetupSectionHeading
                number="05"
                title="Hàm lượng quy đổi tại trường"
                description="Xem giá trị ước tính tại hai mốc năng lượng đã thiết lập."
              />
              <NutritionConvertedTable kcal={g.norms.kcal} applied={g.applied} factors={setup?.factors} />
            </section>
          </div>
        </>
      )}
    </section>
  );
}

/**
 * Tỷ lệ năng lượng từng bữa (% nhu cầu cả ngày). Ô để trống thì BE chấm theo khoảng mặc định của khối (NUT-37, số BE trả
 * trong `sessionKcalDefaults`, hiện làm gợi ý); "Đặt về mặc định" xóa số đã nhập của mọi bữa.
 */
function SessionKcalSection({ group: g, sessions, canEdit, errorOf, setGroup }) {
  if (!sessions.length) return null;
  const defaults = g.sessionKcalDefaults || {};
  const customised = sessions.some((s) => (g.norms[SESSION_NORM_KEYS[s]] || []).some((v) => v !== '' && v != null));
  const reset = () =>
    setGroup(g.ageGroupId, (x) => {
      sessions.forEach((s) => (x.norms[SESSION_NORM_KEYS[s]] = ['', '']));
    });
  const setBound = (s, i, value) =>
    setGroup(g.ageGroupId, (x) => {
      const key = SESSION_NORM_KEYS[s];
      const next = [...(x.norms[key] || ['', ''])];
      next[i] = value;
      x.norms[key] = next;
    });
  return (
    <section className="td-setup-step">
      <SetupSectionHeading
        number="03"
        title="Tỷ lệ năng lượng từng bữa"
        description="% nhu cầu năng lượng cả ngày của mỗi bữa. Để trống thì dùng mặc định theo khối tuổi."
      />
      <DataTable
        className="td-setup-input-table td-skcal__table"
        rowKey="session"
        rows={sessions.map((s) => ({ session: s }))}
        empty={{ title: 'Nhóm chưa có bữa' }}
        columns={[
          {
            key: 'session',
            header: 'Bữa',
            render: ({ session }) => {
              const [dMin, dMax] = defaults[session] || [];
              return (
                <>
                  {MEAL_SESSION_LABELS[session] || session}
                  <span className="td-setup-sub__hint">{dMin == null ? 'Không có mặc định' : `Mặc định ${dMin}–${dMax}%`}</span>
                </>
              );
            },
          },
          ...[0, 1].map((i) => ({
            key: i ? 'max' : 'min',
            header: i ? 'Đến (%)' : 'Từ (%)',
            className: 'center',
            render: ({ session }) => {
              const key = SESSION_NORM_KEYS[session];
              const v = (g.norms[key] || ['', ''])[i];
              const preset = (defaults[session] || [])[i];
              const error = i === 1 && errorOf(`norms.${key}`);
              const label = MEAL_SESSION_LABELS[session] || session;
              return (
                <>
                  {canEdit ? (
                    <TextField
                      className="input td-setup-table-input"
                      type="number"
                      min={0}
                      max={100}
                      value={v}
                      placeholder={preset == null ? '' : String(preset)}
                      aria-label={`${label} ${i ? 'đến' : 'từ'} (%)`}
                      aria-invalid={!!errorOf(`norms.${key}`)}
                      onChange={(e) => setBound(session, i, e.target.value)}
                    />
                  ) : (
                    <b className="nowrap">{v === '' ? '—' : v}</b>
                  )}
                  {error && (
                    <span className="field__error td-setup-table__error" role="alert">
                      {error}
                    </span>
                  )}
                </>
              );
            },
          })),
        ]}
      />
      {canEdit && customised && (
        <Button variant="link" className="text-sm" onClick={reset}>
          Đặt về mặc định
        </Button>
      )}
    </section>
  );
}
