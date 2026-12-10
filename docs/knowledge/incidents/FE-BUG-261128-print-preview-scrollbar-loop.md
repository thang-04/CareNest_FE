---
id: FE-BUG-261128-print-preview-scrollbar-loop
type: bug
screens: [kitchen-inspection, kitchen-print]
be_modules: []
rules: []
status: fixed
date: 2026-11-28
keywords: [nháy, nhấp nháy, modal In, xem trước bản in, M3, PrintPaperFit, ResizeObserver, thanh cuộn, scrollbar-gutter]
similar_to: []
---

# FE-BUG-261128-print-preview-scrollbar-loop — Modal In M3 nháy liên tục

## Symptom

Kiểm thực ba bước › mẫu M3 › In: hộp xem trước bản in co giãn, nháy liên tục, không dừng. Không có lỗi console.

## Điều kiện tái hiện

Chiều cao tờ giấy sau khi thu nhỏ rơi đúng ngưỡng cần cuộn của thân modal (khe vài px, phụ thuộc cỡ cửa sổ và số dòng). M3 nhiều dòng món nên hay rơi vào khe này; các mẫu khác ít gặp. Trình duyệt có thanh cuộn chiếm chỗ (Windows).

## Attempts

| #   | Cách thử                          | Kết quả                            | Vì sao không đúng / bài học                                                                       |
| --- | --------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| 1   | Đo trong browser pane đang ẩn     | Không thấy nháy, số đo đứng yên    | Trang nền không chạy ResizeObserver/rAF, layout không tính lại: không dùng để kết luận lỗi layout |
| 2   | Đo thân modal khi tờ bật/tắt cuộn | 1100px không cuộn, 1090px khi cuộn | Bề rộng khung đổi theo thanh cuộn ⇒ đầu vào của hàm đo đổi theo chính kết quả của nó              |

## Root cause

FE, từ G94-272 (`PrintPaperFit`). Hàm đo phóng/thu tờ theo bề rộng khung và được ResizeObserver gọi lại. Tờ vừa chớm cao hơn thân modal: thanh cuộn bật ⇒ khung hẹp lại ⇒ tờ nhỏ đi, hết cần cuộn ⇒ thanh cuộn tắt ⇒ khung rộng ra ⇒ tờ phóng lại ⇒ lặp vô hạn. Vòng phản hồi chỉ lộ ra trong một khe chiều cao hẹp, nên kiểm tay ở một cỡ màn không bắt được, và không có test nào cho logic đo.

## Fix

`src/components/print/paperFit.js`: vùng cuộn bao ngoài luôn `scrollbar-gutter: stable` (bề rộng không đổi khi thanh cuộn bật/tắt); hàm đo chỉ ghi DOM khi tỉ lệ thật sự đổi. Áp cho mọi màn dùng `PrintPaperFit`.

## Regression test

`tests/hardening/print-paper-fit.test.mjs`: mô phỏng thanh cuộn 17px; không chừa chỗ thì vòng đo chạy 20 vòng không dừng, có chừa chỗ thì dừng sau ≤1 vòng.

## Lesson

Pattern `FP-LAYOUT-OBSERVER-FEEDBACK` trong `docs/knowledge/PATTERNS.md`.
