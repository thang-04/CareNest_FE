// Mức thu phóng xem trước bản in: mặc định cỡ thật, chỉ tự thu khi khung hẹp hơn tờ giấy (user chốt 09/12/2026).
export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 2;
export const ZOOM_STEP = 0.1;

const round = (z) => Math.round(z * 100) / 100;

export function clampZoom(zoom) {
  return round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom)));
}

/** Tỉ lệ cho tờ rộng `natural` vừa bề ngang `avail`, không giới hạn trên/dưới. */
export function fitZoom(avail, natural) {
  if (!natural || avail <= 0) return 1;
  return avail / natural;
}

/** Mức mặc định khi mở: 100%, khung hẹp hơn tờ thì thu vừa khung (không dưới ZOOM_MIN). */
export function autoZoom(avail, natural) {
  return Math.max(ZOOM_MIN, Math.min(1, fitZoom(avail, natural)));
}

/** Bước `+`/`−`: nhảy tới mốc 10% kế tiếp để mức lẻ (vd. 87%) về mốc tròn. */
export function stepZoom(zoom, dir) {
  const steps = zoom / ZOOM_STEP;
  const next = dir > 0 ? Math.floor(steps + 1e-6) + 1 : Math.ceil(steps - 1e-6) - 1;
  return clampZoom(next * ZOOM_STEP);
}
