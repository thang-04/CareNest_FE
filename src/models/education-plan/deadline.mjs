// BE quyết định hạn theo EDU-74/76/94. Nhãn tự cập nhật khi tab còn mở qua ngày.

import { devNow } from '../../utils/devClock.js';

const ddmm = (iso) => (iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}` : '');

const ISSUED = new Set(['APPROVED', 'SENT', 'REPLACED']);

/** EDU-109: hồ sơ chưa ban hành đã qua hạn hiệu lực (BE trả deadlineState OVERDUE, kể cả Chờ duyệt). */
export function isOverdueDoc(doc) {
  if (!doc || ISSUED.has(doc.status)) return false;
  return (
    doc.deadlineState === 'OVERDUE' ||
    doc.timeLock?.deadlineState === 'OVERDUE' ||
    doc.reviewDeadline?.locked === true ||
    doc.timeLock?.reviewDeadline?.locked === true
  );
}

/**
 * BE:EDU-76/109 — thẻ hạn của trang lập/sửa kế hoạch năm, tổ khi đã khóa gửi; null khi chưa khóa. Bản đã có: BE trả
 * timeLock.timeLocked. Bản đang lập chưa có trên BE: hạn là ngày bắt đầu năm học.
 */
export function planFormDeadline({ plan, yearStart, today }) {
  if (plan) {
    if (ISSUED.has(plan.status) || !plan.timeLock?.timeLocked) return null;
    return { ...plan.timeLock, deadlineState: 'OVERDUE' };
  }
  return yearStart && today >= yearStart ? { deadline: yearStart, deadlineState: 'OVERDUE' } : null;
}

/** { tone, label } cho StatusBadge; null khi không có hạn hoặc đã ban hành sau hạn. */

const schoolDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' });
export const deadlineToday = () => schoolDate.format(devNow());

// EDU-79/109/111: đến đúng ngày hết hạn thì khóa lại, kể cả khi trang đã mở từ hôm trước.
const editableDossier = (dossier) => ['DRAFT', 'REJECTED'].includes(dossier?.status);

export function hasOpenDossierExtension(dossier, today) {
  return editableDossier(dossier) && !!dossier.extendedTo && today < dossier.extendedTo;
}

export function canEditDossierWeek(dossier, themeStart, today) {
  if (!editableDossier(dossier) || dossier.blockedReason === 'SEMESTER_NOT_RELEASED') return false;
  return today < (dossier.extendedTo || dossier.deadline || themeStart);
}

export function deadlineLabel(doc, today) {
  if (!doc?.deadline) return null;
  // EDU-109: hạn hiệu lực = hạn mở thêm hoặc hạn gốc, không còn ngày ân hạn
  const effective = doc.extendedTo || doc.deadline;
  const due = ddmm(effective);
  if (doc.deadlineState === 'NEAR' && today && today >= effective) {
    return { tone: 'red', label: `Hạn: Quá hạn (${due})` };
  }
  switch (doc.deadlineState) {
    case 'NEAR': {
      const left = doc.daysLeft == null ? 'Gần đến hạn' : `Còn ${doc.daysLeft} ngày`;
      return { tone: 'orange', label: `Hạn: ${due} · ${left}` };
    }
    case 'OVERDUE':
      return { tone: 'red', label: `Hạn: Quá hạn (${due})` };
    case 'ON_TIME':
      return { tone: 'green', label: 'Hạn: Đúng hạn' };
    case 'LATE':
    case 'ISSUED':
      return null; // EDU-109: ban hành sau hạn không hiện nhãn hạn
    default:
      return { tone: 'gray', label: `Hạn: ${due}` };
  }
}

/** Lý do không gửi được (blockedReason của BE). */
export const BLOCKED_TEXT = {
  DEADLINE_PASSED: 'Kế hoạch đã quá hạn. Cần Hiệu trưởng mở hạn để gửi duyệt.',
  // BE:EDU-118: giáo án ngày đã lưu trước vẫn sửa được, chỉ chưa gửi kế hoạch giáo dục ngày
  SEMESTER_NOT_RELEASED:
    'Kế hoạch giáo dục chủ đề của học kỳ chưa ban hành nên chưa gửi duyệt được kế hoạch giáo dục ngày. Kế hoạch giáo dục chủ đề gửi duyệt ở trang Kế hoạch giáo dục chủ đề.',
};

/** BE:EDU-118: lý do chưa soạn được giáo án ngày mới (dayComposeBlocked của hồ sơ chủ đề), null = soạn được. */
export function dayComposeText(dossier, semesterNo) {
  if (!dossier) {
    return semesterNo
      ? `Kế hoạch giáo dục chủ đề của học kỳ ${semesterNo} chưa được duyệt.`
      : 'Chưa xác định được học kỳ của chủ đề.';
  }
  if (dossier?.dayComposeBlocked === 'SEMESTER_UNKNOWN') return 'Chưa xác định được học kỳ của chủ đề.';
  if (dossier?.dayComposeBlocked === 'SEMESTER_NOT_RELEASED')
    return `Kế hoạch giáo dục chủ đề của học kỳ ${dossier.themeSemesterNo} chưa được duyệt.`;
  return null;
}

/** Khóa kế hoạch giáo dục chủ đề của lớp + kế hoạch tổ (sp_), kế hoạch giáo dục ngày (ds_), giáo án ngày (dd_) theo khóa giáo án tuần. */
export const semesterKey = (classId, yearPlanId, no) => `sp_${classId}_${yearPlanId}_${no}`;
export const dossierKey = (classId, themeId) => `ds_${classId}_${themeId}`;
export const dayKeyOf = (weekKey) => (weekKey?.startsWith('wp_') ? `dd_${weekKey.slice(3)}` : weekKey);
