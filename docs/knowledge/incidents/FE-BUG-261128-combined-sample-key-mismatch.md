---
id: FE-BUG-261128-combined-sample-key-mismatch
type: bug
screens: [kitchen-inspection]
be_modules: [meals]
rules: []
status: fixed
date: 2026-11-28
keywords: [M3 gộp, lưu mẫu, B3, cột trống, in, Excel, inspectionRows, key, mock lệch BE]
similar_to: []
---

# FE-BUG-261128-combined-sample-key-mismatch — In M3 gộp: cột lưu mẫu luôn trống khi nối BE

## Symptom

Kiểm thực › M3 › In / xuất › tab "M3 gộp · Kiểm tra và lưu mẫu": các cột khối lượng, dụng cụ chứa, nhiệt độ, giờ lấy, giờ hủy mẫu trống dù bếp đã ghi sổ M5. Chế độ mock thì hiện đủ.

## Root cause

FE. `inspectionRows` ghép dòng M3 với dòng M5 theo `row.key`. Mock đặt cùng khóa `bữa:món` cho cả hai; BE (`InspectionSkeleton`) đặt M3 `SESSION:BLOCK:dishId`, M5 `sample:<id>` (một lần lấy mẫu nhiều món, tên món nối ", ", ô khác nhau theo món ghi "Tên món: giá trị; …") ⇒ không dòng nào khớp. Test chỉ dùng fixture shape mock nên không bắt được.

## Fix

Ghép theo bữa + tên món trong danh sách món của dòng M5; ô ghi theo từng món thì lấy đúng phần của món đó. Không đổi BE.

## Regression test

`tests/kitchen/inspection-export.test.mjs` › "M3 gộp với dữ liệu BE" (fixture chép shape `InspectionSkeleton`); fail với code cũ.

## Lesson

`FP-TEST-FIXTURE-BE-SHAPE` trong `docs/knowledge/PATTERNS.md`.
