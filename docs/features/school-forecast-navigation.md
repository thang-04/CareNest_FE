# Dự trù cả trường từ cân đối khẩu phần

Nguồn: user duyệt 30/11/2026 trong phiên tiếp nối `.continues-handoff.md`.

- PHT dinh dưỡng mở dự trù cả trường từ ngày/tuần đang cân đối, không phải chọn cơ sở trước.
- Modal đầu tiên hiển thị tình trạng từng cơ sở. Mở dự trù hiển thị tổng hàng tươi trong kỳ đang xem và chi tiết từng cơ sở, giữ rõ kỳ gốc của từng bản.
- Thiếu dự trù: xem trước, xác nhận lập cho các cơ sở còn thiếu; không thay thế bản đã có. Kỳ mới bắt đầu từ hôm nay nếu tuần đang xem đã bắt đầu; không lập kỳ quá khứ.
- Thao tác có modal xác nhận, đang xử lý, kết quả thành công/lỗi; khóa bấm lặp. Lỗi từng cơ sở được hiển thị riêng và thử lại không tạo trùng.
- Có thay đổi cân đối chưa lưu: Lưu và tiếp tục / Không lưu và tiếp tục / Ở lại; lưu lỗi giữ màn và nội dung.
- Quyền nghiệp vụ tham chiếu `BE:docs/business/school-forecast-2026-11-30.md` (phần BE đi kèm chưa tích hợp vào dev).

Phương án đã chọn: mở bản liên quan theo ngày, phạm vi cả trường. Phương án chỉ lọc danh sách theo tuần không đủ yêu cầu mở đúng bản.
