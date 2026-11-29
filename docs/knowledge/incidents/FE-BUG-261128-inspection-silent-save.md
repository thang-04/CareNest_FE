---
id: FE-BUG-261128-inspection-silent-save
type: bug
screens: [kitchen-inspection]
be_modules: []
rules: []
status: fixed
date: 2026-11-28
keywords: [In / xuất, Ký xác nhận, Lưu và rời, bấm không có phản hồi, lưu nháp ngầm, quiet]
similar_to: []
---

# FE-BUG-261128-inspection-silent-save — Bấm In / Ký / Lưu và rời không có phản hồi khi còn ô nhập sai

## Symptom

Biểu mẫu kiểm thực có thay đổi chưa lưu và một ô nhập sai (ngày, độ dài chữ…): bấm "In / xuất", "Ký xác nhận" (trong hộp ký) hoặc "Lưu và rời" ở hộp rời trang thì không có gì xảy ra, không thông báo.

## Root cause

FE. Các thao tác này lưu nháp ngầm trước bằng `saveTab(key, { quiet: true })`; kiểm tra ô thất bại thì `quiet` chặn luôn toast lỗi và trả `false`, thao tác dừng im lặng. `quiet` vốn dành cho tự lưu theo giờ.

## Fix

`saveTab` thêm `explainInvalid` (mặc định theo `!quiet`); In, Ký, Lưu và rời truyền `explainInvalid: true` ⇒ báo "Kiểm tra lại các ô được đánh dấu.". Tự lưu theo giờ và Đóng mẫu (đã có hộp hỏi bỏ thay đổi) giữ nguyên.

## Regression test

Chưa có test tự động (logic nằm trong trang React, bộ test không có DOM). Kiểm tay: sửa một ô cho sai rồi bấm từng nút.

## Lesson

`FP-NO-SILENT-ACTION` trong `docs/knowledge/PATTERNS.md`.
