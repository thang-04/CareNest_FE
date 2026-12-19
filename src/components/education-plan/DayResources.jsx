import { useEffect, useId, useRef, useState } from 'react';
import { Modal, Notice } from './eduUi';
import { Button } from '@/components/ui/Button';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { RowMenu } from '@/components/ui/RowMenu';
import { LABELS } from '@/components/ui/labels';
import { SortHandle, SortableList, SortableRow } from '@/components/ui/Sortable';
import { Eye, FileImage, FileText, Link2, Pencil, Plus, Trash2 } from '@/components/ui/icons';
import { TextField } from '@/components';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { LearningResourceViewer } from './LearningResourceViewer';
import { ResourcePickerModal } from './ResourcePickerModal';
import { learningResourceService as api } from '@/services/education-plan/learningResourceService';
import { resourceLibraryService as library } from '@/services/education-plan/resourceLibraryService';
import {
  KIND_LABELS,
  MAX_PER_SECTION,
  formatBytes,
  resourceKind,
  resourcesOf,
  sectionKey,
} from '@/models/education-plan/learningResources.mjs';

const KIND_ICONS = { image: FileImage, youtube: Link2, google: Link2 };
const sectionName = (section) => section.label.replace(/^\d+\.\s*/, '');

/**
 * BE:EDU-81/82 (spec 901) — học liệu theo từng mục hoạt động của một ngày trong kế hoạch giáo dục ngày. Mỗi mục một nút
 * "+ Thêm học liệu" mở hộp gộp (kho của tôi, Tải lên, Dán link); học liệu đã gắn hiện dạng thẻ, đổi thứ tự, xem, gỡ.
 * tagsOf(sectionKey) ⇒ { themeId, themeName, goalIds } gửi kèm khi tải lên / dán link / gắn (nhãn tự thêm, BE:EDU-87);
 * ageGroupId để kho lọc mặc định cùng nhóm tuổi.
 */
export function DayResources({ children, enabled, user, docKey, date, editable, ageGroupId = null, tagsOf = () => ({}) }) {
  const [items, setItems] = useState([]);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState({ section: '', text: '' });
  const [section, setSection] = useState(null);
  const [loaded, setLoaded] = useState(false);
  const [remove, setRemove] = useState(null);
  const [pickFor, setPickFor] = useState(null);
  const [rename, setRename] = useState(null);
  const { toast } = useEducationPlan();
  const attempt = useRef(null);
  useEffect(() => {
    if (!enabled || !docKey) return undefined;
    let alive = true;
    api
      .list(user, docKey)
      .then((rows) => {
        if (alive) {
          setItems(rows);
          setLoaded(true);
          setError({ section: '', text: '' });
        }
      })
      .catch((e) => alive && setError({ section: '', text: e.message }));
    return () => {
      alive = false;
    };
  }, [enabled, user, docKey, version]);
  const run = async (section, fn) => {
    setBusy(section);
    setError({ section: '', text: '' });
    try {
      await fn();
      setVersion((v) => v + 1);
      return true;
    } catch (e) {
      setError({ section, text: e.message });
      return false;
    } finally {
      setBusy('');
    }
  };
  const bindingOf = (section) => ({ activityKey: sectionKey(date, section.key), activityLabel: sectionName(section) });
  // title: tên người dùng đặt khác tên tệp, gửi kèm lần xác nhận tải lên; null ⇒ BE lấy tên tệp
  const upload = (section, file, title) =>
    run(section.key, async () => {
      const binding = bindingOf(section);
      // Cùng tệp + mục ⇒ giữ khóa gửi lại để BE không tạo trùng khi mạng chập chờn
      if (attempt.current?.file !== file || attempt.current?.key !== binding.activityKey)
        attempt.current = { file, key: binding.activityKey, id: crypto.randomUUID() };
      await api.upload(user, docKey, file, binding, attempt.current.id, tagsOf(section.key), title);
      attempt.current = null;
    });
  const addLink = (section, { url, title }) =>
    run(section.key, () => api.addLink(user, docKey, { url, title, ...bindingOf(section), tags: tagsOf(section.key) }));
  const attach = (section, itemIds) =>
    run(section.key, () => api.attach(user, docKey, { itemIds, ...bindingOf(section), tags: tagsOf(section.key) }));
  // BE:EDU-82 — thứ tự học liệu trong mục = thứ tự xem/trình chiếu
  const move = (section, bound, from, to) => {
    const ids = bound.map((r) => r.id);
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    setItems((all) => [...all.filter((r) => !ids.includes(r.id)), ...ids.map((id) => bound.find((r) => r.id === id))]);
    run(section.key, () => api.reorder(user, docKey, { activityKey: sectionKey(date, section.key), ids }));
  };
  const actions = (activity) => {
    const count = resourcesOf(items, date, activity.key).length;
    const label = sectionName(activity);
    return (
      <div className="row row--middle row--wrap gap-2">
        {editable && (
          <Button
            variant="outline-primary"
            size="sm"
            icon={Plus}
            disabled={!!busy || count >= MAX_PER_SECTION || (!!docKey && !loaded)}
            disabledReason={!docKey ? 'Lưu kế hoạch giáo dục ngày trước khi gắn học liệu.' : undefined}
            aria-label={`Thêm học liệu cho mục ${label}`}
            onClick={() => setPickFor(activity)}
          >
            Thêm học liệu
          </Button>
        )}
        <Button
          variant="ghost"
          size="sm"
          icon={Eye}
          aria-label={`Xem học liệu cho mục ${label}`}
          aria-haspopup="dialog"
          onClick={() => setSection(activity)}
        >
          Xem học liệu{loaded && ` (${count})`}
        </Button>
      </div>
    );
  };

  return (
    <>
      {children(enabled ? actions : undefined)}
      {section && (
        <ActivityResourcesModal
          section={section}
          date={date}
          user={user}
          docKey={docKey}
          items={items}
          loaded={loaded}
          editable={editable}
          busy={busy}
          error={error}
          move={move}
          setRename={setRename}
          setRemove={setRemove}
          onClose={() => setSection(null)}
        />
      )}
      {editable && pickFor && (
        <ResourcePickerModal
          user={user}
          sectionLabel={sectionName(pickFor)}
          room={MAX_PER_SECTION - resourcesOf(items, date, pickFor.key).length}
          busy={busy === pickFor.key}
          error={error.section === pickFor.key ? error.text : ''}
          context={{ docKey, activityKey: sectionKey(date, pickFor.key), ageGroupId, ...tagsOf(pickFor.key) }}
          onClose={() => setPickFor(null)}
          onAttach={(ids) => attach(pickFor, ids)}
          onUpload={(file, title) => upload(pickFor, file, title)}
          onAddLink={(link) => addLink(pickFor, link)}
        />
      )}
      {editable && rename && (
        <ResourceRenameModal
          user={user}
          item={rename}
          onClose={() => setRename(null)}
          onDone={() => {
            toast('Đã đổi tên học liệu');
            setRename(null);
            setVersion((v) => v + 1);
          }}
        />
      )}
      <ConfirmationModal
        open={editable && !!remove}
        title="Gỡ học liệu khỏi mục?"
        message="Học liệu không còn hiện khi dạy học ngày này. Học liệu vẫn ở trong kho của người tạo và ở các ngày khác đang dùng."
        confirmLabel="Gỡ học liệu"
        onClose={() => setRemove(null)}
        error={error.text}
        onConfirm={() =>
          run(remove.activityKey.split('#')[1], async () => {
            await api.detach(user, docKey, remove.id);
            setRemove(null);
          })
        }
      />
    </>
  );
}

export function ActivityResourcesModal({
  section, date, user, docKey, items, loaded, editable, busy, error, move, setRename, setRemove, onClose,
}) {
  const [preview, setPreview] = useState(null);
  const nameOf = (r) => r.title || r.fileName;
  // EDU-84: kho cá nhân, chỉ gắn được học liệu của mình ⇒ người gắn (uploadedBy) = chủ học liệu; chỉ chủ mới đổi tên
  const mine = (r) => r.uploadedBy != null && String(r.uploadedBy) === String(user?.id);

  const bound = resourcesOf(items, date, section.key);
  const name = sectionName(section);
  const sortable = editable && bound.length > 1;
  const full = bound.length >= MAX_PER_SECTION;
  return (
    <Modal
      open
      size="lg"
      title={`Học liệu · ${name}`}
      onClose={onClose}
    >
      <section className="ga-media-unbound" aria-label={section.label}>
        {error.text && !error.section && <Notice>{error.text}</Notice>}
        {full && editable && <p className="muted text-sm">Mục đã đủ {MAX_PER_SECTION} học liệu; gỡ bớt để thêm.</p>}
        {busy === section.key && <p role="status">Đang lưu học liệu…</p>}
        {error.text && error.section === section.key && <Notice>{error.text}</Notice>}
        {docKey && !loaded ? (
          !error.text && <p role="status">Đang tải học liệu…</p>
        ) : bound.length ? (
          <SortableList
            ids={bound.map((r) => r.id)}
            disabled={!sortable || !!busy}
            labelOf={(i) => nameOf(bound[i])}
            onMove={(from, to) => move(section, bound, from, to)}
          >
            <ul className="ga-resource-list stack" aria-label={`Học liệu của mục ${name}`}>
              {bound.map((r) => {
                const kind = resourceKind(r);
                const Icon = KIND_ICONS[kind] || FileText;
                return (
                  <SortableRow key={r.id} id={r.id} as="li" className="file-row">
                    {sortable && <SortHandle label={nameOf(r)} />}
                    <span className="ga-resource-icon" aria-hidden>
                      <Icon size={18} />
                    </span>
                    <div className="flex-1 min-w-0">
                      <span className="file-row__name">{nameOf(r)}</span>
                      <span className="muted text-sm">
                        {KIND_LABELS[kind]}
                        {r.kind !== 'LINK' && r.byteSize ? ` · ${formatBytes(r.byteSize)}` : ''}
                      </span>
                    </div>
                    <span className="row gap-1">
                      {editable ? (
                        <RowMenu
                          label={`Thao tác với ${nameOf(r)}`}
                          items={[
                            {
                              label: preview?.id === r.id ? 'Ẩn xem' : 'Xem',
                              icon: Eye,
                              onClick: () => setPreview(preview?.id === r.id ? null : r),
                            },
                            mine(r) && {
                              label: 'Đổi tên',
                              icon: Pencil,
                              disabled: !!busy,
                              onClick: () => setRename({ id: r.itemId, title: nameOf(r) }),
                            },
                            { label: 'Gỡ khỏi mục', icon: Trash2, danger: true, disabled: !!busy, onClick: () => setRemove(r) },
                          ].filter(Boolean)}
                        />
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={Eye}
                          aria-expanded={preview?.id === r.id}
                          aria-label={`Xem ${nameOf(r)}`}
                          onClick={() => setPreview(preview?.id === r.id ? null : r)}
                        >
                          {preview?.id === r.id ? 'Ẩn xem' : 'Xem'}
                        </Button>
                      )}
                    </span>
                  </SortableRow>
                );
              })}
            </ul>
          </SortableList>
        ) : (
          <p className="muted text-sm">Chưa có học liệu.</p>
        )}
        {preview && bound.some((r) => r.id === preview.id) && <LearningResourceViewer user={user} docKey={docKey} resource={preview} />}
      </section>
    </Modal>
  );
}

/**
 * BE:EDU-88 — đổi tên học liệu trong kho (dùng ở trang Kho và giáo án ngày); item: { id = id học liệu kho, title }.
 * Bị khóa (giáo án Chờ duyệt / chưa qua ngày dạy ⇒ 7137) thì hiện lỗi BE trong hộp, giữ tên đang nhập.
 */
export function ResourceRenameModal({ user, item, onClose, onDone }) {
  const id = useId();
  const [title, setTitle] = useState(item.title);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = title.trim();
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await library.update(user, item.id, { title: name });
      onDone();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Đổi tên học liệu"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {LABELS.cancel}
          </Button>
          <Button variant="primary" loading={busy} disabled={!name || name === item.title} onClick={save}>
            {LABELS.save}
          </Button>
        </>
      }
    >
      <div className="field">
        <label className="field__label" htmlFor={`${id}-title`}>
          Tên hiển thị
        </label>
        <TextField
          id={`${id}-title`}
          value={title}
          maxLength={255}
          required
          autoFocus
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => setTitle(e.target.value)}
        />
        {error && (
          <p id={`${id}-err`} className="field__error" role="alert">
            {error}
          </p>
        )}
      </div>
      <p className="muted text-sm">Tên mới hiện ở mọi giáo án đang dùng học liệu này.</p>
    </Modal>
  );
}
