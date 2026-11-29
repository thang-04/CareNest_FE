# Danh sách phiên bản kế hoạch giáo dục chủ đề và ngày

Nguồn nghiệp vụ: BE EDU-112 (Tiền 25/11/2026), EDU-76, EDU-109.

## Hành vi

- Menu "Kế hoạch giáo dục chủ đề" (`/education/theme-plans`) và "Kế hoạch giáo dục ngày" (`/education/day-plans`) mở
  trang danh sách trước (`ClassDocListPage`, kind `semester` / `dossier`), bấm dòng mới vào trang chi tiết của lớp.
- Mỗi dòng là một hồ sơ: Lớp · Nội dung (học kỳ / chủ đề, theo kế hoạch tổ phiên bản mấy) · Phiên bản ("Đang hiệu lực"
  hoặc "Bản cũ") · Các lần ban hành · Trạng thái · Hạn. Lọc nhóm tuổi, lớp; 10 hồ sơ/trang (phân trang ở BE).
  Tổ trưởng: nhóm tuổi cố định theo nhóm được giao (dạng chữ), ô Lớp chỉ lớp của nhóm đó; giáo viên: nhóm tuổi theo lớp đang dạy (BE:EDU-98, Tiền 29/11/2026).
- Mặc định chỉ bản đang hiệu lực (`currentOnly=true`); tích "Xem cả bản cũ" thì hiện cả hồ sơ theo kế hoạch tổ đã bị
  thay thế.
- "Lần n" trong cột Các lần ban hành mở trang kế hoạch chủ đề kèm `?release=<id>`, trang tự mở bản xem chỉ đọc của lần
  ban hành đó.
- Ai thấy hồ sơ nào do BE quyết định; HT, PHT xem mọi bản đã ban hành cũ và mới (EDU-112 (5)).
- EDU-112 (Tiền 29/11/2026): trang chi tiết Kế hoạch giáo dục chủ đề và Kế hoạch tuần trong cùng luồng có hàng Chuyển chủ đề trên các tab của chủ đề. Mục đang mở có nhãn riêng; mục khác ghi Đã có kế hoạch hoặc Chưa soạn ở cấp chủ đề. Màn hẹp dùng ô Chọn chủ đề. Khi rời chủ đề còn chỉnh sửa chưa lưu, dùng hộp xác nhận hiện có. Nút Gửi duyệt ở nhóm phải của thanh thao tác trước Xuất file nếu có. Bảng tiến độ ẩn khi soạn, hiện sau khi bấm gửi mà thiếu nội dung và ẩn lại khi hết thiếu. Trang Kế hoạch giáo dục ngày dùng hàng Chuyển tuần trong chủ đề đang mở, hiện số tuần và trạng thái trên một dòng. Các nút Chuyển chủ đề cũng hiện tên và trạng thái trên một dòng. Màn hẹp dùng ô Chọn tuần. Mở đúng tuần được chọn theo phạm vi xem và giữ hộp xác nhận khi còn sửa chưa lưu.
- Nút "Tạo phiên bản điều chỉnh": kế hoạch năm học và kế hoạch tổ ở trang chi tiết theo cờ `canCreateVersion`; gói
  học kỳ, hồ sơ chủ đề theo cờ `canRevise` (trước hạn EDU-76).
- EDU-116 (Tiền 29/11/2026): trang chi tiết kế hoạch tổ chỉ hiện nút Xóa phiên bản điều chỉnh khi BE trả `permissions.canDelete`. Bản do hệ thống tự mở hoặc bản tự tạo đã nhận nguồn kế hoạch năm học mới không có quyền xóa.

## API

- `GET /education-plans/class-docs/summary?kind=semester|dossier&classIds=&currentOnly=&page=&size=` — mỗi dòng có
  `releases` (id, version, releasedAt, approvedBy), `superseded`, `everReleased`.
- `GET /education-plans/class-docs/releases/{id}` — bản chụp lúc ban hành.
