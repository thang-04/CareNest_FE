# Danh sách phiên bản kế hoạch giáo dục chủ đề và ngày

- Tiền chốt 21/12/2026 (EDU-112, EDU-26, CONFIRMED) — Mở phiên bản kế hoạch chủ đề hoặc ngày như kế hoạch năm và tổ. Dòng đã ban hành có bản điều chỉnh hoặc đã bị thay thế mở trang chi tiết chỉ đọc đúng bản chụp. Giữ phiên bản khi chuyển chủ đề, tuần, ngày, xem bảng phủ MT, xem trước và xuất file. Kế hoạch ngày dùng bản chủ đề nguồn lúc ban hành. Không trộn dữ liệu bản đang soạn, không tự chuyển về bản nháp khi thiếu bản chụp. Bản điều chỉnh vẫn soạn theo quyền hiện có.
- Tiền chốt 21/12/2026 (EDU-116, CONFIRMED) — Với kế hoạch chủ đề và ngày, xác định lần mở điều chỉnh còn hiệu lực và người mở theo thứ tự ghi sự kiện, kể cả dữ liệu cũ có giờ giả lập lùi trước ngày ban hành. Đã ban hành hoặc đã xóa thì kết thúc lần điều chỉnh. Duyệt trung gian rồi trả lại vẫn giữ người mở. Áp dụng khi trả quyền xóa và khi khôi phục hồ sơ cùng tài liệu con.
- Tiền chốt 20/12/2026 (EDU-116, CONFIRMED) — Kế hoạch chủ đề và ngày hiển thị “Xóa phiên bản điều chỉnh” ở đầu trang chi tiết cạnh Chỉnh sửa và trong menu Thao tác của dòng điều chỉnh ở danh sách phiên bản. Cả hai dùng quyền canDiscardRevision do máy chủ trả cho gói học kỳ hoặc hồ sơ chủ đề. Xác nhận đúng phạm vi trước khi xóa, sau đó nạp lại bản đã ban hành. Không hiện trên dòng bản ban hành hoặc bản cũ.

Tiền chốt 19/12/2026 (EDU-112, Spec 005 FR-007a) — Chi tiết kế hoạch giáo dục ngày chỉ hiện chữ đỏ “Chưa có nội dung” tại hoạt động trống khi soạn, cập nhật ngay khi nhập hoặc xóa, bỏ qua ngày nghỉ. Không hiện số đếm hoặc viền đỏ. Gửi duyệt dùng chung bước kiểm tra và thông báo lỗi với kế hoạch chủ đề. Ở chi tiết kế hoạch chủ đề, tuần và ngày, lỗi gửi duyệt và lý do bị chặn gửi hiển thị ngay dưới các tab, trước nội dung soạn, ngoài thanh thao tác cố định. Mỗi lỗi chỉ báo một lần, không mở hộp xác nhận gửi khi phát hiện lỗi. Ở chi tiết kế hoạch ngày, bấm Gửi duyệt khi thiếu nội dung sẽ cuộn và đặt tiêu điểm vào thông báo dưới các tab, giữ nguyên tuần và tab đang xem. Chỉ khi bấm vị trí lỗi trong thông báo mới mở hoạt động tương ứng, có hỏi trước khi chuyển tuần nếu còn thay đổi chưa lưu. Giữ nguyên trang danh sách, lưu nháp và điều kiện gửi.

Nguồn nghiệp vụ: BE EDU-112 (Tiền 25/11/2026), EDU-76, EDU-109.

## Hành vi

- Menu "Kế hoạch giáo dục chủ đề" (`/education/theme-plans`) và "Kế hoạch giáo dục ngày" (`/education/day-plans`) mở
  trang danh sách trước (`ClassDocListPage`, kind `semester` / `dossier`), bấm dòng mới vào trang chi tiết của lớp.
- Mỗi dòng là một hồ sơ: Lớp · Nội dung (học kỳ / chủ đề, theo kế hoạch tổ phiên bản mấy) · Phiên bản ("Phiên bản n": bản đã ban hành là lần ban hành
  cuối, bản Nháp/điều chỉnh là n+1, như kế hoạch năm học và tổ, Tiền 10/12/2026) · Các lần ban hành · Trạng thái · Hạn. Lọc nhóm tuổi, lớp; 10 hồ sơ/trang (phân trang ở BE).
  Tổ trưởng: nhóm tuổi cố định theo nhóm được giao (dạng chữ), ô Lớp chỉ lớp của nhóm đó; giáo viên: nhóm tuổi theo lớp đang dạy (BE:EDU-98, Tiền 29/11/2026).
- EDU-112 (Tiền 19/12/2026) — Dưới tên hồ sơ, ghi phiên bản nguồn và phiên bản hồ sơ trên một dòng màu xanh, ngăn cách bằng dấu chấm giữa (·) và dùng chữ viết tắt (Tiền 19/12/2026). Danh sách tổ ghi “KHNH phiên bản 1 · KHT phiên bản 2”. Danh sách chủ đề ghi “KHT phiên bản 2 · KHCD phiên bản 1”. Nếu hồ sơ tổ cũ không liên kết kế hoạch năm thì chỉ ghi phiên bản KHT. Chỉ dùng “Hiện hành” và “Bản cũ” trong bộ lọc, không ghi trên từng dòng. Trạng thái duyệt hiển thị riêng. Danh sách kế hoạch ngày ghi một dòng màu xanh “KHCD phiên bản 1 · KH ngày phiên bản 1”, không ghi nhãn Bản cũ hay Hiện hành trên dòng. Dùng bản chủ đề đã ban hành của cùng lớp, kế hoạch tổ và học kỳ tại thời điểm ban hành bản ngày, hoặc bản chủ đề đang có hiệu lực nếu bản ngày chưa ban hành. Với hồ sơ ngày cũ có gói tương ứng nhưng chưa có lần ban hành tại thời điểm đó, ghi phiên bản đầu của gói, không thêm chữ “Nháp”. Việc hiển thị không thay đổi điều kiện tạo mới theo EDU-118.
- Ô chọn **Phiên bản** (Tất cả, Hiện hành, Bản cũ; mặc định Hiện hành, Tiền 10/12/2026) dùng chung cho mọi danh sách
  (kế hoạch năm học, tổ, kế hoạch giáo dục chủ đề, ngày). Hiện hành = `currentOnly=true`; Tất cả = cả bản đã thay thế và
  hồ sơ theo kế hoạch tổ đã bị thay thế; Bản cũ chỉ các bản đó (lọc ở FE, lấy tối đa 200 dòng rồi cắt trang).
- Chọn bản ban hành từ danh sách hoặc lịch sử để mở chi tiết theo mã `release` và kế hoạch tổ nguồn `plan`.
- Ai thấy hồ sơ nào do BE quyết định; HT, PHT xem mọi bản đã ban hành cũ và mới (EDU-112 (5)).
- EDU-112 (Tiền 29/11/2026): trang chi tiết Kế hoạch giáo dục chủ đề và Kế hoạch tuần trong cùng luồng có hàng Chuyển chủ đề trên các tab của chủ đề. Mục đang mở có nhãn riêng; mục khác ghi Đã có kế hoạch hoặc Chưa soạn ở cấp chủ đề. Màn hẹp dùng ô Chọn chủ đề. Khi rời chủ đề còn chỉnh sửa chưa lưu, dùng hộp xác nhận hiện có. Nút Gửi duyệt ở nhóm phải của thanh thao tác trước Xuất file nếu có. Bảng tiến độ ẩn khi soạn, hiện sau khi bấm gửi mà thiếu nội dung và ẩn lại khi hết thiếu. Trang Kế hoạch giáo dục ngày dùng hàng Chuyển tuần trong chủ đề đang mở, hiện số tuần và trạng thái trên một dòng. Các nút Chuyển chủ đề cũng hiện tên và trạng thái trên một dòng. Màn hẹp dùng ô Chọn tuần. Mở đúng tuần được chọn theo phạm vi xem và giữ hộp xác nhận khi còn sửa chưa lưu.

Tiền chốt 19/12/2026 (EDU-78, EDU-79, EDU-112) — Trang Kế hoạch giáo dục ngày có tab Bảng phủ MT sau tuần cuối trong hàng Chuyển tuần, kể cả chủ đề một tuần. Màn hẹp chọn Bảng phủ MT trong ô Chọn tuần. Dùng chung bảng và bộ lọc của kế hoạch chủ đề cho tất cả tuần thuộc chủ đề đang mở. Người soạn xem bản tuần lưu mới nhất, người khác xem bản có hiệu lực. Bấm vào thứ trong bảng để mở tab Kế hoạch tuần ở trang ngày, đúng tuần và cột ngày trong phạm vi được xem. Giữ phiên bản và hỏi khi còn thay đổi chưa lưu.
- Nút "Tạo phiên bản điều chỉnh": kế hoạch năm học và kế hoạch tổ ở trang chi tiết theo cờ `canCreateVersion`; gói
  học kỳ, hồ sơ chủ đề theo cờ `canRevise` (trước hạn EDU-76).
- EDU-116 (Tiền 29/11/2026): trang chi tiết kế hoạch tổ chỉ hiện nút Xóa phiên bản điều chỉnh khi BE trả `permissions.canDelete`. Bản do hệ thống tự mở hoặc bản tự tạo đã nhận nguồn kế hoạch năm học mới không có quyền xóa.

## API

- `GET /education-plans/class-docs/summary?kind=semester|dossier&classIds=&currentOnly=&page=&size=` — mỗi dòng có
  `releases` (id, version, releasedAt, approvedBy), `superseded`, `everReleased`.
- `GET /education-plans/class-docs/releases/{id}` — bản chụp lúc ban hành.

## Mở hạn bản điều chỉnh quá hạn (EDU-112 mục 3, Tiền chốt 14/12/2026)

Hiệu trưởng được mở hạn cho phiên bản điều chỉnh chưa ban hành đã quá hạn của cả bốn loại (năm học, tổ, kế hoạch giáo dục chủ đề theo học kỳ, kế hoạch giáo dục ngày theo chủ đề), kể cả Nháp/Trả lại hoặc Chờ duyệt có bản cũ đã ban hành. Bản cũ giữ nguyên hiệu lực. Không mở lại chính bản đã ban hành. Giữ điều kiện về nguồn tổ hiện hành, năm học, lý do và hạn mới theo EDU-109. Ở Kế hoạch quá hạn, dùng quyền canExtend của phiên bản đang soạn cho cả danh sách và trang chi tiết. Không suy ra quyền từ việc chuỗi đã từng ban hành.
