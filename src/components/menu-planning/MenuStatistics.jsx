import { DataTable } from '@/components';
import { Checkbox } from '@/components/form/Checkbox';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Tooltip } from '@/components/ui/Tooltip';
import { NormStatusChip } from '@/components/menu-planning/MenuBadges';
import { MEAL_SESSION_LABELS, SESSION_ORDER, formatMoney } from '@/models/menu-planning/menuPlanningConstants';

/*
 * Bảng dinh dưỡng một trẻ của một ngày thực đơn (BE `POST /nutrition/menu-statistics`): so định mức gam/P:L:G.
 * Mọi số và trạng thái đạt/thấp/cao do BE tính; màn chỉ định dạng số và tô chip theo `status` BE trả.
 */
const num = (v, digits = 1) => (v == null || v === '' ? '—' : Number(v).toLocaleString('vi-VN', { maximumFractionDigits: digits }));
const range = (row, suffix = '', digits = 1) =>
  row?.min == null ? 'Chưa đặt' : `${num(row.min, digits)}–${num(row.max, digits)}${suffix}`;
// Căn cứ chấm hiện trong bóng chữ thay cho dòng khoảng riêng (chốt 04/12/2026); max 100% = chỉ có cận dưới
const standardText = (row, unit, digits = 1) => {
  if (row?.min == null) return null;
  if (unit === '%' && Number(row.max) >= 100) return `≥ ${num(row.min, digits)}%`;
  return `${num(row.min, digits)}–${num(row.max, digits)}${unit}`;
};
// Bóng chữ ngắn một dòng, lời thường, không dùng thuật ngữ "cơ cấu áp dụng" (chốt 04/12/2026)
const gramStandard = (row, unit, digits) => {
  const norm = standardText(row, unit, digits);
  return norm ? `cần ${norm}` : 'chưa đặt định mức';
};
// `applied` (BE) = % calo trường đặt ở Định mức dinh dưỡng; lượng cần tính theo mức này
const neededText = (row) => (row?.applied == null ? 'Trường chưa đặt mục tiêu' : `Mục tiêu trường đặt: ${num(row.applied)}% calo`);
// Ô chưa có số liệu ("—") không gắn bóng chữ
const pfcStandard = (row) => {
  if (row?.percent == null) return null;
  // Mục tiêu trường đặt đã nằm ở bóng chữ dòng "Tỷ lệ đạt theo chất" ⇒ ở đây chỉ ghi khoảng chuẩn cho ngắn
  const range = standardText(row, '%', 0);
  return range ? `cần ${range} calo` : 'chưa có chuẩn';
};
const originStandard = (row, nutrient) => {
  const range = standardText(row, '%', 0);
  return row?.percent == null || !range ? null : `cần ${range} tổng ${nutrient}`;
};

const GRAM_KEYS = ['animalProteinG', 'plantProteinG', 'animalLipidG', 'plantLipidG', 'glucidG'];

// Chip có nền + icon để không chỉ dựa vào màu chữ (DESIGN.md §3.2): đạt xanh, thấp đỏ, vượt cam
const CHIP = {
  OK: { tone: 'ok', icon: '✓', label: 'Đạt', tip: 'Đạt chuẩn' },
  LOW: { tone: 'low', icon: '↓', label: 'Thấp', tip: 'Thấp hơn chuẩn' },
  HIGH: { tone: 'high', icon: '↑', label: 'Cao', tip: 'Cao hơn chuẩn' },
};

/**
 * Giá trị có đánh giá: chip nền theo `status` BE (OK/LOW/HIGH); trạng thái khác hiện số thường.
 * `standard` = căn cứ chấm (định mức, khoảng chuẩn, cơ cấu) hiện trong bóng chữ khi rê chuột, Tab tới hoặc chạm.
 */
export function NormValue({ status, standard, children }) {
  const chip = CHIP[status];
  if (!chip) {
    if (!standard) return <>{children}</>;
    return (
      <Tooltip content={standard}>
        <span className="td-nhint" tabIndex={0}>
          {children}
        </span>
      </Tooltip>
    );
  }
  const body = (
    <span
      className={`td-nchip td-nchip--${chip.tone}`}
      tabIndex={standard ? 0 : undefined}
      title={standard ? undefined : `${chip.label} so với chuẩn`}
    >
      <span className="td-nchip__icon" aria-hidden="true">
        {chip.icon}
      </span>
      {children}
      <span className="sr-only"> ({chip.label} so với chuẩn)</span>
    </span>
  );
  return standard ? <Tooltip content={`${chip.tip} · ${standard}`}>{body}</Tooltip> : body;
}

/** Chú giải dạng chip, cùng kiểu với ô trong bảng. */
export function NormLegend() {
  return (
    <p className="td-daynut__legend text-sm" aria-label="Chú giải">
      <NormValue status="OK">Đạt chuẩn</NormValue>
      <NormValue status="LOW">Thấp hơn chuẩn</NormValue>
      <NormValue status="HIGH">Cao hơn chuẩn</NormValue>
    </p>
  );
}

// Tên ngắn của chỉ tiêu cho dòng tóm tắt "Cần sửa"
const SUMMARY_LABELS = {
  kcal: 'Calo',
  protein: 'Tỷ lệ đạm',
  lipid: 'Tỷ lệ béo',
  glucid: 'Tỷ lệ đường',
  animalProteinG: 'Đạm ĐV',
  plantProteinG: 'Đạm TV',
  animalLipidG: 'Béo ĐV',
  plantLipidG: 'Béo TV',
  glucidG: 'Đường (g)',
  animalProteinShare: 'Đạm ĐV/tổng đạm',
  animalLipidShare: 'Béo ĐV/tổng béo',
};

// Các chỉ tiêu BE đã chấm (kể cả calo từng bữa) cho dòng tóm tắt và chip đầu thẻ
const summaryItems = (evaluation) => {
  const rows = (evaluation?.rows || []).filter((r) => SUMMARY_LABELS[r.key] && CHIP[r.status]);
  const sessions = (evaluation?.sessions || []).filter((s) => CHIP[s.status]);
  return [
    ...rows.map((r) => ({ key: r.key, label: SUMMARY_LABELS[r.key], status: r.status })),
    ...sessions.map((s) => ({ key: `s-${s.session}`, label: `Calo ${MEAL_SESSION_LABELS[s.session] || s.session}`, status: s.status })),
  ];
};

/**
 * Chip đầu thẻ theo `status` BE. BE chỉ xét chỉ tiêu chính; tỷ lệ ĐV/TV, tỷ lệ từng loại, calo từng bữa chỉ cảnh báo
 * ⇒ status OK mà còn mục chưa đạt thì ghi rõ "Đạt chỉ tiêu chính", không để chip "Trong định mức" cạnh dòng "Cần sửa".
 */
export function EvaluationChip({ evaluation }) {
  if (!evaluation?.status) return null;
  const pending = summaryItems(evaluation).filter((i) => i.status !== 'OK').length;
  if (evaluation.status === 'OK' && pending > 0) return <StatusBadge tone="orange" label={`Đạt chỉ tiêu chính · ${pending} mục cần xem`} />;
  return <NormStatusChip status={evaluation.status} />;
}

/** Dòng tóm tắt đầu bảng: "Đạt x/y chỉ tiêu · Cần sửa: …". */
export function NormSummary({ evaluation }) {
  const items = summaryItems(evaluation);
  if (!items.length) return null;
  const failed = items.filter((i) => i.status !== 'OK');
  return (
    <div className="td-nsum" role="status">
      <span className="td-nsum__count">
        Đạt <b>{items.length - failed.length}</b>/{items.length} chỉ tiêu
      </span>
      {failed.length > 0 ? (
        <>
          <span className="td-nsum__sep" aria-hidden="true">
            ·
          </span>
          <span>Cần sửa:</span>
          {failed.map((i) => (
            <NormValue key={i.key} status={i.status}>
              {i.label}
            </NormValue>
          ))}
        </>
      ) : (
        <NormValue status="OK">Đạt tất cả</NormValue>
      )}
    </div>
  );
}

/**
 * Tick chọn bữa để tính (như PMS "Bữa phụ sáng / Bữa chính"): bỏ tick bữa nào thì BE chấm lại theo các bữa còn tick,
 * định mức và ngân sách thu theo bữa (NUT-38). Phải còn ít nhất một bữa. `value` null = mọi bữa.
 */
export function SessionFilter({ sessions, value, onChange, disabled }) {
  const served = SESSION_ORDER.filter((s) => sessions.includes(s));
  if (served.length < 2) return null;
  const chosen = value || served;
  const toggle = (s) => {
    const next = chosen.includes(s) ? chosen.filter((x) => x !== s) : served.filter((x) => x === s || chosen.includes(x));
    if (!next.length) return;
    onChange(next.length === served.length ? null : next);
  };
  return (
    <fieldset className="td-sfilter" disabled={disabled}>
      <legend className="td-sfilter__legend text-sm">Tính theo bữa</legend>
      {served.map((s) => {
        // Bữa duy nhất còn tick thì khóa, không để bấm mà không có phản hồi
        const only = chosen.length === 1 && chosen[0] === s;
        return (
          <label key={s} className="checkbox td-sfilter__item" title={only ? 'Phải chọn ít nhất một bữa' : undefined}>
            <Checkbox checked={chosen.includes(s)} disabled={only} onChange={() => toggle(s)} />
            {MEAL_SESSION_LABELS[s] || s}
          </label>
        );
      })}
    </fieldset>
  );
}

/** Bảng dinh dưỡng: tổng, định mức gam/ngày (hàm lượng quy đổi, BE NUT-34), tỷ lệ đạt, nguồn gốc (NUT-37), P:L:G. */
export function StatisticsNutrition({ stats }) {
  const ev = stats.evaluation || {};
  const t = ev.totals || {};
  const row = Object.fromEntries((ev.rows || []).map((r) => [r.key, r]));
  // Chưa có định lượng món thì tổng là "—" (thiếu dữ liệu), không hiện 0 như số thật; "Chưa đặt" chỉ dành cho thiếu định mức
  const noQuantity = !stats.ingredients?.length;
  const values = [t.animalProtein, t.plantProtein, t.animalLipid, t.plantLipid, t.glucid];
  const budget = stats.foodBudget ?? stats.mealPrice;
  const attainment = (r, unit, digits) => {
    if (r?.attainment == null) return '—';
    return (
      <NormValue status={r.status} standard={gramStandard(r, unit, digits)}>
        {r.attainment}
      </NormValue>
    );
  };
  return (
    <div className="table-wrap">
      <table className="table table--grid table--compact td-stat-table">
        <thead>
          <tr>
            <th rowSpan={2}>Một trẻ / ngày</th>
            <th colSpan={2} className="center td-col-p">
              Đạm (g)
            </th>
            <th colSpan={2} className="center td-col-l">
              Béo (g)
            </th>
            <th rowSpan={2} className="num td-col-g">
              Đường (g)
            </th>
            <th rowSpan={2} className="num">
              Calo (kcal)
            </th>
            <th rowSpan={2} className="money">
              Tiền ăn 1 trẻ
            </th>
          </tr>
          <tr>
            <th className="num td-col-p">Động vật</th>
            <th className="num td-col-p">Thực vật</th>
            <th className="num td-col-l">Động vật</th>
            <th className="num td-col-l">Thực vật</th>
          </tr>
        </thead>
        <tbody>
          <tr className="fw-600">
            <td>Tổng cộng</td>
            {values.map((v, i) => (
              <td key={i} className="num">
                {noQuantity ? '—' : num(v)}
              </td>
            ))}
            {/* Trạng thái đạt nằm ở dòng "Tỷ lệ đạt"; ô tổng không tô màu để khỏi lẫn với chip vượt/thấp */}
            <td className="num">{noQuantity ? '—' : num(t.kcal)}</td>
            <td className="money nowrap">{noQuantity ? '—' : formatMoney(stats.costPerChild)}</td>
          </tr>
          <tr>
            <td>Định mức một ngày</td>
            {GRAM_KEYS.map((k) => (
              <td key={k} className="num nowrap">
                {range(row[k], '', 2)}
              </td>
            ))}
            <td className="num nowrap">{range(row.kcal)}</td>
            <td className="money nowrap">{budget == null ? 'Chưa đặt' : formatMoney(budget)}</td>
          </tr>
          <tr>
            <td>Tỷ lệ đạt từng loại (%)</td>
            {GRAM_KEYS.map((k) => (
              <td key={k} className="num">
                {attainment(row[k], ' g', 2)}
              </td>
            ))}
            <td className="num">{attainment(row.kcal, ' kcal')}</td>
            <td className="money nowrap">
              {stats.mealPrice == null || noQuantity ? '—' : `Chênh ${formatMoney(Number(budget) - Number(stats.costPerChild || 0))}`}
            </td>
          </tr>
          {/* NUT-37: chuẩn nguồn gốc (BE min/max) nằm trong bóng chữ; phần thực vật là phần còn lại */}
          <tr>
            <td>Động vật – thực vật (%)</td>
            <td className="num">
              <NormValue status={row.animalProteinShare?.status} standard={originStandard(row.animalProteinShare, 'đạm')}>
                {num(row.animalProteinShare?.percent)}
              </NormValue>
            </td>
            <td className="num">{num(row.plantProteinG?.percent)}</td>
            <td className="num">
              <NormValue status={row.animalLipidShare?.status} standard={originStandard(row.animalLipidShare, 'béo')}>
                {num(row.animalLipidShare?.percent)}
              </NormValue>
            </td>
            <td className="num">{num(row.plantLipidG?.percent)}</td>
            <td colSpan={3} />
          </tr>
          {/* Gộp động vật + thực vật: tổng gam của chất so lượng chất cần theo năng lượng và cơ cấu áp dụng (BE `attainment`) */}
          <tr>
            <td>Tỷ lệ đạt theo chất (%)</td>
            {[row.protein, row.lipid, row.glucid].map((r, i) => (
              <td key={i} colSpan={i < 2 ? 2 : 1} className={i < 2 ? 'center' : 'num'}>
                <NormValue standard={r?.attainment == null ? null : neededText(r)}>{num(r?.attainment, 0)}</NormValue>
              </td>
            ))}
            <td colSpan={2} />
          </tr>
          {/* NUT-24, NUT-33: màu chấm theo khoảng chuẩn (Thông tư 28/2016), không theo cơ cấu áp dụng; khoảng chuẩn nằm trong bóng chữ */}
          <tr>
            <td>Tỷ lệ P : L : G thực tế (%)</td>
            <td colSpan={2} className="center">
              <NormValue status={row.protein?.status} standard={pfcStandard(row.protein)}>
                {num(row.protein?.percent)}
              </NormValue>
            </td>
            <td colSpan={2} className="center">
              <NormValue status={row.lipid?.status} standard={pfcStandard(row.lipid)}>
                {num(row.lipid?.percent)}
              </NormValue>
            </td>
            <td className="num">
              <NormValue status={row.glucid?.status} standard={pfcStandard(row.glucid)}>
                {num(row.glucid?.percent)}
              </NormValue>
            </td>
            <td colSpan={2} />
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const SESSION_KCAL_COLUMNS = [
  { key: 'session', header: 'Bữa ăn', render: (s) => MEAL_SESSION_LABELS[s.session] || s.session },
  { key: 'kcal', header: 'Calo (kcal)', className: 'num', render: (s) => num(s.kcal) },
  {
    key: 'percent',
    header: '% nhu cầu cả ngày',
    className: 'num',
    render: (s) => <NormValue status={s.status}>{num(s.percent)}</NormValue>,
  },
  {
    key: 'norm',
    header: (
      <span title="Để trống ở Định mức dinh dưỡng thì dùng mặc định theo khối tuổi">
        Định mức (%) <span className="text-xs muted">ⓘ</span>
      </span>
    ),
    className: 'num nowrap',
    render: (s) => (s.min == null ? 'Chưa đặt' : `${num(s.min, 0)}–${num(s.max, 0)}`),
  },
];

/** Đánh giá calo từng bữa (BE `evaluation.sessions`): calo, % nhu cầu cả ngày so khoảng % của bữa. */
export function SessionKcalTable({ evaluation }) {
  const sessions = SESSION_ORDER.map((s) => (evaluation?.sessions || []).find((x) => x.session === s)).filter(Boolean);
  if (!sessions.length) return null;
  return (
    <div className="td-skcal">
      <h3 className="td-skcal__title">Đánh giá calo từng bữa</h3>
      <DataTable columns={SESSION_KCAL_COLUMNS} rows={sessions} rowKey="session" empty={{ title: 'Chưa có số liệu' }} />
    </div>
  );
}
