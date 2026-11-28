---
id: FE-BUG-261128-kitchen-mock-calls-be
type: bug
screens: [kitchen-inspection, kitchen-dry-stock, kitchen-forecast]
be_modules: []
rules: []
status: fixed
date: 2026-11-28
keywords: [chế độ mock, Phiên đã hết hạn, 401, 502, Máy chủ đang bận, be-api, school-years, useFoodSamples]
similar_to: [FE-BUG-261123-food-modal-mock-logout]
---

# FE-BUG-261128-kitchen-mock-calls-be — Bếp ở chế độ mock gọi BE thật: văng phiên hoặc "Máy chủ đang bận"

## Symptom

Build mock (`VITE_USE_MOCK=true`): mở Kiểm thực ba bước khi máy có BE đang chạy ⇒ bị đưa về đăng nhập, "Phiên đã hết hạn, hãy đăng nhập lại". Không có BE ⇒ console `ERR_CONNECTION_REFUSED`. Từ Kho khô demo bấm "Xuất kho cho NCC"/"Xuất kho", từ Dự trù tuần demo bấm "Đi chợ theo ngày" ⇒ "Không tải được dữ liệu · Máy chủ đang bận".

## Root cause

FE. `useFoodSamples` (`hooks/kitchen/useKitchenRecords.js`) luôn gọi `kitchenRecordsApi` (chỉ có bản API) kể cả khi module còn demo; trang Kiểm thực chạy bằng mock vẫn dùng hook này để đếm mẫu chờ duyệt. Trang demo Kho khô và Dự trù tuần trỏ sang màn chỉ chạy với BE (phiếu xuất kho, đi chợ theo ngày).

## Fix

Hook lưu mẫu không gọi khi `isDemoModule('kitchen-records')`. Kho khô demo bỏ hai nút xuất kho; Dự trù tuần demo trỏ sang bản demo `/kitchen/required-quantity`.

## Regression test

Crawler Playwright mọi route theo vai trò ở chế độ mock: không còn request `/be-api` từ trang bếp.

## Lesson

Màn chạy được ở mock không được dùng hook/API không có bản mock; trang demo không trỏ sang màn chỉ có bản API.
