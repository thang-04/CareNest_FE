---
id: FE-BUG-261212-decimal-input-locale
type: bug
screens: [fresh-check, dry-stock, stock-receipts, inspection, food, dish, nutrition-setup, allergy-menu]
be_modules: [nutrition]
rules: []
status: fixed
date: 2026-12-12
keywords: [type=number, dấu phẩy, số thập phân, 3,5 thành 35, gấp 10 lần, en-US, DecimalField]
similar_to: []
---

# FE-BUG-261212-decimal-input-locale — Gõ 3,5 thành 35 trên Chrome tiếng Anh

## Symptom
Ô số lẻ ở khu bếp và thực đơn: gõ `3,5` ra 35, không báo lỗi; số gửi BE gấp 10 lần (35000 g thay vì 3500 g). Chrome tiếng Việt ra đúng 3,5.

## Điều kiện tái hiện
Chromium `--lang=en-US`, gõ `3,5` vào ô `type="number"`. `--lang=vi-VN` thì không bị.

## Attempts — đã thử (cập nhật mỗi phiên điều tra, để phiên sau không lặp lại)
| # | Cách thử | Kết quả | Vì sao không đúng / bài học |
| --- | --- | --- | --- |
| 1 | Đặt `lang="vi"` cho trang | Vẫn 35 | Trình duyệt theo ngôn ngữ giao diện của nó, không theo `lang` của trang |

## Root cause
Trình duyệt đọc dấu thập phân của `<input type="number">` theo ngôn ngữ giao diện. Tiếng Anh không nhận dấu phẩy nên bỏ ký tự đó, còn lại `35`.

## Fix
Ô chữ dùng chung `src/components/form/DecimalField.jsx`: hiện dấu phẩy, nhận `,` và `.`, báo lên chuỗi số dấu chấm; thay ở 15 file bếp và thực đơn. Chữ có hai dấu phân cách giữ nguyên để kiểm lỗi của form chặn, không đoán số.

## Regression test
`tests/hardening/decimal-field.test.mjs`.

## Ảnh hưởng
Ô số lẻ ở module trẻ em (`IntakeSheet`, `ExamFields`, `ExamMeasureStep`, `HealthMeasurementFormPage`) còn `type="number"`, chưa kiểm. Không cần đổi BE.

## Lesson
Số có phần lẻ không dùng `type="number"`. Kiểm ô số trên cả trình duyệt tiếng Việt và tiếng Anh.
