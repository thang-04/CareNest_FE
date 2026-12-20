import { useState } from 'react';
import { Button, SelectField } from '@/components';
import { Modal } from '@/components/ui/Modal';
import { Copy } from '@/components/ui/icons';
import { cardsOf, ddmm, lessonGoalIds, lessonIdentity } from '@/models/education-plan/classPlan';
import { goalLabelsById } from '@/models/education-plan/goalTable';
import { fmtDate } from './eduUi';

const keyOf = (item) => [item.doc.id, item.doc.classId, item.doc.yearPlanId, item.date].join('/');

function describe(doc, ids, plans) {
  const plan = plans.find((p) => p.id === doc.yearPlanId);
  const labels = goalLabelsById(plan?.domains);
  const theme = plan?.themes?.find((t) => t.id === doc.themeId);
  return {
    theme: theme?.name || 'Chưa rõ chủ đề',
    goals: ids.length ? ids.map((id) => labels.get(id) || 'Chưa rõ mã MT').join(', ') : 'Chưa gắn mục tiêu',
  };
}

export function LessonComparison({ draft, index, cards, context, match, nearest }) {
  const { plans = [], classThemePlans = [] } = context;
  const source = match.doc;
  const theme = classThemePlans.find(
    (doc) => doc.classId === source.classId && doc.yearPlanId === source.yearPlanId && doc.themeId === source.themeId,
  );
  const current = lessonIdentity(draft.grid.hoc.days[index]);
  const currentIds = lessonGoalIds(draft.picks?.[`hoc.${index}`] || [], cards);
  const sourceIds = lessonGoalIds(match.picks, cardsOf(theme, source.week));
  const target = describe(draft, currentIds, plans);
  const original = describe(source, sourceIds, plans);
  const different = currentIds.length !== sourceIds.length || currentIds.some((id, i) => id !== sourceIds[i]);
  const fields = [
    ['Môn học', current.subject, match.subject],
    ['Đề tài chính', current.topic, match.topic],
    ['Mục tiêu', target.goals, original.goals],
    ['Chủ đề', target.theme, original.theme],
    ['Lớp', ...[draft, source].map((doc) => context.classes?.find((c) => c.id === doc.classId)?.name || 'Chưa rõ lớp')],
  ];
  return (
    <>
      <p className="text-sm">
        {nearest ? 'Đây là bài gần nhất trước ngày đang soạn' : 'Bài đã chọn có ngày dạy trước ngày đang soạn'}
        {current.subject ? ', cùng môn và đề tài chính.' : ', cùng đề tài chính. Cả hai bài đều chưa ghi môn.'}
      </p>
      <div className="table-wrap">
        <table className="table" aria-label="Đối chiếu hai bài học">
          <thead>
            <tr>
              <th scope="col">Tiêu chí</th>
              <th scope="col">Đang soạn · {fmtDate(draft.days[index].date)}</th>
              <th scope="col">Bài ngày {fmtDate(match.date)}</th>
            </tr>
          </thead>
          <tbody>
            {fields.map(([label, left, right]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                <td>{left || 'Chưa ghi'}</td>
                <td>{right || 'Chưa ghi'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {different && (
        <div className="ga-lesson-reuse__warning text-sm" role="status">
          Mục tiêu của hai bài khác nhau. Hãy kiểm tra tiến trình trước khi dùng lại.
        </div>
      )}
      <strong>Xem trước tiến trình ngày {fmtDate(match.date)}</strong>
      <div className="table-wrap">
        <table className="table" aria-label="Tiến trình bài đã chọn">
          <thead>
            <tr>
              <th scope="col">Tên bước</th>
              <th scope="col">Hoạt động của cô</th>
              <th scope="col">Hoạt động của trẻ</th>
              <th scope="col">Ghi chú</th>
            </tr>
          </thead>
          <tbody>
            {match.rows.map((row, i) => (
              <tr key={row.id || i}>
                <th scope="row">
                  {i + 1}. {row.title || '—'}
                </th>
                <td>{row.teacher || '—'}</td>
                <td>{row.child || '—'}</td>
                <td>{row.note || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-sm muted">Chỉ điền ô trống theo thứ tự các bước. Nội dung đã nhập và mục tiêu hiện tại được giữ nguyên.</p>
    </>
  );
}

export function LessonReuse({ matches, draft, index, cards, context = {}, onApply }) {
  const [selected, setSelected] = useState(null);
  const match = matches.find((item) => keyOf(item) === selected);
  const close = () => setSelected(null);
  const label = (item) => {
    const cls = context.classes?.find((c) => c.id === item.doc.classId);
    return [fmtDate(item.date), cls?.name].filter(Boolean).join(' · ');
  };
  return (
    <>
      <Button size="sm" variant="outline-primary" icon={Copy} onClick={() => setSelected(keyOf(matches[0]))}>
        Dùng lại tiến trình ({ddmm(matches[0].date)})
      </Button>
      {match && (
        <Modal
          open
          title="Dùng lại tiến trình Hoạt động học"
          size="lg"
          onClose={close}
          footer={
            <>
              <Button onClick={close}>Hủy</Button>
              <Button
                variant="primary"
                onClick={() => {
                  onApply(match.rows);
                  close();
                }}
              >
                Dùng lại tiến trình
              </Button>
            </>
          }
        >
          <div className="ga-lesson-reuse">
            {matches.length > 1 && (
              <label className="stack">
                Chọn bài đã soạn
                <SelectField className="input" value={selected} onChange={(event) => setSelected(event.target.value)}>
                  {matches.map((item) => (
                    <option key={keyOf(item)} value={keyOf(item)}>
                      {label(item)}
                    </option>
                  ))}
                </SelectField>
              </label>
            )}
            <LessonComparison draft={draft} index={index} cards={cards} context={context} match={match} nearest={match === matches[0]} />
          </div>
        </Modal>
      )}
    </>
  );
}
