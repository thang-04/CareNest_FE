# Chế độ xem và sửa cấu hình kế hoạch giáo dục

Nguồn: user trực tiếp ngày 09/11/2026, CONFIRMED cho thay đổi giao diện Web.

- Sidebar Hiệu trưởng đặt Kế hoạch giáo dục trước Đánh giá trẻ.
- Trang Cấu hình kế hoạch giáo dục mặc định chỉ xem. Bấm Chỉnh sửa mới hiện ô nhập, thêm/xóa/sắp xếp và nút Lưu.
- Dùng kiểu nút Chỉnh sửa và thanh Lưu của kế hoạch năm học; tiếp tục lưu tay/Ctrl+S, cảnh báo khi rời trang có thay đổi chưa lưu. Lưu xong tiếp tục ở màn sửa như kế hoạch năm học.
- EDU-11 (Tiền chốt 11/11/2026). Chỉ Hiệu trưởng có phân công hiệu lực được xem và sửa trang cấu hình.
- EDU-11, CF-05 (Tiền chốt 14/12/2026, CONFIRMED). Chỉ đổi tên hiển thị của lĩnh vực trong thời gian chuẩn bị năm học. Khi `canRenameDomains` là `false`, khóa ô đổi tên và giữ nguyên tên khi khôi phục mặc định. Nếu yêu cầu lưu đổi tên ngoài thời gian này, BE trả HTTP 409 với mã `7421` (`EDU_DOMAIN_RENAME_LOCKED`). Hồ sơ đã ban hành giữ tên tại thời điểm ban hành.
