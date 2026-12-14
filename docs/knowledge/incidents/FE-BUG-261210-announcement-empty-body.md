---
id: FE-BUG-261210-announcement-empty-body
type: bug
screens: [announcement-compose, announcement-templates, announcement-schedules]
be_modules: [announcement]
rules: []
status: fixed
date: 2026-12-10
keywords: [G94-576, BUG-67, soạn thông báo, hẹn gửi, mẫu thông báo, Nội dung bắt buộc, tối đa 4000 ký tự, bodyHtml, body rỗng, mock lệch BE]
similar_to: [FE-BUG-261128-combined-sample-key-mismatch]
---

# FE-BUG-261210-announcement-empty-body — Soạn thông báo: ô Nội dung báo "bắt buộc" dù đã nhập

## Symptom

Nối BE thật: gửi ngay, hẹn gửi, sửa thông báo, tạo lịch lặp hay lưu mẫu đều bị 400 "Nội dung bắt buộc, tối đa 4000 ký tự"; ô Nội dung viền đỏ dù đã có chữ. Chế độ mock thì lưu được.

## Root cause

FE. Từ khi có trình soạn thảo định dạng, `prepareAnnouncementSubmission` và trang Mẫu gửi `body: ''` kèm `bodyHtml`, giả định BE tự suy ra chữ thường từ HTML. BE `AnnouncementRequest` (và yêu cầu mẫu) chỉ có `body`, không có `bodyHtml` ⇒ `validateContent` thấy body rỗng. Mock repo có đọc `bodyHtml` nên test và demo không bắt được.

## Fix

Luôn gửi `body` (chữ thường do trình soạn thảo tạo) và gửi thêm `bodyHtml`. BE thật bỏ qua `bodyHtml` nên phần định dạng chưa được lưu; muốn giữ định dạng cần BE thêm trường này (việc riêng).

## Regression test

`tests/notifications/announcement-model.test.mjs` › "nội dung có định dạng vẫn gửi body chữ thường kèm bodyHtml"; `tests/notifications/template-modal.test.mjs` kiểm trang Mẫu không xóa body.

## Lesson

`FP-TEST-FIXTURE-BE-SHAPE` trong `docs/knowledge/PATTERNS.md`: contract gửi đi phải đối chiếu DTO BE, không chỉ mock.
