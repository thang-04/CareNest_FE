import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Save } from '@/components/ui/icons';
import { Button, DateInput, FormField, Modal, Spinner, StatCard, TextField } from '@/components';
import { WeekPicker } from '@/components/form/WeekPicker';
import { Tabs } from '@/components/ui/Tabs';
import { ForecastCountsTable, ForecastDryCard, ForecastLinesTable } from '@/components/kitchen/FreshForecastTables';
import { useToast } from '@/contexts/ToastContext';
import { freshGoodsApi } from '@/services/freshGoodsApi';
import { FORECAST_STATUS_LABELS, NOTE_MAX } from '@/models/kitchen/kitchenConstants';
import {
  PERIOD_FROM_PAST,
  countsToForm,
  emptyForecastForm,
  forecastInputKey,
  validateForecastForm,
  weekPeriod,
} from '@/utils/kitchen/freshGoodsForm';
import { overlapsRange } from '@/utils/kitchen/listFilters';
import { formatDate, formatWeekdayDate, isIsoDate, todayInput } from '@/utils/format';
import { addDays, schoolWeekStart, weekShortLabel } from '@/utils/week';

// Mã BE của kỳ dự trù sai; thứ tự ngày đã kiểm ở ô nhập nên còn lại là kỳ quá dài, câu của BE dài và gộp hai lỗi
const PERIOD_INVALID = 6041;
// Kỳ bắt đầu trước hôm nay: gắn vào ô Từ ngày thay vì lỗi chung
const PERIOD_FROM_PAST_CODE = 6052;

/**
 * Lập bản dự trù trong modal: chọn kỳ theo tuần (hoặc tùy chọn ngày), BE tính lượng thực phẩm ngay (xem trước, chưa lưu)
 * theo bản cân đối khẩu phần lần 1 của từng ngày; số trẻ dự kiến chỉ xem. Còn ngày có bữa chưa cân đối thì chưa lưu được.
 * Cột trái là đầu vào (kỳ, số trẻ, ghi chú), cột phải là kết quả BE tính.
 * Lưu thành bản Nháp rồi gọi `onSaved(id)` để mở bản vừa lập.
 */
export function FreshForecastCreateModal({ campusId, existing = [], onClose, onSaved }) {
  const toast = useToast();
  const navigate = useNavigate();
  const today = todayInput();
  const thisWeek = schoolWeekStart(today);
  const [form, setForm] = useState(() => ({ ...emptyForecastForm({ campusId, today: thisWeek }), ...weekPeriod(thisWeek, today) }));
  const [mode, setMode] = useState('this');
  const [week, setWeek] = useState(thisWeek);
  const [preview, setPreview] = useState(null); // { data, key } của lần tính gần nhất
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState('');
  const [view, setView] = useState('fresh');
  const lastRun = useRef(0);

  const data = preview?.data;
  const stale = !!preview && preview.key !== forecastInputKey(form);

  const setField = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined, _form: undefined }));
  };
  const pickWeek = (next) => {
    setWeek(next);
    setForm((f) => ({ ...f, ...weekPeriod(next, todayInput()) }));
  };
  const pickMode = (next) => {
    setMode(next);
    if (next === 'this') pickWeek(thisWeek);
    if (next === 'next') pickWeek(addDays(thisWeek, 7));
  };

  const inlineErrors = (err) => {
    if (err.errorCode === PERIOD_INVALID) return { periodTo: 'Kỳ dự trù tối đa 31 ngày' };
    if (err.errorCode === PERIOD_FROM_PAST_CODE) return { periodFrom: PERIOD_FROM_PAST };
    if (!err.details || typeof err.details !== 'object') return { _form: err.message };
    const details = err.details;
    return Object.keys(details).some((key) => key.startsWith('dryOrder.'))
      ? { ...details, _form: 'Lượng hàng khô gợi ý không hợp lệ. Bấm Tính lại trước khi lưu.' }
      : details;
  };

  const calculate = useCallback(async (input) => {
    const found = validateForecastForm(input, todayInput());
    setErrors(found);
    if (Object.keys(found).length) return;
    const run = ++lastRun.current;
    setBusy('preview');
    try {
      const result = await freshGoodsApi.previewForecast({ ...input, dryOrder: null });
      if (run !== lastRun.current) return;
      // Số trẻ dự kiến BE lấy theo bản cân đối lần 1, chỉ để xem
      const counts = countsToForm(result.counts);
      // Lượng hàng khô đặt lấy lại gợi ý của BE mỗi lần tính, vì phần thiếu đổi theo kỳ và số trẻ
      const dryOrder = result.dryOrder.map((line) => ({ food: line.food, purchaseQuantity: line.purchaseQuantity }));
      setForm((f) => ({ ...f, counts, dryOrder }));
      setPreview({ data: result, key: forecastInputKey({ ...input, counts }) });
    } catch (err) {
      // Lỗi hiện ngay tại ô trong hộp, không lặp thêm toast
      if (run === lastRun.current) setErrors(inlineErrors(err));
    } finally {
      if (run === lastRun.current) setBusy('');
    }
  }, []);

  // Đổi kỳ là tính lại ngay
  const formRef = useRef(form);
  formRef.current = form;
  useEffect(() => {
    if (isIsoDate(form.periodFrom) && isIsoDate(form.periodTo)) calculate(formRef.current);
  }, [form.periodFrom, form.periodTo, calculate]);

  // Báo sớm kỳ chồng bản đã có để khỏi bấm lưu rồi mới bị BE từ chối; BE vẫn là nơi chặn
  const overlap =
    isIsoDate(form.periodFrom) && isIsoDate(form.periodTo)
      ? existing.find((f) => overlapsRange(f.periodFrom, f.periodTo, form.periodFrom, form.periodTo))
      : undefined;

  const save = async () => {
    setBusy('save');
    try {
      const saved = await freshGoodsApi.saveForecast({ ...form, counts: null });
      toast.success('Đã lưu bản dự trù nháp.');
      onSaved(saved.id);
    } catch (err) {
      setErrors(inlineErrors(err));
      toast.error(err, 'Chưa lưu được bản dự trù');
      setBusy('');
    }
  };

  const nextWeek = addDays(thisWeek, 7);
  const modeLabel = (title, weekStart) => (
    <span className="kb-fcm__mode">
      {title}
      {weekStart && <span className="kb-fcm__mode-sub">{weekShortLabel(weekStart)}</span>}
    </span>
  );
  const modes = [
    { key: 'this', label: modeLabel('Tuần này', thisWeek) },
    { key: 'next', label: modeLabel('Tuần sau', nextWeek) },
    { key: 'week', label: modeLabel('Chọn tuần') },
    { key: 'custom', label: modeLabel('Tùy chọn ngày') },
  ];
  const periodError = errors.periodFrom || errors.periodTo;
  // Ngày học chưa có thực đơn không phải ngày có bữa
  const schoolDays = data ? data.days.filter((d) => !d.off && !d.menuMissing).length : 0;
  const unbalanced = data ? data.days.filter((d) => d.balanceMissing) : [];
  // Ngày học chưa có thực đơn: BE chặn lưu, không coi như ngày nghỉ
  const noMenu = data ? data.days.filter((d) => d.menuMissing) : [];
  const noMealDay = data ? !data.days.some((d) => !d.off && !d.menuMissing) : false;
  const menuBlocked = noMenu.length > 0 || noMealDay;
  const blocked = menuBlocked || unbalanced.length > 0;
  // Còn ngày chưa có thực đơn thì lượng hàng khô xem trước chưa có căn cứ: không hiện gợi ý
  const dryCount = menuBlocked ? 0 : (data?.dryLines?.length ?? 0);
  const views = data
    ? [
        { key: 'fresh', label: 'Hàng tươi cần đặt', count: data.lines.length },
        { key: 'dry', label: 'Hàng khô cần nhập thêm', count: dryCount },
      ]
    : [];

  // Dòng trạng thái ở chân hộp: nói rõ vì sao nút Lưu đang khóa
  let status = null;
  if (busy === 'preview') {
    status = (
      <span className="kb-fcm__status" role="status">
        <Spinner small /> Đang tính lượng thực phẩm…
      </span>
    );
  } else if (noMenu.length) {
    status = (
      <span className="kb-fcm__status kb-fcm__status--warn" role="status">
        <AlertTriangle size={16} /> Còn {noMenu.length} ngày học chưa có thực đơn
      </span>
    );
  } else if (noMealDay) {
    status = (
      <span className="kb-fcm__status kb-fcm__status--warn" role="status">
        <AlertTriangle size={16} /> Kỳ này không có ngày nào có bữa ăn
      </span>
    );
  } else if (unbalanced.length) {
    status = (
      <span className="kb-fcm__status kb-fcm__status--warn" role="status">
        <AlertTriangle size={16} /> Còn {unbalanced.length} ngày chưa cân đối khẩu phần lần 1
      </span>
    );
  } else if (data) {
    status = (
      <span className="kb-fcm__status kb-fcm__status--ok" role="status">
        <CheckCircle2 size={16} /> Bảng theo bản cân đối lần 1 của các ngày trong kỳ
      </span>
    );
  }

  return (
    <Modal
      open
      size="full"
      title="Lập bản dự trù"
      onClose={busy === 'save' ? undefined : onClose}
      closeOnBackdrop={false}
      footer={
        <>
          {status}
          <Button disabled={busy === 'save'} onClick={onClose}>
            Hủy
          </Button>
          <Button
            variant="primary"
            icon={Save}
            loading={busy === 'save'}
            disabled={!data || stale || blocked || !!overlap || busy === 'preview'}
            onClick={save}
          >
            Lưu nháp
          </Button>
        </>
      }
    >
      {errors._form && (
        <div className="alert alert--danger mb-16" role="alert">
          {errors._form}
        </div>
      )}
      {overlap && (
        <div className="alert alert--warning mb-16" role="alert">
          <div>{`Kỳ ${formatDate(overlap.periodFrom)} – ${formatDate(overlap.periodTo)} đã có bản dự trù (${FORECAST_STATUS_LABELS[overlap.status] || overlap.status})`}</div>
          <Button onClick={() => navigate(`/kitchen/forecast/${overlap.id}?campusId=${campusId}`)}>Mở bản dự trù đang có</Button>
        </div>
      )}
      <div className="kb-fcm">
        <aside className="kb-fcm__side" aria-label="Thông tin lập bản dự trù">
          <section className="kb-fcm__step">
            <h3 className="kb-fcm__step-title">
              <span className="kb-fcm__step-no">1</span> Kỳ dự trù<span className="req">*</span>
            </h3>
            <Tabs items={modes} value={mode} onChange={pickMode} ariaLabel="Chọn kỳ dự trù" variant="pill" className="kb-fcm__modes" />
            {mode === 'week' && <WeekPicker value={week} thisWeek={thisWeek} onChange={pickWeek} />}
            {mode === 'custom' && (
              <div className="kb-forecast-form__range">
                <FormField label="Từ ngày" required error={errors.periodFrom}>
                  <DateInput
                    value={form.periodFrom}
                    min={today}
                    max={isIsoDate(form.periodTo) ? form.periodTo : undefined}
                    onChange={(v) => setField('periodFrom', v)}
                  />
                </FormField>
                <FormField label="Đến ngày" required error={errors.periodTo}>
                  <DateInput
                    value={form.periodTo}
                    min={isIsoDate(form.periodFrom) ? form.periodFrom : todayInput()}
                    onChange={(v) => setField('periodTo', v)}
                  />
                </FormField>
              </div>
            )}
            {mode !== 'custom' && periodError && (
              <p className="field__error" role="alert">
                {periodError}
              </p>
            )}
            {!periodError && isIsoDate(form.periodFrom) && isIsoDate(form.periodTo) && (
              <p className="kb-fcm__period">
                {formatWeekdayDate(form.periodFrom)} – {formatWeekdayDate(form.periodTo)}
              </p>
            )}
          </section>

          <section className="kb-fcm__step">
            <h3 className="kb-fcm__step-title">
              <span className="kb-fcm__step-no">2</span> Số trẻ dự kiến
            </h3>
            {data ? (
              <>
                <ForecastCountsTable counts={form.counts} editable={false} />
                <p className="text-xs muted">
                  Số trẻ theo bản cân đối lần 1 (ngày đông nhất trong kỳ). Muốn đổi, sửa ở màn Cân đối khẩu phần.
                </p>
              </>
            ) : (
              <p className="text-sm muted">Chọn kỳ để hiện số trẻ theo nhóm tuổi.</p>
            )}
          </section>

          <section className="kb-fcm__step">
            <h3 className="kb-fcm__step-title">
              <span className="kb-fcm__step-no">3</span> Ghi chú
            </h3>
            <TextField
              value={form.note}
              maxLength={NOTE_MAX}
              error={errors.note}
              aria-label="Ghi chú bản dự trù"
              placeholder={`Không bắt buộc, tối đa ${NOTE_MAX} ký tự`}
              onChange={(e) => setField('note', e.target.value)}
            />
          </section>
        </aside>

        <div className={`kb-fcm__main ${stale ? 'kb-stale' : ''}`.trim()}>
          {data ? (
            <>
              <div className="kb-fcm__kpis">
                <StatCard tone="blue" icon={false} label="Ngày có bữa trong kỳ" value={schoolDays} />
                <StatCard tone="green" icon={false} label="Hàng tươi cần đặt" value={data.lines.length} />
                <StatCard tone="orange" icon={false} label="Hàng khô cần nhập thêm" value={dryCount} />
              </div>
              {noMenu.length > 0 && (
                <div className="alert alert--warning mb-16" role="alert">
                  <div>
                    <b>Chưa có thực đơn, chưa lưu được bản dự trù:</b>
                    <ul>
                      {noMenu.map((d) => (
                        <li key={d.date}>
                          {formatWeekdayDate(d.date)} · <Link to={`/menu/weekly?week=${schoolWeekStart(d.date)}`}>Lập thực đơn tuần</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
              {unbalanced.length > 0 && (
                <div className="alert alert--warning mb-16" role="alert">
                  <div>
                    <b>Chưa cân đối khẩu phần lần 1, chưa lưu được bản dự trù:</b>
                    <ul>
                      {unbalanced.map((d) => (
                        <li key={d.date}>
                          {formatWeekdayDate(d.date)} ·{' '}
                          <Link to={`/menu/nutrition?week=${schoolWeekStart(d.date)}&date=${d.date}`}>Cân đối ngày này</Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}
              <Tabs items={views} value={view} onChange={setView} ariaLabel="Kết quả dự trù" />
              {view === 'fresh' &&
                (data.lines.length ? (
                  <ForecastLinesTable forecast={data} />
                ) : (
                  <p className="muted">Kỳ này chưa có thực phẩm tươi cần đặt. Kiểm tra thực đơn của các ngày trong kỳ.</p>
                ))}
              {view === 'dry' &&
                (menuBlocked ? (
                  <p className="muted">Chưa tính hàng khô cần nhập thêm khi còn ngày học chưa có thực đơn.</p>
                ) : (
                  <ForecastDryCard forecast={data} className="kb-fcm__dry" />
                ))}
            </>
          ) : (
            <div className="kb-fcm__placeholder">
              {busy === 'preview' ? (
                <>
                  <Spinner small /> Đang tính lượng hàng tươi…
                </>
              ) : (
                'Chọn kỳ dự trù để xem lượng thực phẩm cần đặt.'
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
