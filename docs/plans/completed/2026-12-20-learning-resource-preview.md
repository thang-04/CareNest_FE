---
title: Xem tài liệu học liệu trên web
status: done
owner: FE
jira: G94-573 / FE-FEAT-185
branch: feature/G94-573-FE-FEAT-185-split-class-docs
modules: [education-plan]
rules: [EDU-81, EDU-82, EDU-86]
risk: medium
created: 2026-12-20
updated: 2026-12-20
---
# Xem tài liệu học liệu trên web

## Context
LearningResourceViewer.jsx dùng trình đọc PDF của trình duyệt và yêu cầu tải Word, PowerPoint.

## Quyết định đã chốt
Tiền duyệt ngày 20/12/2026 việc xem ba định dạng ngay trên web và thêm PDF.js, @aiden0z/pptx-renderer. Dùng Mammoth và DOMPurify sẵn có cho Word.

## Làm rõ nghiệp vụ
EDU-81, EDU-82, EDU-86 (CONFIRMED). Giữ nguyên hai nguồn URL có hạn ở kho và kế hoạch ngày, không thay đổi quyền hay dữ liệu cũ. Dùng cả ở hộp chọn và khi trình chiếu.

## Acceptance criteria
- AC-1 (EDU-86) Xem chữ, ảnh, bảng Word, chuyển trang và thu phóng PDF, chuyển slide PowerPoint.
- AC-2 (EDU-81, EDU-82) Giữ đúng thứ tự học liệu, nút tải gốc và hành vi cũ với các loại khác.

## Key decisions
Xử lý trong trình duyệt, không gửi tệp sang dịch vụ ngoài. Chỉ tải bộ đọc khi cần.

## Phases
1. Bổ sung bộ đọc cho trình xem chung và CSS riêng trong education-plan.
2. Chạy unit test đúng phần thay đổi.

## Test matrix
AC-1 kiểm tra định dạng và điều khiển tài liệu. AC-2 kiểm tra trình xem, thứ tự và liên kết.

## Rủi ro & rollback
Tệp lỗi, định dạng phức tạp hoặc kho chặn đọc có thể làm xem trước thất bại. Giữ liên kết tải gốc. Có thể hoàn nguyên commit FE mà không chuyển đổi dữ liệu.

## Progress log
- 20/12/2026 Tiền duyệt phạm vi và hai thư viện. Đã đồng bộ EDU-86.
- 20/12/2026 Hoàn tất AC-1, AC-2. 9/9 unit test liên quan đạt trong document-preview, teaching-slides, learning-resources và team-plan-ui. Chưa chạy E2E hoặc kiểm tra kho thật.
