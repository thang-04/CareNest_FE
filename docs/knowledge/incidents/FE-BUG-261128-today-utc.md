---
id: FE-BUG-261128-today-utc
type: bug
screens: [education-plan-year, children]
be_modules: []
rules: []
status: fixed
date: 2026-11-28
keywords: [hôm nay, ngày hôm qua, toISOString, UTC, múi giờ, 0h-7h]
similar_to: []
---

# FE-BUG-261128-today-utc — "Hôm nay" theo UTC: 0h–7h sáng ra ngày hôm qua

## Symptom

Từ 0h đến 7h sáng giờ VN: lịch sử kế hoạch năm (lập, gửi, duyệt) ghi ngày hôm trước; tuổi theo tháng của trẻ lệch đúng ngày sinh nhật.

## Root cause

FE. `GoalDetailPage`, `GoalFormPage`, `models/School.js` (`ageInMonths`) lấy hôm nay bằng `devNow().toISOString().slice(0, 10)` — ngày UTC.

## Fix

Dùng `todayInput()` (`utils/format.js`, ngày theo giờ máy).

## Regression test

`tests/hardening/local-today-not-utc.test.mjs` quét `src`, cấm `devNow()`/`new Date()` + `.toISOString().slice(0, 10)`.
