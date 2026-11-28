---
id: FE-BUG-261128-mock-build-calls-be
type: bug
screens: [dashboard, education-plan, assessment-daily]
be_modules: [education-plan, assessment]
rules: []
status: fixed
date: 2026-11-28
keywords: [chế độ mock, Phiên đã hết hạn, 401, ERR_CONNECTION_REFUSED, education-plans/config, workflow-policy, 7302, ngày nghỉ]
similar_to: [FE-BUG-261128-kitchen-mock-calls-be, FE-BUG-261123-food-modal-mock-logout]
---

# FE-BUG-261128-mock-build-calls-be — Bản demo gọi API kế hoạch giáo dục thật; đánh giá ngày nghỉ báo lỗi tải

## Symptom

Build mock: mọi trang của Hiệu trưởng gọi `GET /education-plans/config`, `/workflow-policy`, `/duration-policy` tới BE thật (menu kiểm có ẩn mục Duyệt kế hoạch); trang chủ và Chờ duyệt gọi thêm `class-docs/summary|context`. Không có BE ⇒ lỗi mạng mỗi trang; có BE mà đăng nhập mock ⇒ 401 ⇒ "Phiên đã hết hạn". Đánh giá ngày vào ngày nghỉ hiện "Không tải được dữ liệu" kèm Thử lại vô ích.

## Root cause

FE. `educationPlanService` chỉ có bản API (module không có mock) nhưng vẫn gọi mạng khi `isDemoModule('education-plan')`. Mock đánh giá ném 400 "không phải ngày học" không kèm `errorCode` 7302 như BE, trong khi màn dựa vào mã này để hiện thông báo ngày nghỉ.

## Fix

Facade KHGD ở build mock trả lỗi 501 "Kế hoạch giáo dục chỉ dùng được khi nối máy chủ…" ngay, không gọi mạng (widget, menu đã xử lý lỗi sẵn). Mock đánh giá trả `errorCode: 7302`, lỗi ở ô `date` như BE.

## Regression test

`tests/dashboard/class-comments.test.mjs` (ngày nghỉ trả 7302). Crawler 4 vai trò, chế độ mock: 0 request ra BE thật, 0 lỗi console.

## Lesson

Module chỉ có bản API phải tự chặn ở facade khi build mock; mock phải trả cùng `errorCode` BE dùng cho nhánh hiển thị.
