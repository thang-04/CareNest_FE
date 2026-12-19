import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Circle, Copy, Trash2 } from '@/components/ui/icons';
import { Button } from '@/components';
import { ConfirmationModal } from '@/components/ui/ConfirmationModal';
import { DataTable } from '@/components/ui/DataTable';
import { Card, Notice } from '@/components/education-plan/eduUi';
import { docReview } from '@/components/education-plan/planUi';
import { PlanErrorSummary, ReviewActions } from '@/components/education-plan/reviewUi';
import { RequestExtensionAction } from '@/components/education-plan/DeadlineWidgets';
import { usePolling } from '@/hooks/usePolling';
import { useEducationPlan } from '@/hooks/education-plan/useEducationPlan';
import { numberGoals } from '@/models/education-plan/goalTable';
import { submitEntryOf } from '@/models/education-plan/reviewHistory.mjs';
import { classPlanVersionPath } from '@/models/education-plan/planVersions.mjs';
import { BLOCKED_TEXT } from '@/models/education-plan/deadline.mjs';
import { missingYearLabels, yearErrorLabels } from '@/models/education-plan/yearPlacement.mjs';
import {
  beforePlanReview,
  placementSources,
  remainingSemesterParts,
  unplacedFromErrorDetails,
} from '@/models/education-plan/semesterPlacement.mjs';
import { coverageOf, ddmm, normalizeTheme, themeBranchGroups, themeGoalBlocks, yearWeeks } from '@/models/education-plan/classPlan';

const MISSING_LABEL = { branch: 'tên chủ đề nhánh', theme: 'kế hoạch chủ đề', week: 'kế hoạch tuần' };

/**
 * Tiến độ học kỳ ở đầu trang kế hoạch giáo dục chủ đề: gửi/duyệt gói học kỳ một lần (cùng đơn vị với trang danh sách),
 * và danh sách từng chủ đề, từng tuần với phần còn thiếu để làm theo thứ tự. Mục thiếu do BE trả (`pkg.missing`).
 */
export function useSemesterProgress({ ctx, pkg, classId, themeId, weekStart = null, draft, saver, editMode, onRevised }) {
  const { user, classThemePlans, weekPlans, dayPlans, actOnClassDoc, requestExtension, eduConfig, refreshClassDocs } = useEducationPlan();
  const { yearPlan, canComposeClassDocs, branchPlan } = ctx;
  const [confirmRevise, setConfirmRevise] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [blocked, setBlocked] = useState(null);
  const [reported, setReported] = useState(null);
  // EDU-80: MT chưa được xếp vào ngày nào, báo theo chủ đề; { id } (Web tự tính) | { groups } (BE trả 7396)
  const [unplaced, setUnplaced] = useState(null);
  const [yearIssue, setYearIssue] = useState(null);
  // EDU-112: a colleague may fill the gaps on another page. Never replace a local edit.
  const checked = !!pkg && reported?.id === pkg.id;
  const reportedParts = pkg && pkg.status !== 'APPROVED' ? (reported?.snapshot === pkg ? reported.items : pkg.missing || []) : [];
  const allMissing = remainingSemesterParts(reportedParts, { draft, themeId, weekStart });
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
        const sending = action === 'submit' || action === 'principal_publish';
        if (sending) {
          const labels = yearErrorLabels(error, yearPlan.domains);
          if (labels.length) {
            setYearIssue({ id: pkg.id, labels, snapshot: pkg });
            return true;
          }
        }
        if (
          (action === 'submit' || action === 'principal_publish') &&
          Array.isArray(details) &&
          details.some((item) => item?.themeId && MISSING_LABEL[item.kind])
        ) {
          setReported({ id: pkg.id, snapshot: pkg, items: details });
          return true;
        }
        const groups = unplacedFromErrorDetails(details);
        if (sending && groups.length) {
          setUnplaced({ id: pkg.id, groups, snapshot: pkg });
          return true;
        }
      },
    });
    if (out) {
      setBlocked(null);
      setYearIssue(null);
      setReported(null);
      setUnplaced(null);
    }
    return out;
  };
  const inPlan = (x) => String(x.classId) === String(classId) && String(x.yearPlanId) === String(yearPlan.id);
  const docOfTheme = (id) => classThemePlans.find((x) => inPlan(x) && String(x.themeId) === String(id)) || null;
  const docOfWeek = (start) => weekPlans.find((w) => inPlan(w) && w.weekStart === start) || null;

  // EDU-80 (Tiền 19/12/2026): gói học kỳ còn MT chưa được xếp vào ngày nào thì không gửi duyệt; báo theo chủ đề (BE chặn 7396)
  const source = placementSources({ themeId, weekStart, draft, docOfTheme, docOfWeek });
  const unplacedByTheme = themes
    .map((t) => {
      const gs = themeGoalBlocks(yearPlan.domains, numbers, t.id, source.theme(t.id)?.customTicks).flatMap((b) => b.goals);
      const weeksOfTheme = rows
        .filter((r) => r.type === 'week' && String(r.theme.id) === String(t.id))
        .map((w) => ({ start: w.start, offDays: w.offDays, doc: source.week(w.start) }));
      const labels = coverageOf(
        gs,
        normalizeTheme(
          source.theme(t.id),
          gs.map((g) => g.id),
        ),
        weeksOfTheme,
      ).missing.map((g) => g.label ?? `MT${g.no}`);
      return { themeId: String(t.id), name: t.name, labels };
    })
    .filter((g) => g.labels.length);
  const unplacedGroups =
    unplaced && unplaced.id === pkg.id && pkg.status !== 'APPROVED'
      ? unplaced.snapshot === pkg && !draft
        ? unplaced.groups
        : unplacedByTheme
      : [];

  const checkYear = () =>
    missingYearLabels({
      semesterNo: pkg.semesterNo,
      domains: yearPlan.domains,
      rows,
      source,
      dayPlans,
      classId,
      planId: yearPlan.id,
    });
  const yearLabels =
    yearIssue && yearIssue.id === pkg.id && pkg.status !== 'APPROVED' && !unplacedByTheme.length
      ? yearIssue.snapshot === pkg && !draft
        ? yearIssue.labels
        : checkYear()
      : [];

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
            onRequest={(note, options) => requestExtension({ kind: 'semester', docKey: pkg.id, version: pkg.version }, note, options)}
          />
        )}
        <ReviewActions
          name={`học kỳ ${pkg.semesterNo}`}
          sendTo={review.sendTo}
          sendLabel={`Gửi duyệt học kỳ ${pkg.semesterNo}`}
          can={review.can}
          approveLabel={review.approveLabel}
          approveAction={review.approveAction}
          onSendBlocked={(message) => {
            setReported(null);
            setUnplaced(null);
            setYearIssue(null);
            setBlocked({ id: pkg.id, reason: pkg.blockedReason, message });
          }}
          beforeOpen={(next) => {
            setBlocked(null);
            setReported(null);
            setUnplaced(null);
            setYearIssue(null);
            return beforePlanReview(next, review.principalPublish, {
              missing: allMissing.length,
              unplaced: unplacedByTheme,
              checkYear,
              report: (kind) => {
                if (kind === 'missing') setReported({ id: pkg.id });
                if (kind === 'theme') setUnplaced({ id: pkg.id });
                if (kind === 'year') setYearIssue({ id: pkg.id });
              },
            });
          }}
          showSend={
            !review.principalPublish &&
            (!!pkg.permissions?.canEdit || !!pkg.permissions?.canSubmit || (canComposeClassDocs && pkg.status === 'DRAFT'))
          }
          sendDisabledReason={BLOCKED_TEXT[pkg.blockedReason]}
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
        {blocked && blocked.id === pkg.id && blocked.reason === pkg.blockedReason && !review.can.send && pkg.status === 'DRAFT' && (
          <PlanErrorSummary>{blocked.message}</PlanErrorSummary>
        )}
        {yearLabels.length > 0 && <PlanErrorSummary>Năm học còn mục tiêu chưa được xếp: {yearLabels.join(', ')}.</PlanErrorSummary>}
        {unplacedGroups.length > 0 && (
          <PlanErrorSummary>
            Chưa gửi duyệt được học kỳ {pkg.semesterNo}: còn mục tiêu chưa được xếp vào ngày nào.
            <ul>
              {unplacedGroups.map((g) => (
                <li key={g.themeId}>
                  <Link to={path(`/education/class/${classId}/themes/${g.themeId}`)}>
                    Chủ đề {themeNo(g.themeId)}: {g.name}
                  </Link>
                  : {g.labels.join(', ')}
                </li>
              ))}
            </ul>
          </PlanErrorSummary>
        )}
        {items.length > 0 && (
          <Card title={`Tiến độ học kỳ ${pkg.semesterNo} · ${themes.length} chủ đề`} className="mb-16">
            <PlanErrorSummary>Chưa gửi duyệt được: còn thiếu {allMissing.length} mục.</PlanErrorSummary>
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
