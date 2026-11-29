import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card, EmptyState, Modal, Notice, PageHead, fmtDateTime } from '@/components/education-plan/eduUi';
import { FilterSelect, FilterText } from '@/components/education-plan/planUi';
import { LearningResourceViewer } from '@/components/education-plan/LearningResourceViewer';
import { ResourceRenameModal } from '@/components/education-plan/DayResources';
import { ResourceTagsModal } from '@/components/education-plan/ResourceTagsModal';
import { Button } from '@/components/ui/Button';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { FilterChips } from '@/components/ui/FilterChips';
import { RowMenu } from '@/components/ui/RowMenu';
import { SearchSubmit } from '@/components/ui/SearchSubmit';
import { LoadingState } from '@/components/ui/States';
import { LABELS } from '@/components/ui/labels';
import { Eye, MapPin, Pencil, Tag, Trash2 } from '@/components/ui/icons';
import { useAsync } from '@/hooks/useAsync';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { resourceLibraryService as api } from '@/services/education-plan/resourceLibraryService';
import { AGE_GROUPS, EDU_STATUS_LABELS, ageRangeOptions } from '@/models/education-plan/educationPlanConstants';
import { useYearAgeGroups } from '@/hooks/education-plan/useYearAgeGroups';
import { withSelected } from '@/models/education-plan/yearAgeGroups.mjs';
import { fixedAgeScope } from '@/models/education-plan/fixedAgeScope.mjs';
import { mondayOf } from '@/models/education-plan/classPlan';
import { sameSchoolYearId } from '@/models/education-plan/schoolYearScope.mjs';
import {
  KIND_LABELS,
  deletableText,
  dmy,
  formatBytes,
  resourceKind,
  taughtThemeGroups,
} from '@/models/education-plan/learningResources.mjs';
import { DataTable } from '@/components';

const KIND_OPTIONS = [
  { value: '', label: 'Tất cả' },
  { value: 'FILE', label: 'Tệp' },
  { value: 'LINK', label: 'Link' },
];
const ageName = (id) => AGE_GROUPS.find((g) => String(g.id) === String(id))?.name;
const themeKey = (t) => `${t.name}|${t.schoolYearId ?? ''}`;
const themeLabel = (t) => (t.schoolYearName ? `${t.name} · ${t.schoolYearName}` : t.name);

/**
 * Kho học liệu của tôi (spec 901, BE:EDU-82…88): chỉ học liệu người dùng đã thêm ở giáo án ngày, nhóm theo chủ đề đã dạy +
 * năm học. Đổi tên, sửa nhãn, xem nơi đang dùng, xóa vĩnh viễn (BE khóa khi giáo án Chờ duyệt / chưa qua ngày dạy — 7137).
 */
export default function ResourceLibraryPage() {
  const { user, schoolYearId } = useEducationPlan();
  return <ResourceLibraryForYear key={JSON.stringify([user.id, schoolYearId])} schoolYearId={schoolYearId} />;
}

function ResourceLibraryForYear({ schoolYearId }) {
  const { user, toast, classes } = useEducationPlan();
  // BE:EDU-98 (Tiền 29/11/2026): chỉ nhóm tuổi đã cấu hình cho năm học đang chọn
  const { groups: yearGroups } = useYearAgeGroups(schoolYearId);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const [pickedAge, setAgeGroupId] = useState('');
  // BE:EDU-98 ngoại lệ Tổ trưởng / Giáo viên (Tiền 29/11/2026): nhóm tuổi cố định, chỉ đọc. API chỉ lọc một nhóm ⇒
  // GV dạy nhiều nhóm tuổi không gửi bộ lọc nhóm (kho riêng của chính GV)
  const fixed = fixedAgeScope(user, classes || []);
  const ageGroupId = fixed ? (fixed.ageGroups.length === 1 ? String(fixed.ageGroups[0]) : '') : pickedAge;
  const [theme, setTheme] = useState('');
  const [themes, setThemes] = useState([]);
  const [page, setPage] = useState(0);
  const [modal, setModal] = useState(null);

  useEffect(() => setPage(0), [query, kind, ageGroupId, theme]);
  const chosen = themes.find((t) => themeKey(t) === theme);
  const list = useAsync(
    () =>
      api.list(user, {
        q: query,
        kind,
        ageGroupId: ageGroupId || null,
        teachThemeName: chosen?.name,
        schoolYearId,
        page,
        size: 50,
      }),
    [user.id, schoolYearId, query, kind, ageGroupId, theme, page],
    { enabled: schoolYearId != null, refreshOnDataChange: true },
  );
  const items = (list.data?.items || []).map((item) => ({
    ...item,
    taughtThemes: (item.taughtThemes || []).filter((t) => sameSchoolYearId(t.schoolYearId, schoolYearId)),
  }));
  const total = list.data?.totalElements || 0;
  // Danh sách chủ đề để lọc = chủ đề đã dạy của học liệu đã tải (giữ lại qua các lần lọc)
  useEffect(() => {
    const seen = (list.data?.items || [])
      .flatMap((r) => r.taughtThemes || [])
      .filter((t) => sameSchoolYearId(t.schoolYearId, schoolYearId));
    if (!seen.length) return;
    setThemes((prev) => {
      const all = new Map(prev.map((t) => [themeKey(t), t]));
      seen.forEach((t) => all.set(themeKey(t), t));
      return all.size === prev.length ? prev : [...all.values()].sort((a, b) => themeLabel(a).localeCompare(themeLabel(b), 'vi'));
    });
  }, [list.data, schoolYearId]);

  const menuOf = (r) => [
    { label: 'Xem', icon: Eye, onClick: () => setModal({ type: 'view', item: r }) },
    { label: 'Đổi tên', icon: Pencil, onClick: () => setModal({ type: 'rename', item: r }) },
    { label: 'Sửa nhãn', icon: Tag, onClick: () => setModal({ type: 'tags', item: r }) },
    { label: 'Nơi đang dùng', icon: MapPin, onClick: () => setModal({ type: 'usages', item: r }) },
    { label: 'Xóa vĩnh viễn', icon: Trash2, danger: true, onClick: () => setModal({ type: 'delete', item: r }) },
  ];
  const columns = [
    {
      key: 'title',
      header: 'Học liệu',
      className: 'ga-resource-name',
      render: (r) => (
        <>
          <div className="fw-600">{r.title}</div>
          <span className="muted text-sm">
            {KIND_LABELS[resourceKind(r)]}
            {r.kind === 'FILE' && r.byteSize ? ` · ${formatBytes(r.byteSize)}` : ''}
          </span>
        </>
      ),
    },
    {
      key: 'tags',
      header: 'Nhãn',
      render: (r) => {
        const goals = new Set((r.tags || []).filter((t) => t.kind === 'GOAL').map((t) => String(t.refId))).size;
        return (
          <div className="row gap-1 row--wrap">
            <span className="chip chip--gray">{ageName(r.ageGroupId) || 'Mọi nhóm tuổi'}</span>
            {(r.taughtThemes || []).map((t) => (
              <span key={themeKey(t)} className="chip chip--blue">
                {themeLabel(t)}
              </span>
            ))}
            {goals > 0 && <span className="chip chip--green">{goals} MT</span>}
          </div>
        );
      },
    },
    {
      key: 'usage',
      header: 'Đang dùng',
      className: 'center',
      render: (r) =>
        r.usageCount > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Nơi đang dùng ${r.title}: ${r.usageCount} mục`}
            onClick={() => setModal({ type: 'usages', item: r })}
          >
            {r.usageCount} mục
          </Button>
        ) : (
          <span className="muted">0</span>
        ),
    },
    { key: 'updatedAt', header: 'Cập nhật', render: (r) => fmtDateTime(r.updatedAt) },
    {
      key: 'actions',
      header: 'Thao tác',
      className: 'cell--actions',
      render: (r) => <RowMenu label={`Thao tác với ${r.title}`} items={menuOf(r)} />,
    },
  ];
  const filtered = !!(query || kind || pickedAge || theme);

  return (
    <div className="page ga-page">
      <div className="ga-sticky-head">
        <PageHead
          crumbs={[{ label: 'Kế hoạch giáo dục' }, { label: 'Kho học liệu' }]}
          title="Kho học liệu của tôi"
          desc="Học liệu bạn đã thêm ở mục III của kế hoạch giáo dục ngày, xếp theo chủ đề đã dạy để dùng lại ở ngày khác, năm sau. Chỉ bạn thấy kho này."
        />
        <div className="card mb-16">
          <div className="filter-bar">
            <div className="field">
              <span className="field__label" aria-hidden>
                Tìm theo tên
              </span>
              <SearchSubmit value={query} placeholder="Tên học liệu" label="Tìm theo tên học liệu" maxLength={255} onSearch={setQuery} />
            </div>
            <FilterSelect
              label="Chủ đề đã dạy"
              value={theme}
              onChange={setTheme}
              options={[{ value: '', label: 'Mọi chủ đề' }, ...themes.map((t) => ({ value: themeKey(t), label: themeLabel(t) }))]}
            />
            <FilterSelect label="Loại" value={kind} onChange={setKind} options={KIND_OPTIONS} />
            {fixed ? (
              <FilterText label="Nhóm tuổi" value={fixed.ageGroups.map((id) => ageName(id) || id).join(', ')} />
            ) : (
              <FilterSelect
                label="Nhóm tuổi"
                value={ageGroupId}
                onChange={setAgeGroupId}
                options={[
                  { value: '', label: 'Tất cả' },
                  ...ageRangeOptions(withSelected(yearGroups, pickedAge)).map((g) => ({ value: String(g.id), label: g.name })),
                ]}
              />
            )}
          </div>
          <FilterChips
            count={total}
            unit="học liệu"
            chips={[
              query && { key: 'q', label: `Tên: ${query}`, onRemove: () => setQuery('') },
              chosen && { key: 'theme', label: `Chủ đề: ${themeLabel(chosen)}`, onRemove: () => setTheme('') },
              kind && { key: 'kind', label: `Loại: ${KIND_OPTIONS.find((o) => o.value === kind).label}`, onRemove: () => setKind('') },
              !fixed && ageGroupId && { key: 'age', label: `Nhóm tuổi: ${ageName(ageGroupId)}`, onRemove: () => setAgeGroupId('') },
            ].filter(Boolean)}
          />
        </div>
      </div>
      {list.error && <Notice>{list.error.message}</Notice>}
      {list.loading && !list.data ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <Card bodyClass={null}>
          <EmptyState
            title={filtered ? 'Không có học liệu khớp bộ lọc' : 'Kho của bạn chưa có học liệu'}
            desc={
              filtered
                ? 'Bỏ bớt bộ lọc hoặc thử từ khóa ngắn hơn.'
                : 'Mở kế hoạch giáo dục ngày, mục III, bấm "+ Thêm học liệu" để tải lên hoặc dán link. Học liệu tự vào kho này.'
            }
          />
        </Card>
      ) : (
        <>
          {taughtThemeGroups(items).map((g) => (
            <Card
              key={g.key}
              title={`${g.schoolYearName ? `${g.name} · ${g.schoolYearName}` : g.name} (${g.items.length})`}
              bodyClass={null}
            >
              <div className="card__body">
                <DataTable rows={g.items} columns={columns} />
              </div>
            </Card>
          ))}
          {list.data?.totalPages > 1 && (
            <div className="row gap-2 mt-16">
              <Button size="sm" variant="ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                Trang trước
              </Button>
              <span className="muted text-sm">
                Trang {page + 1}/{list.data.totalPages} · {total} học liệu
              </span>
              <Button size="sm" variant="ghost" disabled={page + 1 >= list.data.totalPages} onClick={() => setPage((p) => p + 1)}>
                Trang sau
              </Button>
            </div>
          )}
        </>
      )}
      {modal && (
        <ResourceModals
          modal={modal}
          user={user}
          taught={themes}
          onClose={() => setModal(null)}
          onDone={(message) => {
            toast(message);
            setModal(null);
            list.reload({ silent: true });
          }}
        />
      )}
    </div>
  );
}

/** Hộp thoại của trang Kho: xem, đổi tên, sửa nhãn, nơi đang dùng, xóa vĩnh viễn (khóa ⇒ thông báo chặn). */
function ResourceModals({ modal, user, taught, onClose, onDone }) {
  const { classes } = useEducationPlan();
  const item = modal.item;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const usages = useAsync(
    () => (modal.type === 'usages' || modal.type === 'delete' ? api.usages(user, item.id) : Promise.resolve(null)),
    [modal.type, item.id],
  );
  // Lỗi (vd. 7137 bị khóa) hiện ngay trong hộp, giữ dữ liệu đang nhập
  const save = async (fn, message) => {
    setBusy(true);
    setError('');
    try {
      await fn();
      onDone(message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const className = (cid) => classes.find((c) => String(c.id) === String(cid))?.name || 'Lớp';
  const place = (u) => `${className(u.classroomId)} – ${dmy(u.date)} – ${u.activityLabel}`;
  const rows = usages.data?.rows || [];

  if (modal.type === 'view')
    return (
      <Modal width={700} title={item.title} onClose={onClose} footer={<Button onClick={onClose}>{LABELS.close}</Button>}>
        <LearningResourceViewer user={user} resource={item} load={() => api.contentUrl(user, item.id)} />
      </Modal>
    );
  if (modal.type === 'rename')
    return <ResourceRenameModal user={user} item={item} onClose={onClose} onDone={() => onDone('Đã đổi tên học liệu')} />;
  if (modal.type === 'tags')
    return (
      <ResourceTagsModal
        item={item}
        taught={taught}
        busy={busy}
        error={error}
        onClose={onClose}
        onSave={(patch) => save(() => api.update(user, item.id, patch), 'Đã lưu nhãn học liệu')}
      />
    );
  const usageList = (
    <ul className="ga-resource-list">
      {rows.map((u) => (
        <li key={u.attachmentId}>
          <span>
            {place(u)} <span className="muted text-sm">· {EDU_STATUS_LABELS[u.status] || u.status}</span>
          </span>
          {u.classroomId && (
            <Link className="btn btn--sm btn--outline-primary" to={`/education/day-plans/${u.classroomId}?week=${mondayOf(u.date)}`}>
              Mở giáo án ngày
            </Link>
          )}
        </li>
      ))}
    </ul>
  );
  if (usages.loading || (usages.error && modal.type === 'delete'))
    return (
      <Modal title={item.title} onClose={onClose} footer={<Button onClick={onClose}>{LABELS.close}</Button>}>
        {usages.error ? <Notice>{usages.error.message}</Notice> : <LoadingState text="Đang kiểm tra nơi đang dùng…" />}
      </Modal>
    );
  if (modal.type === 'usages')
    return (
      <Modal title={`Nơi đang dùng: ${item.title}`} onClose={onClose} footer={<Button onClick={onClose}>{LABELS.close}</Button>}>
        {usages.error && <Notice>{usages.error.message}</Notice>}
        {!usages.error && (rows.length ? usageList : <p className="muted">Học liệu chưa gắn vào giáo án nào.</p>)}
      </Modal>
    );
  // BE:EDU-85 (spec 901) — đang gắn ở giáo án Chờ duyệt / đã ban hành chưa qua ngày dạy ⇒ chỉ báo, không cho xác nhận
  if (usages.data?.locked)
    return (
      <Modal title="Chưa xóa được học liệu" onClose={onClose} footer={<Button onClick={onClose}>{LABELS.close}</Button>}>
        <p>
          "{item.title}" đang dùng ở giáo án chờ duyệt hoặc chưa qua ngày dạy. {deletableText(usages.data.deletableFrom)}
        </p>
        <ul className="ga-resource-list">
          {rows
            .filter((u) => u.locked)
            .map((u) => (
              <li key={u.attachmentId}>
                {place(u)} · {EDU_STATUS_LABELS[u.status] || u.status}
              </li>
            ))}
        </ul>
      </Modal>
    );
  return (
    <ConfirmationModal
      open
      danger
      title="Xóa vĩnh viễn học liệu?"
      message={
        rows.length
          ? `"${item.title}" và tệp đi kèm bị xóa hẳn, đồng thời gỡ khỏi ${rows.length} mục đang dùng dưới đây. Không khôi phục được.`
          : `"${item.title}" và tệp đi kèm bị xóa hẳn, không khôi phục được.`
      }
      confirmLabel="Xóa vĩnh viễn"
      error={error}
      onClose={onClose}
      onConfirm={() => save(() => api.remove(user, item.id), 'Đã xóa học liệu')}
    >
      {rows.length > 0 && usageList}
    </ConfirmationModal>
  );
}
