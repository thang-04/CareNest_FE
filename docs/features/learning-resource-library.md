# Kho học liệu cá nhân cho giáo án ngày (spec 900 → 901)

- Tiền chốt 21/12/2026 (EDU-82, EDU-83, CONFIRMED) — Trong giáo án ngày, sau khi máy chủ xác nhận thêm học liệu từ kho, tải tệp lên hoặc dán link, hiện một thông báo xanh “Đã thêm học liệu thành công”. Nếu gắn nhiều học liệu từ kho, hiện “Đã thêm N học liệu thành công” với N là số học liệu đã gắn. Hủy hoặc gặp lỗi thì không báo thành công.
- Tiền chốt 20/12/2026 (EDU-81, EDU-82, EDU-84, EDU-86, EDU-88) — Quản lý học liệu ngay ở đầu từng hoạt động của giáo án ngày, kể cả khi không có gợi ý AI. Bỏ phần học liệu riêng bên dưới. “Thêm học liệu” mở hộp chọn nguồn. “Xem học liệu” mở hộp danh sách của đúng ngày và hoạt động để xem, đổi tên, sắp xếp hoặc gỡ theo quyền hiện có.
- Tiền chốt 20/12/2026 (EDU-81, EDU-82, EDU-86) — Xem trực tiếp học liệu Word (.docx), PDF và PowerPoint (.pptx) tại Dạy học, kế hoạch ngày, kho và hộp chọn học liệu. Word hiện chữ, ảnh và bảng. PDF hỗ trợ chuyển trang, thu phóng. PowerPoint xem từng slide. Giữ nút tải bản gốc và quyền hiện có.

- Tiền chốt 19/12/2026 (EDU-95, EDU-83, AI-04) — Khi AI soạn giáo án ngày, trong cùng lượt soạn từng hoạt động, chỉ gợi ý từ khóa tìm video, từ khóa tìm hình ảnh và prompt tạo ảnh dựa trên bài vừa soạn. Tiền chốt lại 20/12/2026 (EDU-95, EDU-83, EDU-87, AI-04) — Chỉ hiện gợi ý AI đã lưu của đúng ngày và hoạt động trong hộp “Thêm học liệu”. Bỏ thanh gợi ý trên bảng. Hộp có ba cách thêm là Kho học liệu, Tải lên và Dán link. Trong kho, giáo viên chọn xem gợi ý từ kho hoặc tất cả học liệu của mình theo bộ lọc hiện có. Lưu ba loại gợi ý cùng giáo án theo ngày và hoạt động để mở lại vẫn dùng được. Giáo viên có thể mở và sao chép từng gợi ý. AI không tự tìm kiếm, tạo ảnh, lưu hay gắn tệp hoặc liên kết. Không áp dụng ở kế hoạch chủ đề hoặc khi sửa riêng một ô.

Nguồn: `UI-giaoan/specs/901-personal-resource-library/` (thay phần phạm vi của `specs/900-learning-resource-library/`) ·
rule `BE:EDU-81`, `EDU-82…88` (CONFIRMED, Tiền 13–14/11/2026) · Jira G94-900.

## Hành vi đã chốt

- **Kho chỉ cá nhân** (EDU-84): mỗi giáo viên (gồm tổ trưởng) một kho; không Của lớp / Của trường, không đề nghị/duyệt,
  không thông báo duyệt, không Ẩn. PHT/HT không có trang Kho (route `resources` chỉ `TEAM_LEADER`, `TEACHER`).
- **Học liệu tự vào kho** (EDU-88): chỉ thêm ở giáo án ngày (tải lên / dán link); trang Kho không có Tải lên / Dán link.
- **Kho + dòng gắn** (EDU-82): tệp/link lưu một lần; giáo án ngày giữ dòng gắn theo mục `ngày#hoc|ngoai_troi|goc|chieu`
  (EDU-81). Một mục tối đa 20 học liệu, không gắn trùng; chỉ gắn học liệu trong kho của mình.
- **Đầu từng hoạt động trong giáo án ngày** (`components/education-plan/DayResources.jsx`): mỗi mục một nút **"+ Thêm học liệu"** (tắt khi đủ 20)
  mở hộp gộp `ResourcePickerModal.jsx`: ba lựa chọn Kho học liệu / Tải lên / Dán link. Trong Kho học liệu có Gợi ý từ kho của tôi và Tất cả học liệu trong kho của tôi. Chế độ kho có tìm theo tên và lọc chủ đề đã dạy; luôn lọc theo nhóm tuổi của lớp, không có ô chọn nhóm tuổi (BE:EDU-87, Tiền 30/11/2026), nhãn "Cùng MT" / "Cùng chủ đề · <năm>", "Đã gắn" (không chọn được), 50 dòng + "Xem thêm"; nút "Gắn vào mục này" chỉ hiện ở Chế độ kho; kho trống ⇒ trạng thái trống chỉ sang Tải tệp lên / Dán link. Học liệu đã gắn là thẻ `file-row` trong `SortableList`
  (kéo + nút lên/xuống, lỗi 7136 khi danh sách đã đổi), menu Xem / Gỡ khỏi mục; chỉ xem khi giáo án không sửa được.
- **Nhãn** (EDU-87): học liệu thêm/gắn từ mục tự mang nhãn chủ đề của ngày (kèm năm học) + MT của mục, gắn với dòng gắn
  (gỡ là mất); nhãn thêm tay ở trang Kho chỉ bỏ bằng tay. BE xếp Cùng MT (id hoặc mã Bộ) → Cùng chủ đề (id hoặc tên, mọi năm).
- **Dán link** (EDU-83, `ResourceLinkForm.jsx`): chỉ https YouTube (chuẩn hóa `watch?v=<id>`) và Google Drive/Docs.
- **Trang Kho** `/education/resources` (`pages/education-plan/ResourceLibraryPage.jsx`): nhóm theo chủ đề đã dạy + năm học
  ("Chưa ghi chủ đề" cuối), tìm, lọc chủ đề / loại / nhóm tuổi. Menu: Xem, Đổi tên, Sửa nhãn (`ResourceTagsModal.jsx`:
  nhóm tuổi, chủ đề, MT; nhãn tự thêm không bỏ được), Nơi đang dùng, Xóa vĩnh viễn. Tổ trưởng / giáo viên: nhóm tuổi cố định theo nhóm
  được giao / nhóm của lớp đang dạy, hiện dạng chữ (BE:EDU-98, Tiền 29/11/2026).
- **Xóa / đổi tên** (EDU-85, EDU-88): gọi `usages` trước. Bị khóa (gắn giáo án Chờ duyệt, hoặc đã ban hành mà ngày dạy là
  hôm nay hoặc chưa tới) ⇒ thông báo chặn nêu lớp – ngày – mục và "Xóa được từ dd/mm/yyyy" / "sau khi giáo án được duyệt
  hoặc trả lại"; không khóa mà đang dùng ⇒ xác nhận kèm danh sách, xóa là gỡ khỏi mọi giáo án (trạng thái giáo án giữ nguyên).
  BE chặn bằng 7137.
- **Xem học liệu** (EDU-86): ai xem được giáo án ngày thì mở được học liệu đã gắn trong giáo án đó (kể cả của người khác).
- **Trình chiếu / trình xem** (`LearningResourceViewer.jsx`): YouTube nhúng `youtube-nocookie.com`, không tự phát, nút
  "Mở trên YouTube"; Drive/Docs "Mở trong tab mới". File Word giáo án ngày không liệt kê học liệu (EDU-21).

## Kỹ thuật

- Facade `services/education-plan/learningResourceService.js` (dòng gắn) và `resourceLibraryService.js` (kho: `list`,
  `update`, `remove`, `usages`, `contentUrl`); mock `mock/learningResourceMockRepository.js` theo cùng quy tắc khóa và nhãn.
- Model `models/education-plan/learningResources.mjs`: `normalizeLink`, `youtubeEmbed`, `deleteLock`, `deletableText`,
  `taughtThemeGroups`.
- Test: `tests/education-plan/learning-resources.test.mjs`, `resource-library.test.mjs`, `learning-resources-api.test.mjs`.
- Giới hạn: danh sách chủ đề để lọc lấy từ các trang học liệu đã tải (chưa có API "chủ đề đã dạy").
