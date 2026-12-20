// Biểu hiện giáo viên tự chọn (không suy ra từ nhiệt độ); thứ tự hiển thị trên form
export const HEALTH_SYMPTOMS = { FEVER: 'Sốt', COUGH: 'Ho', RUNNY_NOSE: 'Sổ mũi', FLU: 'Cảm cúm', TIRED: 'Mệt mỏi', OTHER: 'Khác' };

/*
 * Xử trí khi trẻ có dấu hiệu cần lưu ý (TTLT 13/2016/TTLT-BYT-BGDĐT Điều 9: theo dõi, sơ cứu, thông báo gia đình,
 * chuyển cơ sở khám chữa bệnh). Giáo viên ghi việc đã làm, không chẩn đoán; chẩn đoán do nhân viên y tế ghi sổ khám bệnh.
 * Mỗi lần xử trí là một lần ghi nhận mới có giờ và người ghi (vết lưu trong ngày). Cần chốt 15/10/2026.
 */
export const HEALTH_ACTIONS = {
  MONITOR: 'Theo dõi tại lớp',
  MEDICAL_ROOM: 'Đưa phòng y tế',
  PARENT_INFORMED: 'Đã gọi điện cho phụ huynh',
  EARLY_PICKUP: 'Báo phụ huynh đón về sớm',
  REFERRAL: 'Chuyển cơ sở y tế / cấp cứu',
};
/** Nhãn ngắn cho bảng và chip. */
export const HEALTH_ACTION_SHORT = {
  MONITOR: 'Theo dõi',
  MEDICAL_ROOM: 'Phòng y tế',
  PARENT_INFORMED: 'Gọi PH',
  EARLY_PICKUP: 'Về sớm',
  REFERRAL: 'Chuyển viện',
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
// Cùng luật với BE (PhoneNumbers): di động 10 số, nhận cả khoảng trắng, dấu chấm, +84
const isMobile = (raw) =>
  /^0[35789]\d{8}$/.test(
    String(raw)
      .replace(/[\s.\-()]/g, '')
      .replace(/^\+?84(?=\d{9}$)/, '0'),
  );

/** "Phòng y tế · Về sớm 10:15" từ các lần ghi nhận (hoặc một lần). */
export const actionSummary = (entries = []) => {
  const parts = [];
  entries.forEach((e) =>
    (e.actions || []).forEach((a) => {
      // Về sớm: giờ lấy từ lúc cô trả trẻ ở màn Đón trẻ (earlyPickup gắn khi đọc); chưa trả thì "Chờ đón sớm"
      if (a === 'EARLY_PICKUP') {
        const text = e.earlyPickup ? `Về sớm ${e.earlyPickup.time}` : 'Chờ đón sớm';
        if (!parts.includes(text) && !(text === 'Chờ đón sớm' && parts.some((x) => x.startsWith('Về sớm')))) parts.push(text);
        return;
      }
      const time = a === 'REFERRAL' ? e.referral?.time : '';
      const text = `${HEALTH_ACTION_SHORT[a] || a}${time ? ` ${time}` : ''}`;
      if (!parts.includes(text)) parts.push(text);
    }),
  );
  return parts.join(' · ');
};

// Gõ nhanh ba chữ số: 385 → 38.5; không đổi số có dấu thập phân hoặc chuỗi sai định dạng.
export const normalizeTemperatureInput = (value) => {
  const raw = String(value ?? '')
    .trim()
    .replace(',', '.');
  return /^\d{3}$/.test(raw) ? `${raw.slice(0, 2)}.${raw[2]}` : raw;
};

export const validateDailyHealth = ({ temperature, observation, symptoms = [], note = '', actions = [], referral = null }) => {
  const errors = {};
  const raw = String(temperature ?? '')
    .trim()
    .replace(',', '.');
  // Cần chốt 18/11/2026: lần ghi nhận sức khỏe bắt buộc có thân nhiệt (BE DailyHealthRequest @NotNull)
  if (!raw) errors.temperature = 'Vui lòng nhập thân nhiệt.';
  else if (!/^\d{2}(\.\d)?$/.test(raw) || !Number.isFinite(Number(raw)))
    errors.temperature = 'Nhập thân nhiệt bằng hai chữ số, tối đa một số thập phân.';
  // BE DailyHealthRequest (Cần chốt 11/11/2026): 20,0–45,0 °C
  else if (raw && (Number(raw) < 20 || Number(raw) > 45)) errors.temperature = 'Thân nhiệt phải từ 20,0 đến 45,0 °C.';
  if (!['NO_CONCERN', 'NOTED'].includes(observation)) errors.observation = 'Chọn kết quả quan sát sau khi kiểm tra trẻ.';
  if (symptoms.some((symptom) => !Object.hasOwn(HEALTH_SYMPTOMS, symptom))) errors.symptoms = 'Chọn biểu hiện trong danh sách.';
  if (observation === 'NOTED' && !symptoms.length && !note.trim()) errors.note = 'Ghi biểu hiện hoặc ghi chú cần lưu ý.';
  if (note.length > 500) errors.note = 'Ghi chú tối đa 500 ký tự.';
  if (actions.length && observation !== 'NOTED') errors.actions = 'Chỉ ghi xử trí khi có dấu hiệu cần lưu ý.';
  if (actions.some((a) => !Object.hasOwn(HEALTH_ACTIONS, a))) errors.actions = 'Chọn xử trí trong danh sách.';
  if (actions.includes('REFERRAL')) {
    // Mỗi lỗi gắn đúng ô sai: referral = nơi chuyển đến, referralTime, referralEscort, referralPhone
    const place = referral?.place || '';
    const escort = referral?.escort || '';
    const phone = referral?.escortPhone || '';
    if (!place.trim()) errors.referral = 'Nhập nơi chuyển trẻ đến.';
    else if (place.length > 150) errors.referral = 'Nơi chuyển đến tối đa 150 ký tự.';
    if (!TIME_RE.test(referral?.time || '')) errors.referralTime = 'Nhập giờ chuyển theo hh:mm.';
    if (escort.length > 100) errors.referralEscort = 'Người đi cùng tối đa 100 ký tự.';
    if (escort.trim() && !phone.trim()) errors.referralPhone = 'Nhập số điện thoại người đi cùng.';
    else if (phone.trim() && !isMobile(phone))
      errors.referralPhone = 'Số điện thoại người đi cùng gồm 10 số, bắt đầu bằng 03, 05, 07, 08 hoặc 09.';
  }
  return errors;
};

/** Thân nhiệt hiển thị đúng giá trị giáo viên nhập ("38,2 °C"); không tự đánh giá theo ngưỡng. */
export const formatTemperature = (value) => (Number.isFinite(value) ? `${value.toLocaleString('vi-VN')} °C` : '—');

export const symptomLabels = (symptoms = []) => symptoms.map((item) => HEALTH_SYMPTOMS[item] || item).join(', ');
