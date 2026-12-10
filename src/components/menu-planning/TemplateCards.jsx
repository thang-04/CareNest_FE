import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Baby,
  Copy,
  Eye,
  NotebookPen,
  PauseCircle,
  Pencil,
  Plus,
  RotateCcw,
  School,
  Search,
  Soup,
  Sun,
  Sunset,
} from '@/components/ui/icons';
import { RowMenu } from '@/components/ui/RowMenu';
import { usePageReadOnly } from '@/contexts/PageReadOnlyContext';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/States';
import { Tabs } from '@/components/ui/Tabs';
import { Pagination, paginate } from '@/components/ui/Pagination';
import { RecordStatusBadge } from '@/components/menu-planning/MenuBadges';
import { TemplateKindModal } from '@/components/menu-planning/TemplateKindModal';
import { TemplatePreviewModal } from '@/components/menu-planning/TemplatePreviewModal';
import { useToast } from '@/contexts/ToastContext';
import { useMenuTemplates } from '@/hooks/menu-planning/useMenuTemplates';
import { menuTemplateApi } from '@/services/menuTemplateApi';
import {
  MEAL_BLOCK_LABELS,
  MEAL_SESSION,
  MEAL_SESSION_LABELS,
  RECORD_STATUS,
  SESSION_ORDER,
} from '@/models/menu-planning/menuPlanningConstants';
import {
  TEMPLATE_KIND_LABELS,
  dayItems,
  groupTemplatesByBlock,
  hasTemplateDays,
  itemsBySession,
  templateKind,
} from '@/utils/menu-planning/menuTemplateGrid';
import { normalizeText } from '@/utils/format';
import { Button, TextField } from '@/components';

const SHOWN_DISHES = 3;
const MEAL_ICONS = { [MEAL_SESSION.MORNING]: Sun, [MEAL_SESSION.LUNCH]: Soup, [MEAL_SESSION.AFTERNOON]: Sunset };
const BLOCK_ICONS = { NURSERY: Baby, KINDERGARTEN: School };

/** Một bữa của thẻ: icon + tên bữa, món là các viên nhỏ, quá 4 món gộp thành "+n". */
function MealRow({ session, items }) {
  const Icon = MEAL_ICONS[session] || Soup;
  const names = items.map((i) => i.dishName).filter(Boolean);
  const rest = names.length - SHOWN_DISHES;
  return (
    <li className="td-tpl-meal">
      <span className="td-tpl-meal__icon" aria-hidden="true">
        <Icon size={16} />
      </span>
      <div className="td-tpl-meal__body">
        <b className="td-tpl-meal__label">{MEAL_SESSION_LABELS[session] || session}</b>
        <span className="td-tpl-meal__dishes">
          {names.slice(0, SHOWN_DISHES).map((name, i) => (
            <span key={`${name}-${i}`} className="td-tpl-dish">
              {name}
            </span>
          ))}
          {rest > 0 && <span className="td-tpl-dish td-tpl-dish--more">+{rest}</span>}
        </span>
      </div>
    </li>
  );
}

/** Tiêu đề nhóm khối ở tab "Tất cả": icon khối + tên + tổng số mẫu của khối. */
function BlockHead({ group, total }) {
  const Icon = BLOCK_ICONS[group.key] || School;
  return (
    <h2 className="td-tpl-block__head">
      <span className="td-tpl-card__avatar" aria-hidden="true">
        <Icon size={18} />
      </span>
      {group.label}
      <span className="chip">{total} mẫu</span>
    </h2>
  );
}

function TemplateCard({ template: t, canCreate, onOpen, onDuplicate, onToggleStatus }) {
  // Bộ 4 tuần: thẻ chỉ tóm tắt ngày đầu của bộ (Tuần 1 · Thứ Hai), không gộp cả 4 tuần
  const days = hasTemplateDays(t.items);
  const first = [...t.items].sort((a, b) => a.weekNo - b.weekNo || a.weekday - b.weekday)[0];
  const bySession = itemsBySession(days && first ? dayItems(t.items, first) : t.items);
  const meals = SESSION_ORDER.filter((s) => bySession[s]);
  const BlockIcon = BLOCK_ICONS[t.block] || School;
  const dishTotal = t.dishCount ?? t.items.length;
  const canEdit = t.canEdit ?? canCreate;
  const active = t.status === RECORD_STATUS.ACTIVE;
  const actions = [
    { label: 'Xem', icon: Eye, onClick: () => onOpen(t.id) },
    ...(canEdit ? [{ label: 'Chỉnh sửa', icon: Pencil, to: `/menu/templates/${t.id}` }] : []),
    ...(canCreate ? [{ label: 'Nhân bản', icon: Copy, onClick: () => onDuplicate(t.id) }] : []),
    ...(canEdit
      ? [{ label: active ? 'Ngừng dùng' : 'Dùng lại', icon: active ? PauseCircle : RotateCcw, onClick: () => onToggleStatus(t) }]
      : []),
  ];

  return (
    <article className={`card td-tpl-card td-tpl-card--btn td-tpl-card--${String(t.block || '').toLowerCase()}`}>
      <span className="td-tpl-card__menu">
        <RowMenu label={`Thao tác mẫu ${t.name}`} items={actions} />
      </span>
      <span className="td-tpl-card__head">
        <span className="td-tpl-card__avatar" aria-hidden="true">
          <BlockIcon size={22} />
        </span>
        <span className="td-tpl-card__title">
          {/* Nút tên phủ cả thẻ (::after): bấm đâu trên thẻ cũng mở, không lồng nút "…" trong nút */}
          <button type="button" className="td-tpl-card__name" onClick={() => onOpen(t.id)}>
            {t.name}
          </button>
          <span className="td-tpl-card__chips">
            <span className="chip chip--blue">{MEAL_BLOCK_LABELS[t.block] || t.block}</span>
            {t.seasonLabel && <span className="chip chip--teal">{t.seasonLabel}</span>}
            {t.status !== 'ACTIVE' && <RecordStatusBadge status={t.status} />}
          </span>
        </span>
      </span>

      {meals.length === 0 ? (
        <span className="text-sm muted">Chưa có món</span>
      ) : (
        <ul className="td-tpl-card__meals">
          {meals.map((s) => (
            <MealRow key={s} session={s} items={bySession[s]} />
          ))}
        </ul>
      )}

      <span className="td-tpl-card__foot">
        <span>
          {TEMPLATE_KIND_LABELS[templateKind(t.items)]} · {dishTotal} món
        </span>
        <span className="td-tpl-card__cta">
          Chi tiết <ArrowRight size={14} />
        </span>
      </span>
    </article>
  );
}

// Lưới thẻ 3–4 cột: 12 thẻ chia đều hàng
const CARD_PAGE_SIZE = 12;

/**
 * Mẫu thực đơn dạng lưới thẻ giữa trang: tìm, lọc khối (tab có số đếm), mỗi mẫu một thẻ (khối · mùa, số liệu, món từng bữa).
 * Bấm thẻ gọi `onOpen(id)` để mở modal xem chi tiết.
 */
export function TemplateCards({ canCreate, onOpen }) {
  const toast = useToast();
  const { data, loading, error, reload } = useMenuTemplates();
  const [keyword, setKeyword] = useState('');
  const [block, setBlock] = useState('');
  const [page, setPage] = useState(1);
  const [copyId, setCopyId] = useState(null);
  const [choosing, setChoosing] = useState(false);
  const { reason: viewOnlyReason } = usePageReadOnly();
  const create = (
    <Button variant="primary" icon={Plus} onClick={() => setChoosing(true)} disabledReason={canCreate ? undefined : viewOnlyReason}>
      Tạo mẫu
    </Button>
  );
  const all = useMemo(() => data || [], [data]);
  const rows = useMemo(() => {
    const q = normalizeText(keyword);
    return all.filter((t) => (!block || t.block === block) && (!q || normalizeText(t.name).includes(q)));
  }, [all, keyword, block]);
  const cardPage = Math.min(page, Math.max(1, Math.ceil(rows.length / CARD_PAGE_SIZE)));
  // Tab "Tất cả": xếp mẫu theo khối trước khi chia trang để mỗi trang tách section Nhà trẻ / Mẫu giáo liền mạch
  const allGroups = useMemo(() => (block ? null : groupTemplatesByBlock(rows)), [rows, block]);
  const pageGroups = useMemo(() => {
    const ordered = allGroups ? allGroups.flatMap((g) => g.items) : rows;
    const items = paginate(ordered, cardPage, CARD_PAGE_SIZE);
    return allGroups ? groupTemplatesByBlock(items) : [{ key: block, label: MEAL_BLOCK_LABELS[block], items }];
  }, [allGroups, rows, block, cardPage]);
  const changeBlock = (next) => {
    setBlock(next);
    setPage(1);
  };
  const toggleStatus = async (t) => {
    const next = t.status === RECORD_STATUS.ACTIVE ? RECORD_STATUS.INACTIVE : RECORD_STATUS.ACTIVE;
    try {
      await menuTemplateApi.setTemplateStatus(t.id, next);
      toast.success(next === RECORD_STATUS.ACTIVE ? 'Đã dùng lại mẫu.' : 'Đã ngừng dùng mẫu.');
      reload({ silent: true });
    } catch (err) {
      toast.error(err, 'Chưa đổi được trạng thái');
    }
  };
  const tabs = useMemo(
    () => [
      { key: '', label: 'Tất cả', count: all.length },
      ...Object.entries(MEAL_BLOCK_LABELS).map(([key, label]) => ({
        key,
        label,
        count: all.filter((t) => t.block === key).length,
      })),
    ],
    [all],
  );

  return (
    <>
      <section className="card td-tpl-toolbar">
        <Tabs items={tabs} value={block} onChange={changeBlock} ariaLabel="Lọc theo khối" variant="pill" />
        <label className="td-search td-tpl-toolbar__search">
          <Search size={16} className="muted" />
          <TextField
            className="input"
            placeholder="Tìm mẫu theo tên"
            value={keyword}
            onChange={(e) => {
              setKeyword(e.target.value);
              setPage(1);
            }}
            aria-label="Tìm mẫu"
          />
        </label>
        {create}
      </section>
      {error ? (
        <section className="card">
          <ErrorState error={error} onRetry={reload} />
        </section>
      ) : loading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        <section className="card">
          <EmptyState
            icon={NotebookPen}
            title={all.length ? 'Không có mẫu phù hợp' : 'Chưa có mẫu thực đơn'}
            description={
              all.length
                ? 'Thử đổi từ khóa hoặc khối.'
                : 'Mẫu là món của một ngày, một tuần hoặc một tháng cho một khối. Ở thực đơn tuần, chọn mẫu để điền món nhanh.'
            }
            action={!all.length && canCreate && create}
          />
        </section>
      ) : (
        <>
          {pageGroups.map((g) => (
            <section key={g.key} className={`td-tpl-block td-tpl-block--${g.key.toLowerCase()}`} aria-label={g.label}>
              {allGroups && <BlockHead group={g} total={allGroups.find((a) => a.key === g.key)?.items.length} />}
              <div className="td-tpl-cards td-tpl-cards--page">
                {g.items.map((t) => (
                  <TemplateCard
                    key={t.id}
                    template={t}
                    canCreate={canCreate}
                    onOpen={onOpen}
                    onDuplicate={setCopyId}
                    onToggleStatus={toggleStatus}
                  />
                ))}
              </div>
            </section>
          ))}
          <Pagination page={cardPage} total={rows.length} onChange={setPage} pageSize={CARD_PAGE_SIZE} unit="mẫu" />
        </>
      )}
      {choosing && <TemplateKindModal onClose={() => setChoosing(false)} />}
      {copyId && (
        <TemplatePreviewModal
          id={copyId}
          duplicate
          onClose={() => setCopyId(null)}
          onDuplicated={() => {
            setCopyId(null);
            reload({ silent: true });
          }}
        />
      )}
    </>
  );
}
