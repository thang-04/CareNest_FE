/**
 * Child records & child health (SRS screens #27–#35).
 *
 * @typedef {Object} HealthDeclaration   enrollment declaration (GBR-CP-02), never a diagnosis
 * @property {string} childId
 * @property {{ state: DeclarationState, items: string[] }} allergies   parent-provided; official as soon as the Vice Principal saves it
 * @property {{ state: DeclarationState, text: string }} diet
 * @property {{ state: DeclarationState, text: string }} otherNotes
 * @property {{ action: string, userId: string, userName: string, at: string, note?: string }[]} history
 *
 * @typedef {'REPORTED'|'NONE_REPORTED'|'NOT_PROVIDED'} DeclarationState
 *
 * @typedef {Object} HealthMeasurement
 * @property {string} id
 * @property {string} childId
 * @property {string|null} campaignId   health-check campaign; null = recorded outside a campaign
 * @property {string} date               yyyy-mm-dd; BE ghi (số đo mới = hôm nay, phiếu khám mới = hôm nay trong đợt), sửa giữ ngày (2026-11-04)
 * @property {number} heightCm
 * @property {number} weightKg
 * @property {number|null} headCircumferenceCm  phiếu khám (≤60 tháng) và dữ liệu cũ; kỳ cân đo không đo vòng đầu từ 2026-11-04
 * @property {MotorResult|null} grossMotor   mẫu cũ (trước phiếu Phụ lục II)
 * @property {MotorResult|null} fineMotor    mẫu cũ
 * @property {string} note               examination information, free text
 * @property {import('./healthExamForm').HealthExam|null} exam   phiếu Phụ lục II (kết quả trong đợt khám từ 2026-10-17)
 * @property {'DRAFT'|'CONCLUDED'|null} examStatus   phiếu nháp không hiện ở Sổ sức khỏe, xu hướng
 * @property {MeasurementSource} source  computed by the service
 * @property {number} ageMonths          computed by the service
 * @property {number|null} bmi           computed by the service, 1 chữ số
 * @property {BmiStatus|null} bmiStatus  mức BMI theo tuổi chuẩn WHO (HLT-18): chỉ số đo của kỳ cân đo; null với phiếu khám
 * @property {number|null} bmiZScore     z-score BMI theo tuổi, 2 chữ số, đi cùng bmiStatus
 * @property {HeadCircumferenceStatus|null} headCircumferenceStatus
 * @property {FollowUpLevel} followUpLevel   theo kết luận bác sĩ (HLT-10); số đo của kỳ cân đo: UNAVAILABLE
 * @property {'NORMAL'|'ISSUE'|'REFERRAL'|'TB_RISK'|'FOLLOWING_NO_NEW'|'FOLLOWING_NEW'|null} conclusionCategory
 * @property {boolean} published         visible to linked parents (GBR-HLT-05); BE công bố ngay khi lưu, trừ phiếu nháp (2026-10-23)
 * @property {string} measuredBy / measuredByName
 * @property {{ at, userId, userName, reason, changes: { field, from, to }[] }[]} edits  (GBR-HLT-03)
 *
 * @typedef {'NO_ABNORMALITY'|'ABNORMAL'} MotorResult
 * @typedef {'NORMAL'|'SMALL'|'LARGE'|'NOT_MEASURED'} HeadCircumferenceStatus
 * @typedef {'NONE'|'KNOWN_STABLE'|'WATCH'|'CLOSE_WATCH'|'UNAVAILABLE'} FollowUpLevel
 * @typedef {'SEVERE_THINNESS'|'THINNESS'|'NORMAL'|'OVERWEIGHT_RISK'|'OVERWEIGHT'|'OBESE'} BmiStatus
 * @typedef {'EXAM'|'LEGACY'|'MEASUREMENT_ONLY'} MeasurementSource
 */

export const MEASUREMENT_SOURCE = { EXAM: 'EXAM', LEGACY: 'LEGACY', MEASUREMENT_ONLY: 'MEASUREMENT_ONLY' };

export const MEASUREMENT_SOURCE_LABELS = {
  EXAM: 'Phiếu khám',
  LEGACY: 'Mẫu cũ',
  MEASUREMENT_ONLY: 'Cân đo, chưa có kết luận bác sĩ',
};

export const DECLARATION_STATE = {
  REPORTED: 'REPORTED',
  NONE_REPORTED: 'NONE_REPORTED',
  NOT_PROVIDED: 'NOT_PROVIDED',
};

export const ALLERGY_STATE_LABELS = {
  REPORTED: 'Có dị ứng',
  NONE_REPORTED: 'Phụ huynh báo không có dị ứng',
  NOT_PROVIDED: 'Chưa cung cấp',
};

export const DIET_STATE_LABELS = {
  REPORTED: 'Có chế độ ăn riêng',
  NONE_REPORTED: 'Không có chế độ ăn riêng',
  NOT_PROVIDED: 'Chưa cung cấp',
};

export const NOTE_STATE_LABELS = {
  REPORTED: 'Có thông tin',
  NONE_REPORTED: 'Không có',
  NOT_PROVIDED: 'Chưa cung cấp',
};

export const MOTOR_RESULT = { NO_ABNORMALITY: 'NO_ABNORMALITY', ABNORMAL: 'ABNORMAL' };

export const MOTOR_RESULT_LABELS = { NO_ABNORMALITY: 'Không ghi nhận bất thường', ABNORMAL: 'Có bất thường' };

// Vòng đầu do BE trả (phiếu khám theo lựa chọn bác sĩ; mẫu cũ theo khoảng tạm); nhãn trung tính, không phải chẩn đoán.
export const HEAD_CIRCUMFERENCE_STATUS = { NORMAL: 'NORMAL', SMALL: 'SMALL', LARGE: 'LARGE', NOT_MEASURED: 'NOT_MEASURED' };

export const HEAD_CIRCUMFERENCE_STATUS_LABELS = {
  NORMAL: 'Trong chuẩn',
  SMALL: 'Bé hơn chuẩn',
  LARGE: 'To hơn chuẩn',
  NOT_MEASURED: 'Không đo',
};

/** Mức BMI theo tuổi chuẩn WHO do BE xếp cho số đo của kỳ cân đo (HLT-18): chỉ đánh dấu sàng lọc, không chẩn đoán (HLT-12). */
export const BMI_STATUS = {
  SEVERE_THINNESS: 'SEVERE_THINNESS',
  THINNESS: 'THINNESS',
  NORMAL: 'NORMAL',
  OVERWEIGHT_RISK: 'OVERWEIGHT_RISK',
  OVERWEIGHT: 'OVERWEIGHT',
  OBESE: 'OBESE',
};

export const BMI_STATUS_LABELS = {
  SEVERE_THINNESS: 'Gầy còm nặng',
  THINNESS: 'Gầy còm',
  NORMAL: 'Bình thường',
  OVERWEIGHT_RISK: 'Nguy cơ thừa cân',
  OVERWEIGHT: 'Thừa cân',
  OBESE: 'Béo phì',
};

/** Khóa của progress.bmi BE trả (số trẻ theo từng mức cảnh báo; không đếm mức bình thường), theo thứ tự hiển thị. */
export const BMI_PROGRESS_KEYS = {
  SEVERE_THINNESS: 'severeThinness',
  THINNESS: 'thinness',
  OVERWEIGHT_RISK: 'overweightRisk',
  OVERWEIGHT: 'overweight',
  OBESE: 'obese',
};

// KNOWN_STABLE: vấn đề đã biết, không thay đổi — không phải cảnh báo; "Cần theo dõi" là vấn đề có thể chuyển biến (user chốt 2026-10-21).
export const FOLLOW_UP_LEVEL = {
  NONE: 'NONE',
  KNOWN_STABLE: 'KNOWN_STABLE',
  WATCH: 'WATCH',
  CLOSE_WATCH: 'CLOSE_WATCH',
  UNAVAILABLE: 'UNAVAILABLE',
};

export const FOLLOW_UP_LEVEL_LABELS = {
  NONE: 'Không ghi nhận bất thường',
  KNOWN_STABLE: 'Vấn đề đã biết, ổn định',
  WATCH: 'Cần theo dõi',
  CLOSE_WATCH: 'Cần theo dõi sát – đề nghị khám chuyên khoa',
  UNAVAILABLE: 'Chưa có kết luận bác sĩ',
};

/** Nhãn ngắn cho ô bảng. */
export const FOLLOW_UP_LEVEL_SHORT_LABELS = { ...FOLLOW_UP_LEVEL_LABELS, CLOSE_WATCH: 'Cần theo dõi sát' };

// Phụ huynh xem toàn bộ phiếu đã công bố (user chốt 2026-10-15, giữ 2026-10-17; chờ BE ghi).
export const PARENT_VISIBLE_HEALTH_TEXT =
  'toàn bộ phiếu khám (số đo, các phần khám, kết luận, lời tư vấn, chuyển khám), biểu đồ và ghi chú khám';

/**
 * Parent account state as stored on child.guardians[i].accountStatus: chưa có tài khoản liên kết với trẻ, hoặc trạng thái
 * tài khoản (`UserStatus` BE: ACTIVE / INACTIVE = bị khóa, AUTH-19).
 */
export const PARENT_ACCOUNT_STATUS = {
  NOT_ACTIVATED: 'NOT_ACTIVATED',
  ACTIVE: 'ACTIVE',
  INACTIVE: 'INACTIVE',
};

export const PARENT_ACCOUNT_STATUS_LABELS = {
  NOT_ACTIVATED: 'Chưa kích hoạt',
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Đã khóa',
};

export const SMS_STATUS = { SENT: 'SENT', FAILED: 'FAILED' };

export const SMS_STATUS_LABELS = { SENT: 'Đã gửi SMS', FAILED: 'Gửi SMS lỗi' };

/** Quan hệ phụ huynh–trẻ trên hồ sơ; tài khoản dùng cùng 6 loại (user chốt 2026-10-28, D-5a B); file Excel chỉ nhận các giá trị này. */
export const GUARDIAN_RELATIONS = ['Bố', 'Mẹ', 'Ông', 'Bà', 'Anh/chị', 'Người giám hộ'];

/** Số phụ huynh tối đa trên hồ sơ một trẻ; BE cũng chặn (user chốt 2026-10-28, D-5b A). */
export const MAX_GUARDIANS = 3;

export const AI_TREND_STATUS = { OK: 'OK', NOT_ENOUGH_DATA: 'NOT_ENOUGH_DATA', FAILED: 'FAILED' };

/** Loại gợi ý theo dõi trong nhận định xu hướng; hệ thống (BE) quyết định loại được dùng, không có loại "đi khám" (HLT-21). */
export const TREND_FOLLOW_UP_LABELS = {
  RECHECK_NEXT_ROUND: 'Theo dõi ở kỳ cân đo sau',
  TALK_TO_PARENT: 'Trao đổi với phụ huynh',
  REMEASURE: 'Đo lại để xác nhận',
};

/** Giới hạn nội dung nhận định xu hướng, giống BE `HealthTrendContentRules` (HLT-21). */
/** Trạng thái bản nhận định xu hướng: nháp chờ GV chủ nhiệm duyệt, đã duyệt thì phụ huynh xem được (HLT-05, HLT-21). */
export const TREND_REVIEW_STATUS_LABELS = { DRAFT: 'Bản nháp AI – chờ giáo viên chủ nhiệm duyệt', APPROVED: 'Đã duyệt' };

export const TREND_CONTENT_LIMITS = { overview: 500, item: 300, positives: 3 };

/** Khoảng thời gian của biểu đồ và của phân tích AI (HLT-21), giá trị khớp BE `HealthTrendPeriod`. */
export const TREND_PERIODS = [
  { key: 'MONTHS_6', label: '6 tháng', months: 6, phrase: '6 tháng qua' },
  { key: 'MONTHS_12', label: '12 tháng', months: 12, phrase: '12 tháng qua' },
  { key: 'ALL', label: 'Toàn bộ', months: null, phrase: 'toàn bộ quá trình theo dõi' },
];

/** Columns of the enrollment template (CSV / Excel), in order. */
export const IMPORT_COLUMNS = [
  { key: 'fullName', label: 'Họ tên trẻ', required: true },
  { key: 'dateOfBirth', label: 'Ngày sinh (dd/mm/yyyy)', required: true },
  { key: 'gender', label: 'Giới tính (Nam/Nữ)', required: true },
  { key: 'guardianName', label: 'Họ tên phụ huynh', required: true },
  { key: 'relation', label: 'Quan hệ (Bố, Mẹ, Ông, Bà, Anh/chị, Người giám hộ)', required: true },
  { key: 'phone', label: 'Số điện thoại', required: true },
  // CCCD phụ huynh bắt buộc cả khi nhập Excel (user chốt 2026-10-21); file mẫu cũ thiếu cột này không nhập được.
  { key: 'guardianIdNumber', label: 'Số CCCD phụ huynh', required: true },
  { key: 'email', label: 'Email', required: false },
  // Báo ăn = trẻ ăn ở trường; Không thì bỏ qua dị ứng, chế độ ăn (CHD-13).
  { key: 'mealRegistered', label: 'Báo ăn (Có/Không, để trống = Có)', required: false },
  { key: 'allergies', label: 'Dị ứng (để trống = chưa cung cấp, "Không" = không có)', required: false },
  { key: 'diet', label: 'Chế độ ăn (để trống = chưa cung cấp, "Không" = không có)', required: false },
  // Hành chính và tiền sử bắt buộc trừ CCCD trẻ, nhóm máu (user chốt 2026-10-22); file mẫu cũ thiếu cột không nhập được.
  { key: 'idNumber', label: 'Số CCCD/mã định danh của trẻ', required: false },
  { key: 'premature', label: 'Sinh non (Có/Không)', required: true },
  // Bắt buộc mọi trẻ, khớp cột Sinh non (user chốt 2026-11-04); file cũ ghi "(bắt buộc khi sinh non)" vẫn khớp cột theo phần trước " (".
  { key: 'gestationWeeks', label: 'Tuần thai khi sinh (20–42)', required: true },
  { key: 'ethnicity', label: 'Dân tộc', required: true },
  { key: 'beneficiary', label: 'Đối tượng', required: true },
  { key: 'bloodType', label: 'Nhóm máu', required: false },
  { key: 'province', label: 'Nơi ở - Tỉnh/thành', required: true },
  { key: 'ward', label: 'Nơi ở - Phường/xã', required: true },
  { key: 'street', label: 'Nơi ở - Số nhà/thôn/xóm', required: true },
  { key: 'selfHistory', label: 'Tiền sử bản thân ("Không" hoặc tên bệnh)', required: true },
  { key: 'familyHistory', label: 'Tiền sử gia đình ("Không" hoặc tên bệnh)', required: true },
  { key: 'tbContact', label: 'Tiếp xúc người bệnh lao (Có/Không)', required: true },
  // Bắt buộc khi cột trên là "Có" (user chốt 2026-10-21); kiểm theo dòng.
  { key: 'tbContactDate', label: 'Ngày tiếp xúc người bệnh lao gần nhất (dd/mm/yyyy)', required: false },
  ...[2, 3].flatMap((n) => [
    { key: 'guardianName' + n, label: 'Họ tên phụ huynh ' + n, required: false },
    { key: 'relation' + n, label: 'Quan hệ phụ huynh ' + n, required: false },
    { key: 'phone' + n, label: 'Số điện thoại phụ huynh ' + n, required: false },
    { key: 'guardianIdNumber' + n, label: 'Số CCCD phụ huynh ' + n, required: false },
    { key: 'email' + n, label: 'Email phụ huynh ' + n, required: false },
  ]),
  { key: 'accountRecipientIdNumber', label: 'CCCD phụ huynh nhận tài khoản', required: false },
  { key: 'childPhoto', label: 'Ảnh trẻ', required: false },
  ...[1, 2, 3].map((n) => ({ key: 'photo' + n, label: 'Ảnh phụ huynh ' + n, required: false })),
];

export const MEASUREMENT_FIELD_LABELS = {
  date: 'Ngày đo',
  heightCm: 'Chiều cao (cm)',
  weightKg: 'Cân nặng (kg)',
  headCircumferenceCm: 'Vòng đầu (cm)',
  grossMotor: 'Vận động thô',
  fineMotor: 'Vận động tinh',
  note: 'Ghi chú khám',
};

/**
 * Trục biểu đồ tăng trưởng theo nhóm tuổi: trẻ cùng nhóm dùng chung thang để so sánh, thang hẹp để thấy rõ độ dốc.
 * Chỉ là khung hiển thị, không phải ngưỡng đánh giá dinh dưỡng; số đo ngoài khung thì biểu đồ tự nới trục.
 */
export const GROWTH_CHART_AXES = {
  DEFAULT: { height: { min: 85, max: 120, step: 5 }, weight: { min: 8, max: 24, step: 2 }, head: { min: 44, max: 54, step: 2 } },
  'ag-2': { height: { min: 80, max: 100, step: 5 }, weight: { min: 8, max: 18, step: 2 }, head: { min: 44, max: 52, step: 2 } },
  'ag-3': { height: { min: 85, max: 105, step: 5 }, weight: { min: 10, max: 20, step: 2 }, head: { min: 44, max: 52, step: 2 } },
  'ag-4': { height: { min: 90, max: 115, step: 5 }, weight: { min: 12, max: 22, step: 2 }, head: { min: 46, max: 54, step: 2 } },
  'ag-5': { height: { min: 95, max: 120, step: 5 }, weight: { min: 14, max: 24, step: 2 }, head: { min: 46, max: 54, step: 2 } },
};

export const growthAxesFor = (ageGroupId) => GROWTH_CHART_AXES[ageGroupId] || GROWTH_CHART_AXES.DEFAULT;

/** Lịch sử sửa hồ sơ (BE `child_history`, `ChildHistoryAction`): nhãn hành động; BE giả ghi trường thô nên cần nhãn trường. */
export const CHILD_HISTORY_ACTION_LABELS = {
  ENROLLED: 'Tiếp nhận',
  UPDATED: 'Sửa hồ sơ',
  WITHDRAWN: 'Nghỉ học',
  READMITTED: 'Tiếp nhận lại',
  LEAVE_SCHEDULED: 'Hẹn nghỉ học',
  LEAVE_CANCELLED: 'Hủy lịch nghỉ học',
};
export const CHILD_HISTORY_FIELD_LABELS = {
  fullName: 'Họ tên',
  dateOfBirth: 'Ngày sinh',
  gender: 'Giới tính',
  guardians: 'Phụ huynh',
  mealRegistered: 'Báo ăn',
};

/** BE:CHD-11 — yêu cầu sửa hồ sơ/khai báo trẻ do GV gửi, HT/PHT duyệt. Giá trị khớp `ProfileChangeKind`/`ProfileChangeStatus`. */
export const PROFILE_CHANGE_KIND = { PROFILE: 'PROFILE', HEALTH_DECLARATION: 'HEALTH_DECLARATION' };
export const PROFILE_CHANGE_KIND_LABELS = {
  PROFILE: 'Sửa hồ sơ',
  HEALTH_DECLARATION: 'Sửa khai báo ăn và sức khỏe',
};
export const PROFILE_CHANGE_STATUS = { PENDING: 'PENDING', APPROVED: 'APPROVED', REJECTED: 'REJECTED', CANCELLED: 'CANCELLED' };
export const PROFILE_CHANGE_STATUS_LABELS = {
  PENDING: 'Chờ duyệt',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Bị từ chối',
  CANCELLED: 'Đã thay bằng yêu cầu mới',
};
