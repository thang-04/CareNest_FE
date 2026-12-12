import { Fragment, useEffect, useState } from 'react';
import { ExternalLink, Question, Save, X } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useSchoolYear } from '@/contexts/SchoolYearContext';
import { AGE_BLOCKS } from '@/models/ageGroupDisplay';
import { useToast } from '@/contexts/ToastContext';
import { useCatalogAccess, useNutritionSetups } from '@/hooks/menu-planning/useMenuPlanning';
import { catalogUsesApi, saveNutritionSetups } from '@/services/menu-planning/menuPlanningService';
import { PageHeader } from '@/components/ui/PageHeader';
import { usePageReadOnly } from '@/contexts/PageReadOnlyContext';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { SidePanel } from '@/components/ui/SidePanel';
import { Tabs } from '@/components/ui/Tabs';
import { RowActions } from '@/components/ui/RowActions';
import { FormField } from '@/components/form/FormField';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { NutritionGroupList, NutritionSetupGroup, rangeLabel, versionState } from '@/components/menu-planning/NutritionSetupGroup';
import { addDays, formatMoney } from '@/models/menu-planning/menuPlanningConstants';
import { NUTRITION_BASIS_FIGURES, NUTRITION_LEGAL_DOCS, NUTRITION_PILOT_NOTE } from '@/models/menu-planning/nutritionBasis';
import { hasErrors, validateNutritionSetup } from '@/utils/menu-planning/menuPlanningValidation';
import {
  APPLIED_STRUCTURE_COLUMNS,
  changedSetupGroups,
  priceStatus,
  setupErrorSummary,
  setupGroupInfo,
  toSetupForm,
  toSetupPayload,
} from '@/utils/menu-planning/nutritionSetup';
import { setupCrumbs } from '@/utils/menu-planning/breadcrumbs';
import { clickableRowProps } from '@/utils/clickableRow';
import { formatDate, todayInput } from '@/utils/format';
import '@/styles/modules/menu-planning.css';
import { Button, DataTable, TextAreaField, TextField } from '@/components';

const TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'meals', label: 'Định mức dinh dưỡng' },
];
const isSet = (range) => rangeLabel(range) !== '—';
// Cơ cấu áp dụng hiển thị Đạm–Béo–Đường, ví dụ 14–36–50%
const appliedLabel = (applied) => {
  const values = APPLIED_STRUCTURE_COLUMNS.map((c) => applied?.[c.key]);
  return values.some((v) => v === '' || v == null) ? '—' : `${values.join('–')}%`;
};
// Trạng thái áp dụng do Hiệu trưởng bật/tắt; ngày hiệu lực thuộc phiên bản định mức.
const groupStatus = (g) => {
  if (!g.enabled) return { tone: 'gray', label: 'Không áp dụng' };
  return { tone: 'green', label: 'Đang áp dụng' };
};

function VersionHistory({ versions, today }) {
  if (!versions?.length) return <EmptyState title="Chưa có phiên bản cấu hình" />;
  return (
    <ul className="td-price-history">
      {versions.map((v) => {
        const state = versionState(v, today);
        return (
          <li key={v.id}>
            <b className="nowrap">{v.price == null ? '—' : formatMoney(v.price)}</b>
            <span>Từ {formatDate(v.effectiveFrom)}</span>
            <span className="text-sm muted">{v.norms.kcal ? `${rangeLabel(v.norms.kcal)} kcal` : 'Chưa đặt định mức'}</span>
            <StatusBadge tone={state.tone} label={state.label} />
          </li>
        );
      })}
    </ul>
  );
}

/** Bước 1 của luồng dinh dưỡng: bữa ăn, đơn giá từng bữa và khoảng định mức một ngày cho mỗi nhóm tuổi. */
export default function NutritionSetupPage() {
  const { schoolYear } = useSchoolYear();
  // Đổi năm phải bỏ cả form, nhóm đang xem và hộp xác nhận của năm trước.
  return <NutritionSetupForYear key={schoolYear} schoolYear={schoolYear} />;
}

function NutritionSetupForYear({ schoolYear }) {
  const { user } = useAuth();
  const toast = useToast();
  // Nối BE ⇒ quyền sửa theo MEAL_CONFIG_MANAGE (chỉ HT, NUT-17); PHT chỉ xem
  const access = useCatalogAccess();
  const { reason: viewOnlyReason } = usePageReadOnly();
  // Nhóm tuổi theo năm học chọn ở header, khớp màn Nhóm tuổi & lớp
  const { items, loading, error, reload } = useNutritionSetups({ schoolYearId: schoolYear });
  const today = todayInput();
  const [tab, setTab] = useState('overview');
  const [form, setForm] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState({});
  const [confirm, setConfirm] = useState(false);
  const [historyOf, setHistoryOf] = useState(null);
  const [basisOpen, setBasisOpen] = useState(false);
  const [groupKey, setGroupKey] = useState(null);
  const canEdit = access.canConfigureMeals;
  // Nối BE: mỗi nhóm tuổi có các bản cấu hình theo ngày hiệu lực; bữa ăn chỉnh ở Cấu hình trường; không có bật/tắt nhóm
  const usesApi = catalogUsesApi();
  const tomorrow = addDays(today, 1);
  const hasVersions = items.some((s) => s.versions?.length);
  const firstDate = usesApi && hasVersions ? tomorrow : today;
  const validateOpts = usesApi ? { mealsReadOnly: true, minDate: hasVersions ? tomorrow : undefined } : {};
  const tabs = TABS;

  // Dữ liệu tải lại nền không ghi đè khi đang sửa dở
  useEffect(() => {
    if (!dirty) setForm(items.length ? toSetupForm(items, today) : null);
  }, [items, dirty, today]);

  if (loading || access.loading) return <LoadingState />;

  const header = (
    <>
      <PageHeader
        crumbs={setupCrumbs()}
        title="Định mức dinh dưỡng"
        readOnly={!canEdit}
        actions={
          form && (
            <div className="page__actions">
              {dirty && <span className="text-sm muted">Có thay đổi chưa lưu</span>}
              {canEdit && (
                <Button icon={X} disabled={!dirty} onClick={() => cancel()}>
                  Hủy
                </Button>
              )}
              <Button
                variant="primary"
                icon={Save}
                disabled={!dirty}
                disabledReason={canEdit ? undefined : viewOnlyReason}
                onClick={() => submit()}
              >
                Lưu
              </Button>
            </div>
          )
        }
      />
    </>
  );

  if (error)
    return (
      <div className="page">
        {header}
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  if (!form)
    return (
      <div className="page">
        {header}
        <div className="card">
          <EmptyState title="Chưa có nhóm tuổi" description="Nhóm tuổi lấy từ Cấu hình trường. Thêm nhóm tuổi ở đó rồi quay lại." />
        </div>
      </div>
    );

  const baseline = toSetupForm(items, today);
  const withoutStatus = (f) => JSON.stringify({ basis: f.basis, groups: f.groups.map(({ enabled, originalEnabled, ...g }) => g) });
  const statusOnly = usesApi && withoutStatus(form) === withoutStatus(baseline);
  // Bảng Tổng quan hiện số đang sửa ⇒ đánh dấu nhóm chưa lưu để không bị hiểu là đã lưu
  const unsaved = dirty ? changedSetupGroups(form, baseline) : new Set();
  const errors = { ...(submitted ? validateNutritionSetup(form, today, validateOpts) : {}), ...serverErrors };
  const err = (k) => errors[k];
  const groupHasError = (id) => Object.keys(errors).some((k) => k.startsWith(`${id}.`));
  const update = (fn) => {
    setForm((f) => fn(structuredClone(f)));
    setDirty(true);
    setServerErrors({});
  };
  const setGroup = (ageGroupId, fn) =>
    update((f) => {
      fn(f.groups.find((g) => g.ageGroupId === ageGroupId));
      return f;
    });
  const openGroup = (ageGroupId) => {
    setGroupKey(ageGroupId);
    setTab('meals');
  };
  const cancel = () => {
    setForm(toSetupForm(items, today));
    setDirty(false);
    setSubmitted(false);
    setServerErrors({});
  };
  // Kiểm các ô trên bảng trước; ngày áp dụng và lý do nhập trong hộp xác nhận
  const submit = () => {
    if (statusOnly) {
      setConfirm(true);
      return;
    }
    setSubmitted(true);
    const tableErrors = validateNutritionSetup({ ...form, effectiveFrom: firstDate }, today, validateOpts);
    const badKeys = Object.keys(tableErrors);
    if (badKeys.length) {
      // Chuyển tới nhóm tuổi đầu tiên có ô lỗi để thấy ngay ô cần sửa
      const firstBad = form.groups.find((g) => badKeys.some((k) => k.startsWith(`${g.ageGroupId}.`)));
      if (firstBad) openGroup(firstBad.ageGroupId);
      toast.error(setupErrorMessage(tableErrors), 'Chưa lưu được');
      return;
    }
    if (usesApi) {
      // Mặc định: ngày của bản chưa hiệu lực sớm nhất (sửa thẳng bản đó), không có thì bản mới từ ngày mai
      const upcoming = items
        .flatMap((s) => s.versions || [])
        .filter((v) => v.editable)
        .map((v) => v.effectiveFrom)
        .sort()[0];
      setForm((f) => ({ ...f, effectiveFrom: upcoming || firstDate }));
    }
    setConfirm(true);
  };
  const save = async () => {
    if (!statusOnly && hasErrors(validateNutritionSetup(form, today, validateOpts))) return;
    try {
      await saveNutritionSetups({ ...toSetupPayload(form, baseline.basis), statusOnly }, user);
      toast.success('Đã lưu thiết lập dinh dưỡng.');
      setDirty(false);
      setSubmitted(false);
      setConfirm(false);
      reload();
    } catch (e) {
      if (e.details) setServerErrors(e.details);
      // Lỗi ngày áp dụng / lý do sửa ngay trong hộp; lỗi khác đóng hộp để sửa trên bảng
      if (!e.details?.effectiveFrom && !e.details?.reason) setConfirm(false);
      const summary = e.details ? setupErrorSummary(Object.keys(e.details), form.groups, (id) => groupInfo(id).short, e.details) : '';
      toast.error(summary ? `Kiểm tra lại – ${summary}.` : e, 'Không lưu được thay đổi');
    }
  };

  const setupOf = (ageGroupId) => items.find((s) => s.ageGroupId === ageGroupId);
  const groupInfo = (ageGroupId) => setupGroupInfo(setupOf(ageGroupId), ageGroupId);
  // Nêu đúng nhóm, ô và lý do (kể cả nhóm chưa mở tới); ô sai không phải lúc nào cũng là thiếu nên không ghi "Còn thiếu"
  const setupErrorMessage = (tableErrors) => {
    const keys = Object.keys(tableErrors);
    const summary = setupErrorSummary(keys, form.groups, (id) => groupInfo(id).short, tableErrors);
    if (!summary) return 'Hãy kiểm tra các ô được đánh dấu.';
    const missingPrice = keys.some((k) => k.endsWith('.price'));
    return `Cần sửa – ${summary}.${missingPrice ? ' Nhập giá hoặc tắt Áp dụng với nhóm chưa dùng.' : ''}`;
  };
  const historyGroup = historyOf && setupOf(historyOf);
  const childCountOf = (ageGroupId) => setupOf(ageGroupId)?.childCount;
  const activeGroup = form.groups.find((g) => g.ageGroupId === groupKey) || form.groups[0];
  const blocks = AGE_BLOCKS.map((block) => ({
    ...block,
    groups: form.groups.filter((g) => groupInfo(g.ageGroupId).nursery === (block.key === 'NURSERY')),
  })).filter((block) => block.groups.length);
  return (
    <div className="page">
      {header}
      <div className="td-setup-bar">
        <Tabs items={tabs} value={tab} onChange={setTab} variant="pill" ariaLabel="Phần thiết lập" />
        <Button variant="link" onClick={() => setBasisOpen(true)}>
          <Question size={16} /> Căn cứ và hướng dẫn tổ chức bữa ăn
        </Button>
      </div>

      {tab === 'overview' ? (
        <section className="card td-overview">
          <div className="td-overview__head">
            <div>
              <h2>Tổng quan theo nhóm tuổi</h2>
            </div>
          </div>
          <div className="table-wrap">
            <table className="table table--grid table--wrap-head td-overview__table">
              <thead>
                <tr>
                  {/* Tổng quan chỉ giữ thông tin để chọn nhóm; khoảng P:L:G và gam quy đổi xem ở tab chi tiết. */}
                  <th className="td-sticky-first">Tên nhóm tuổi</th>
                  <th>Độ tuổi</th>
                  <th className="nowrap">Cơ cấu áp dụng</th>
                  <th className="num">Calo cả ngày</th>
                  <th className="num">Calo khuyến nghị</th>
                  <th className="money">Giá suất / ngày</th>
                  <th className="center">Trạng thái</th>
                  {canEdit && <th className="cell--actions">Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {blocks.map((block) => (
                  <Fragment key={block.key}>
                    <tr className="td-nutrient-table__group">
                      <th scope="colgroup" colSpan={canEdit ? 8 : 7}>
                        {block.label}
                      </th>
                    </tr>
                    {block.groups.map((g) => {
                      const info = groupInfo(g.ageGroupId);
                      const { upcoming } = priceStatus(setupOf(g.ageGroupId)?.prices, g.ageGroupId, today);
                      return (
                        <tr key={g.ageGroupId} className="row-click" {...clickableRowProps(() => openGroup(g.ageGroupId))}>
                          <td className="td-sticky-first">
                            <strong>{info.name}</strong>
                          </td>
                          <td className="nowrap text-2">{info.range || '—'}</td>
                          <td className="nowrap">{appliedLabel(g.applied)}</td>
                          <td className="num nowrap">{isSet(g.dailyKcal) ? `${rangeLabel(g.dailyKcal)} kcal` : '—'}</td>
                          <td className="num nowrap">{isSet(g.norms.kcal) ? `${rangeLabel(g.norms.kcal)} kcal` : '—'}</td>
                          <td className="money">
                            <div className="td-overview__price">
                              <strong>{g.price ? formatMoney(Number(g.price)) : 'Chưa thiết lập'}</strong>
                              {upcoming && (
                                <span className="text-xs text-2">
                                  Giá mới {formatMoney(upcoming.price)} từ {formatDate(upcoming.effectiveFrom)}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="center">
                            <div className="td-overview__status">
                              <StatusBadge {...groupStatus(g)} />
                              {unsaved.has(g.ageGroupId) && <StatusBadge tone="orange" label="Chưa lưu" />}
                            </div>
                          </td>
                          {canEdit && (
                            <td className="cell--actions">
                              <RowActions
                                edit={{ onClick: () => openGroup(g.ageGroupId) }}
                                name={info.short}
                                menu={[
                                  {
                                    label: g.enabled ? 'Ngừng áp dụng' : 'Áp dụng',
                                    onClick: () => setGroup(g.ageGroupId, (x) => (x.enabled = !x.enabled)),
                                  },
                                ]}
                              />
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        // Danh sách nhóm tuổi bên trái, chi tiết nhóm đang chọn bên phải trong một thẻ
        <div className="td-tpl-split td-setup-split">
          <NutritionGroupList
            value={activeGroup.ageGroupId}
            onChange={setGroupKey}
            items={form.groups.map((g) => {
              const info = groupInfo(g.ageGroupId);
              return {
                key: g.ageGroupId,
                name: info.short,
                range: info.range,
                nursery: info.nursery,
                price: g.enabled && g.price ? `${formatMoney(Number(g.price))} / ngày` : '',
                status: groupStatus(g),
                hasError: groupHasError(g.ageGroupId),
              };
            })}
          />
          <NutritionSetupGroup
            key={activeGroup.ageGroupId}
            group={activeGroup}
            info={groupInfo(activeGroup.ageGroupId)}
            childCount={childCountOf(activeGroup.ageGroupId)}
            setup={{
              versions: setupOf(activeGroup.ageGroupId)?.versions,
              factors: setupOf(activeGroup.ageGroupId)?.factors,
              upcoming: priceStatus(setupOf(activeGroup.ageGroupId)?.prices, activeGroup.ageGroupId, today).upcoming,
            }}
            usesApi={usesApi}
            canEdit={canEdit}
            today={today}
            err={err}
            setGroup={setGroup}
            onHistory={() => setHistoryOf(activeGroup.ageGroupId)}
            onBasis={() => setBasisOpen(true)}
          />
        </div>
      )}

      <ConfirmationModal
        open={confirm}
        title="Lưu thiết lập dinh dưỡng"
        message={
          statusOnly
            ? 'Cập nhật trạng thái áp dụng khi soạn thực đơn ngay sau khi lưu.'
            : usesApi
              ? 'Giá suất ăn và định mức đã đổi được lưu thành bản cấu hình áp dụng từ ngày bạn chọn. Bản đã áp dụng giữ nguyên.'
              : 'Định mức và bữa ăn áp dụng ngay cho các kiểm tra thực đơn. Giá đã đổi áp dụng từ ngày bạn chọn.'
        }
        confirmLabel="Lưu"
        onConfirm={save}
        onClose={() => setConfirm(false)}
      >
        <div className="td-confirm-fields">
          {!statusOnly && (
            <FormField label={usesApi ? 'Áp dụng từ ngày' : 'Giá mới áp dụng từ ngày'} required error={err('effectiveFrom')}>
              <TextField
                type="date"
                className="input"
                min={firstDate}
                value={form.effectiveFrom}
                onChange={(e) => update((f) => ({ ...f, effectiveFrom: e.target.value }))}
              />
            </FormField>
          )}
          {!usesApi && (
            <FormField label="Lý do thay đổi" error={err('reason')} hint="Bắt buộc khi sửa giá đã áp dụng">
              <TextField
                className="input"
                maxLength={200}
                value={form.reason}
                onChange={(e) => update((f) => ({ ...f, reason: e.target.value }))}
              />
            </FormField>
          )}
        </div>
      </ConfirmationModal>

      <SidePanel open={basisOpen} title="Căn cứ và hướng dẫn tổ chức bữa ăn" onClose={() => setBasisOpen(false)}>
        <div className="td-basis">
          <section className="td-basis__block" aria-label="Văn bản đang có hiệu lực">
            <h3 className="td-basis__title">Văn bản đang có hiệu lực</h3>
            <ul className="td-basis__docs">
              {NUTRITION_LEGAL_DOCS.map((d) => (
                <li key={d.code}>
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="td-basis__link">
                    {d.code} ({d.date}) <ExternalLink size={14} aria-hidden="true" />
                  </a>
                  <span>{d.title}</span>
                  <span className="text-xs muted">{d.scope}</span>
                </li>
              ))}
            </ul>
          </section>
          <DataTable
            className="table--compact td-basis__figures"
            rowKey="key"
            rows={NUTRITION_BASIS_FIGURES}
            columns={[
              { key: 'label', header: 'Chỉ số' },
              { key: 'nursery', header: 'Nhà trẻ' },
              { key: 'preschool', header: 'Mẫu giáo' },
            ]}
          />
          <p className="text-sm muted td-basis__note">{NUTRITION_PILOT_NOTE}</p>
          <ul className="td-guide text-sm">
            <li>Giá suất ăn, phí dịch vụ và biên tiền do trường quyết định, không có định mức của Bộ.</li>
            <li>
              Năng lượng khuyến nghị tại trường và khoảng đạm, béo, bột đường do hệ thống đặt theo văn bản trên; thực đơn được chấm theo
              khoảng này.
            </li>
            <li>
              Hệ số quy đổi gam (4,1 – 9,3 – 4,1 kcal/g; chia động vật/thực vật 60/40, 70/30) là mặc định của hệ thống, không quy định trong
              văn bản.
            </li>
            <li>Bữa thêm chọn "Tính suất theo" một bữa gốc để lấy số suất khi đi chợ.</li>
          </ul>
          {canEdit ? (
            <FormField label="Căn cứ riêng của trường" hint="Lưu cùng thiết lập khi bấm Lưu">
              <TextAreaField
                className="textarea"
                rows={3}
                maxLength={300}
                placeholder="Số hiệu, tên văn bản của trường hoặc địa phương"
                value={form.basis}
                onChange={(e) => update((f) => ({ ...f, basis: e.target.value }))}
              />
            </FormField>
          ) : (
            <p>
              <b>Căn cứ riêng của trường:</b> {form.basis || 'Chưa nhập.'}
            </p>
          )}
        </div>
      </SidePanel>

      <SidePanel
        open={!!historyGroup}
        title={`${usesApi ? 'Lịch sử phiên bản' : 'Lịch sử giá'} · ${historyGroup ? groupInfo(historyOf).short : ''}`}
        onClose={() => setHistoryOf(null)}
      >
        {usesApi ? (
          <VersionHistory versions={historyGroup?.versions} today={today} />
        ) : historyGroup?.prices.length ? (
          <ul className="td-price-history">
            {historyGroup.prices.map((p) => (
              <li key={p.id}>
                <b className="nowrap">{formatMoney(p.price)}</b>
                <span>
                  {formatDate(p.effectiveFrom)} – {p.effectiveTo ? formatDate(p.effectiveTo) : 'nay'}
                </span>
                {p.note && <span className="text-sm muted">{p.note}</span>}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Chưa có lịch sử giá" />
        )}
      </SidePanel>
    </div>
  );
}
