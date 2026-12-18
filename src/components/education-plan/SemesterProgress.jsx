import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Circle, Copy, Trash2 } from '@/components/ui/icons';
import { Button } from '@/components';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { DataTable } from '@/components/ui/DataTable';
import { Card, Notice } from '@/components/education-plan/eduUi';
import { docReview } from '@/components/education-plan/planUi';
import { ReviewActions } from '@/components/education-plan/reviewUi';
import { RequestExtensionAction } from '@/components/education-plan/DeadlineWidgets';
import { usePolling } from '@/hooks/usePolling';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { numberGoals } from '@/models/education-plan/goalTable';
import { submitEntryOf } from '@/models/education-plan/reviewHistory.mjs';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';
import { BLOCKED_TEXT } from '@/models/education-plan/deadline.mjs';
import { coverageOf, ddmm, normalizeTheme, themeBranchGroups, themeGoalBlocks, yearWeeks } from '@/models/education-plan/classPlan';

const MISSING_LABEL = { branch: 'tên chủ đề nhánh', theme: 'kế hoạch chủ đề', week: 'kế hoạch tuần' };

/**
 * Tiến độ học kỳ ở đầu trang kế hoạch giáo dục chủ đề: gửi/duyệt gói học kỳ một lần (cùng đơn vị với trang danh sách),
 * và danh sách từng chủ đề, từng tuần với phần còn thiếu để làm theo thứ tự. Mục thiếu do BE trả (`pkg.missing`).
 */
export function useSemesterProgress({ ctx, pkg, classId, themeId, weekStart = null, saver, editMode, onRevised }) {
  const { user, classThemePlans, weekPlans, actOnClassDoc, requestExtension, eduConfig, refreshClassDocs } = useEducationPlan();
  const { yearPlan, canComposeClassDocs, branchPlan } = ctx;
  const [confirmRevise, setConfirmRevise] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [reported, setReported] = useState(null);
  // EDU-112: a colleague may fill the gaps on another page. Never replace a local edit.
  const checked = !!pkg && reported?.id === pkg.id;
  const allMissing = pkg && pkg.status !== 'APPROVED' ? (reported?.snapshot === pkg ? reported.items : pkg.missing || []) : [];
  usePolling(() => refreshClassDocs().catch(() => {}), {
    enabled: checked && allMissing.length > 0 && !editMode && !saver.unsaved && !saver.saving,
  });
  if (!yearPlan || !pkg || pkg.unreleased) return {};

  const path = (to) => classPlanVersionPath(to, ctx.superseded ? yearPlan.id : null);
  const themeIds = (pkg.themeIds || []).map(String);
  const themes = yearPlan.themes
    .filter((t) => t.start && t.end && themeIds.includes(String(t.id)))
    .sort((a, b) => a.start.localeCompare(b.start));
  const allThemes = [...yearPlan.themes].filter((t) => t.start && t.end).sort((a, b) => a.start.localeCompare(b.start));
  const numbers = numberGoals(yearPlan.domains);
  const rows = yearWeeks(yearPlan);
  const branch = branchPlan;
  const review = docReview('branch', pkg, ctx, user, eduConfig);
  const act = async (action, note, saved, extra) => {
    const version = saved?.dossierVersion ?? pkg.version;
    const out = await actOnClassDoc('semester', pkg.id, { action, note, ...extra }, user, {
      version,
      onError: (error) => {
        const details = error.details?.details;
        if (
          (action === 'submit' || action === 'principal_publish') &&
          Array.isArray(details) &&
          details.some((item) => item?.themeId && MISSING_LABEL[item.kind])
        ) {
          setReported({ id: pkg.id, snapshot: pkg, items: details });
        }
      },
    });
    if (out) setReported(null);
    return out;
  };
  const docOfTheme = (id) => classThemePlans.find((x) => x.classId === classId && x.yearPlanId === yearPlan.id && x.themeId === id) || null;
  const docOfWeek = (start) =>
    weekPlans.find((w) => w.classId === classId && w.yearPlanId === yearPlan.id && w.weekStart === start) || null;

  // EDU-80 (FR-031): kế hoạch giáo dục chủ đề thiếu MT chỉ cảnh báo trong hộp gửi; học kỳ cuối do BE chặn (7397)
  const untaught = themes.flatMap((t) => {
    const gs = themeGoalBlocks(yearPlan.domains, numbers, t.id, docOfTheme(t.id)?.customTicks).flatMap((b) => b.goals);
    const weeksOfTheme = rows
      .filter((r) => r.type === 'week' && r.theme.id === t.id)
      .map((w) => ({ start: w.start, offDays: w.offDays, doc: docOfWeek(w.start) }));
    return coverageOf(
      gs,
      normalizeTheme(
        docOfTheme(t.id),
        gs.map((g) => g.id),
      ),
      weeksOfTheme,
    ).missing.map((g) => g.label ?? `MT${g.no}`);
  });

  const themeNo = (id) => allThemes.findIndex((t) => String(t.id) === String(id)) + 1;
  const missingOf = (id, start) =>
    allMissing.filter((m) => String(m.themeId) === String(id) && (start ? m.weekStart === start : !m.weekStart));

  const Status = ({ missing, done }) =>
    missing.length > 0 ? (
      <span className="field__error nowrap">
        <AlertTriangle size={14} aria-hidden /> Thiếu {missing.map((m) => MISSING_LABEL[m.kind]).join(', ')}
      </span>
    ) : done ? (
      <span className="text-success text-sm nowrap">
        <CheckCircle2 size={14} aria-hidden /> Đã có nội dung
      </span>
    ) : (
      <span className="muted text-sm nowrap">
        <Circle size={14} aria-hidden /> Chưa soạn
      </span>
    );

  // Một dòng mỗi chủ đề (kế hoạch chủ đề) và mỗi nhánh/tuần của chủ đề, theo thứ tự làm
  const items =
    checked && allMissing.length > 0
      ? themes.flatMap((t) => [
          {
            key: `t-${t.id}`,
            head: true,
            here: String(t.id) === String(themeId) && !weekStart,
            to: path(`/education/class/${classId}/themes/${t.id}`),
            label: `Chủ đề ${themeNo(t.id)}: ${t.name} · Kế hoạch chủ đề`,
            time: `${ddmm(t.start)} → ${ddmm(t.end)}`,
            missing: missingOf(t.id),
            done: !!docOfTheme(t.id),
          },
          ...themeBranchGroups(yearPlan, branch, t.id).map((g) => {
            const first = g.weeks[0];
            const last = g.weeks[g.weeks.length - 1];
            return {
              key: `w-${t.id}-${first.start}`,
              muted: !g.name,
              here: g.weeks.some((w) => w.start === weekStart),
              to: path(`/education/class/${classId}/weeks/${first.start}`),
              label: `Kế hoạch tuần · nhánh ${g.no}: ${g.name || 'chưa đặt tên'}`,
              time: `Tuần ${g.weeks.map((w) => w.no).join('+')}: ${ddmm(first.start)} → ${ddmm(last.end)}`,
              missing: g.weeks.flatMap((w) => missingOf(t.id, w.start)),
              done: g.weeks.every((w) => !!docOfWeek(w.start)),
            };
          }),
        ])
      : [];

  return {
    actions: (
      <>
        {/* BE:EDU-116 — chỉ người tạo phiên bản điều chỉnh, quyền do BE trả; cùng kiểu nút với kế hoạch năm học */}
        {pkg.canDiscardRevision && (
          <Button variant="outline-danger" size="sm" icon={Trash2} onClick={() => setConfirmDiscard(true)}>
            Xóa phiên bản điều chỉnh
          </Button>
        )}
        {/* BE:EDU-109 (10) — cờ canRequestExtension do BE trả (người soạn / người duyệt đang tới lượt, hồ sơ quá hạn) */}
        {pkg.canRequestExtension && (
          <RequestExtensionAction
            title={`Đề nghị mở hạn: Học kỳ ${pkg.semesterNo}`}
            onRequest={(note, onError) => requestExtension({ kind: 'semester', docKey: pkg.id, version: pkg.version }, note, { onError })}
          />
        )}
        <ReviewActions
          name={`học kỳ ${pkg.semesterNo}`}
          sendTo={review.sendTo}
          sendLabel={`Gửi duyệt học kỳ ${pkg.semesterNo}`}
          can={review.can}
          approveLabel={review.approveLabel}
          approveAction={review.approveAction}
          beforeOpen={(next) => {
            if (next !== 'submit' || saver.unsaved || !allMissing.length) return true;
            setReported({ id: pkg.id });
            return false;
          }}
          showSend={
            !review.principalPublish &&
            (!!pkg.permissions?.canEdit || !!pkg.permissions?.canSubmit || (canComposeClassDocs && pkg.status === 'DRAFT'))
          }
          sendDisabledReason={BLOCKED_TEXT[pkg.blockedReason]}
          notes={untaught.length ? { submit: `MT chưa được dạy ngày nào: ${[...new Set(untaught)].join(', ')}.` } : {}}
          unsaved={saver.unsaved}
          onSave={saver.save}
          onAct={act}
          variant="btn--outline-primary"
          menu={{
            after: [...(pkg.canRevise ? [{ label: 'Tạo phiên bản điều chỉnh', icon: Copy, onClick: () => setConfirmRevise(true) }] : [])],
          }}
        />
      </>
    ),
    progress: (
      <>
        {pkg.status === 'REVIEW' && submitEntryOf(pkg)?.note && (
          <Notice tone="info">{`Ghi chú khi gửi (${submitEntryOf(pkg).by || '—'}): ${submitEntryOf(pkg).note}`}</Notice>
        )}
        {pkg.timeLocked && pkg.status === 'APPROVED' && canComposeClassDocs && (
          <Notice tone="info">Học kỳ đã bắt đầu, không điều chỉnh được nữa.</Notice>
        )}
        {items.length > 0 && (
          <Card title={`Tiến độ học kỳ ${pkg.semesterNo} · ${themes.length} chủ đề`} className="mb-16">
            <p className="ga-plan-error-summary field__error" role="alert">
              Chưa gửi duyệt được: còn thiếu {allMissing.length} mục.
            </p>
            <DataTable
              className="ga-plan-table ga-class-plan-table"
              rowKey="key"
              rows={items}
              columns={[
                {
                  key: 'what',
                  header: 'Nội dung',
                  render: (r) => (
                    <div className={r.head ? 'fw-600' : r.muted ? 'muted' : undefined} aria-current={r.here ? 'page' : undefined}>
                      <Link to={r.to}>{r.label}</Link>
                    </div>
                  ),
                },
                { key: 'time', header: 'Thời gian', className: 'nowrap', render: (r) => r.time },
                { key: 'status', header: 'Tình trạng', render: (r) => <Status missing={r.missing} done={r.done} /> },
              ]}
            />
          </Card>
        )}
        <ConfirmationModal
          open={confirmDiscard}
          danger
          title={`Xóa phiên bản điều chỉnh học kỳ ${pkg.semesterNo}?`}
          message="Mọi thay đổi trong phiên bản điều chỉnh sẽ mất, nội dung trở về bản đã ban hành. Học liệu đính kèm và lịch chủ đề nhánh không đổi lại."
          confirmLabel="Xóa phiên bản"
          onConfirm={async () => {
            setConfirmDiscard(false);
            await act('discard_revision');
          }}
          onClose={() => setConfirmDiscard(false)}
        />
        <ConfirmationModal
          open={confirmRevise}
          title={`Tạo phiên bản điều chỉnh học kỳ ${pkg.semesterNo}?`}
          message="Bản đã ban hành vẫn hiệu lực tới khi phiên bản mới được duyệt."
          confirmLabel="Tạo phiên bản"
          onConfirm={async () => {
            setConfirmRevise(false);
            // Tạo phiên bản xong vẫn ở chế độ xem; phải bấm Chỉnh sửa mới sửa được
            if (await act('revise')) onRevised?.();
          }}
          onClose={() => setConfirmRevise(false)}
        />
      </>
    ),
  };
}
