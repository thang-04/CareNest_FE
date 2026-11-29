import { useEffect, useMemo, useState } from 'react';
import { ChildAvatar } from '@/components/ChildAvatar';
import { Save, Users } from '@/components/ui/icons';
import { EmptyState } from '@/components/ui/States';
import { Button } from '@/components/ui/Button';
import { DataTable } from '@/components/ui/DataTable';
import { SelectField } from '@/components/form/Field';
import { Tabs } from '@/components/ui/Tabs';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { savePlacements } from '@/services/school-config/schoolConfigService';
import { formatDate } from '@/utils/format';
import { groupTargetsByAge } from '@/utils/school-config/placementOptions';

const initialRows = (admissions) => Object.fromEntries(admissions.map((item) => [item.admissionId, item.targetClassId || '']));

/**
 * Trẻ mới đã tiếp nhận cho năm sắp diễn ra: xếp vào lớp năm mới hoặc để chờ xếp.
 * Nhóm tuổi do BE tính tại ngày bắt đầu năm mới (ageGroupId; null = không khớp nhóm nào); danh sách gom theo nhóm tuổi.
 */
export function NewAdmissionPlacementPanel({ yearId, admissions, targets, ageGroups, campusName, groupName, editable, onDirty, onSaved }) {
  const { user } = useAuth();
  const toast = useToast();
  const saved = useMemo(() => initialRows(admissions), [admissions]);
  const [rows, setRows] = useState(saved);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  // Lọc theo trạng thái ĐÃ LƯU: trẻ vừa chọn lớp không biến mất khỏi danh sách đang xem
  const [view, setView] = useState('ALL');

  useEffect(() => setRows(saved), [saved]);
  const dirty = admissions.some((item) => rows[item.admissionId] !== saved[item.admissionId]);
  useEffect(() => onDirty(dirty), [dirty, onDirty]);

  const seats = useMemo(() => {
    const result = Object.fromEntries(targets.map((item) => [item.id, item.taken]));
    admissions.forEach((item) => {
      if (item.targetClassId) result[item.targetClassId] = (result[item.targetClassId] || 0) - 1;
    });
    Object.values(rows).forEach((classId) => {
      if (classId) result[classId] = (result[classId] || 0) + 1;
    });
    return result;
  }, [admissions, rows, targets]);
  const over = targets.filter((item) => seats[item.id] > item.capacity);

  // Xếp tay được khác nhóm tuổi, vẫn giữ điểm trường đăng ký và sĩ số theo BE.
  const optionsFor = (item) =>
    targets.filter((target) => String(target.campusId) === String(item.campusId)).sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  const sorted = useMemo(() => {
    const order = (id) => {
      const i = ageGroups.findIndex((g) => String(g.id) === String(id));
      return i < 0 ? ageGroups.length : i;
    };
    return [...admissions].sort((a, b) => order(a.ageGroupId) - order(b.ageGroupId) || a.fullName.localeCompare(b.fullName, 'vi'));
  }, [admissions, ageGroups]);
  const waiting = admissions.filter((item) => !saved[item.admissionId]);
  const list = sorted.filter((item) => view === 'ALL' || (view === 'WAITING') === !saved[item.admissionId]);
  const changes = admissions.filter((item) => rows[item.admissionId] !== saved[item.admissionId]).length;

  const submit = async () => {
    if (!dirty || over.length) return;
    setSaving(true);
    setError('');
    try {
      await savePlacements(
        yearId,
        {
          items: [],
          newAdmissions: admissions.map((item) => ({ admissionId: item.admissionId, toClassId: rows[item.admissionId] || null })),
        },
        user,
      );
      toast.success('Đã lưu lớp dự kiến cho trẻ mới tiếp nhận.', 'Xếp lớp năm học mới');
      await onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      key: 'child',
      className: 'sc-plc-new__c-child',
      header: 'Trẻ',
      render: (item) => (
        <div className="sc-plc-new__child">
          {/* Có ảnh hồ sơ thì hiện ảnh (đọc theo mã trẻ), chưa có thì chữ viết tắt */}
          <ChildAvatar child={{ childId: item.childId, fullName: item.fullName }} />
          <div>
            <b>{item.fullName}</b>
            <div className="muted text-xs">Sinh ngày {formatDate(item.birthDate)}</div>
          </div>
        </div>
      ),
    },
    { key: 'campus', header: 'Điểm trường', render: (item) => campusName(item.campusId) },
    { key: 'startDate', header: 'Ngày bắt đầu', className: 'nowrap', render: (item) => formatDate(item.startDate) },
    {
      key: 'classroom',
      className: 'sc-plc-new__c-class',
      header: 'Lớp năm học mới',
      render: (item) => {
        const value = rows[item.admissionId] || '';
        const selected = targets.find((target) => String(target.id) === String(value));
        const otherAge = selected && item.ageGroupId && String(selected.ageGroupId) !== String(item.ageGroupId);
        const otherChip = otherAge && <span className="chip chip--orange">Khác độ tuổi</span>;
        if (!editable)
          return selected ? (
            <>
              <span>{selected.name}</span> {otherChip}
            </>
          ) : (
            <span className="muted">Chờ xếp lớp</span>
          );
        return (
          <>
            <SelectField
              aria-label={`Lớp năm học mới của ${item.fullName}`}
              className={`select ${value ? '' : 'sc-plc__action is-changed'}`}
              value={value}
              placeholder="Chờ xếp lớp"
              onChange={(event) => {
                setRows((current) => ({ ...current, [item.admissionId]: event.target.value }));
                setError('');
              }}
            >
              {groupTargetsByAge(optionsFor(item), ageGroups, item.ageGroupId).map((group) => (
                <optgroup
                  key={group.id}
                  label={`${group.suggested ? 'Phù hợp độ tuổi' : 'Nhóm khác'}: ${groupName(group.list[0].ageGroupId)}`}
                >
                  {group.list.map((target) => {
                    const left = target.capacity - (seats[target.id] || 0);
                    return (
                      <option key={target.id} value={target.id} disabled={String(target.id) !== String(value) && left <= 0}>
                        {target.name} · {left > 0 ? `còn ${left} chỗ` : 'hết chỗ'}
                      </option>
                    );
                  })}
                </optgroup>
              ))}
            </SelectField>
            {otherChip}
            {selected && seats[selected.id] > selected.capacity && <div className="field__error">Lớp đã vượt sĩ số tối đa</div>}
          </>
        );
      },
    },
  ];

  const groupHeading = (key, items) => (
    <>
      {key ? groupName(key) : <span className="text-danger">Không khớp nhóm tuổi nào tại ngày bắt đầu năm học</span>}{' '}
      <span className="muted text-xs">
        {items.length} trẻ · chờ xếp {items.filter((item) => !rows[item.admissionId]).length}
      </span>
    </>
  );

  return (
    <section className="card card__body sc-plc-new" aria-label="Trẻ mới tiếp nhận">
      {admissions.length > 0 && (
        <div className="sc-plc-new__bar">
          <Tabs
            ariaLabel="Lọc trẻ mới theo trạng thái xếp lớp"
            value={view}
            onChange={setView}
            items={[
              { key: 'ALL', label: 'Tất cả', count: admissions.length },
              { key: 'WAITING', label: 'Chờ xếp', count: waiting.length },
              { key: 'PLACED', label: 'Đã xếp', count: admissions.length - waiting.length },
            ]}
          />
          <span className="muted text-sm">Chọn được lớp khác nhóm tuổi trong điểm trường đăng ký, hoặc để chờ xếp.</span>
        </div>
      )}

      {error && (
        <div className="alert alert--danger mb-12" role="alert">
          {error}
        </div>
      )}
      {over.length > 0 && (
        <div className="alert alert--danger mb-12" role="alert">
          Vượt sĩ số tối đa: {over.map((item) => `${item.name} (${seats[item.id]}/${item.capacity})`).join(', ')}.
        </div>
      )}

      {!admissions.length ? (
        <EmptyState icon={Users} title="Chưa có trẻ mới tiếp nhận cho năm học này" />
      ) : (
        <>
          <div className="sc-plc-new__body">
            <DataTable
              columns={columns}
              rows={list}
              rowKey="admissionId"
              className="table--compact sc-plc-new__table"
              groupBy={(item) => (item.ageGroupId ? String(item.ageGroupId) : '')}
              groupLabel={groupHeading}
              empty={{ icon: Users, title: view === 'WAITING' ? 'Không còn trẻ chờ xếp lớp' : 'Chưa có trẻ được xếp lớp' }}
            />
          </div>
          {editable && (
            <div className="sc-plc-new__footer">
              {changes > 0 && <span className="chip chip--orange">{changes} thay đổi chưa lưu</span>}
              <Button disabled={!dirty || saving} onClick={() => setRows(saved)}>
                Hoàn tác
              </Button>
              <Button variant="primary" icon={Save} loading={saving} disabled={!dirty || over.length > 0} onClick={submit}>
                Lưu xếp lớp trẻ mới
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
