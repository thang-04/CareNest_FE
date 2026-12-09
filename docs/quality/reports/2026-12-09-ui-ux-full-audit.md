# Rà soát UI/UX toàn bộ web — 09/12/2026

Jira: G94-597 · Plan: `docs/plans/active/2026-12-09-ui-ux-full-audit.md` · Nhánh: `fix/G94-597-FE-FIX-229-ui-ux-audit` (code `dev` 14d12b01).

## Cách rà
- Script `scripts/audit-ui-layout.mjs`, chế độ dữ liệu mẫu (mock), 5 vai demo × mọi trang trong menu, 1440×900 và 1366×768. Ở 1440 mở thêm: từng tab, trang chi tiết dòng đầu, hộp thoại Xem/Thêm/Sửa/In (không bấm Lưu/Gửi/Xóa/Duyệt).
- 539 trạng thái đã mở. Sau khi lọc báo nhầm (bỏ viền ngoài bảng, nút Hủy/Đóng không icon, lỗi chỉ do chế độ mẫu): **~45 lỗi thật**, gom dưới đây theo nguyên nhân.
- Xem ảnh tay các màn chính để tìm lỗi trải nghiệm (mục T).
- Ảnh và dữ liệu thô (không commit, 173 MB): `D:\CAPSTONE_FALL26\CareNest_CODE\_uat-261209-ui-audit\` — `shots/<vai>__<trang>[__<tab|nút>].png`, `findings.json`, `findings-dedup.txt`.
- Lần chạy đầu đo cả trang đang tải dở (bảng chờ bằng dòng trống, không có khung chờ) ⇒ đã sửa script chờ nội dung đứng yên và hết hiệu ứng chuyển trang, chạy lại.

Mức: **Chặn** = không dùng được · **Nặng** = sai rõ, người dùng thấy ngay · **Nhẹ** = lệch quy ước, ít ảnh hưởng.

## Lỗi hiển thị

### Nặng
| # | Lỗi | Màn · vai | Gốc nghi | Đề xuất |
| --- | --- | --- | --- | --- |
| N1 | Cột Thao tác: nút "…" dồn phải, lệch 71px so với "Kích hoạt tài khoản" và tiêu đề | Tài khoản phụ huynh (`/children/activation`) · HT, PHT | `src/styles/modules/parent-accounts.css:276` `justify-content: flex-end` | Căn giữa (đã chốt) |
| N2 | Card "Yêu cầu đổi số điện thoại": cách card trên 0px, tiêu đề chạm mép card 1px, tiêu đề "Thao tác" căn trái | Tài khoản phụ huynh · HT, PHT | `src/components/account/PhoneChangeReview.jsx` — `section.card` không có `card__body`, thiếu khoảng cách, cột thiếu `className: 'cell--actions'` | Thêm `card__body` + khoảng cách token, `cell--actions`; nút Duyệt `primary` ✓ / Từ chối `outline-danger` ✕ (đã chốt) |
| N3 | Cột "Thao tác" trống ở mọi dòng (cột thừa) | Tổng quan đánh giá lớp, Đề xuất khen thưởng, Mở lại đánh giá — bảng "Các lần mở lại", Mở lại điểm danh — "Các lần mở lại" · HT; Điểm trường (`/school/campuses`) · PHT | Cột luôn render dù vai không có thao tác | Ẩn cột khi không dòng nào có thao tác |
| N4 | Nút "Trả lại GV kiểm tra" không có màu cảnh báo, lặp trên mọi dòng (24 nút), nổi hơn trạng thái | Sổ suất ăn (`/attendance/meal-count`) · HT | Nút `btn` thường trong cột Thao tác | Viền đỏ ✕ theo quy ước, hoặc đưa vào menu "…" để bảng bớt rối — cần chọn |
| N5 | Bảng bị cắt cột / cuộn ngang ở 1440px | Xếp loại nhóm lớp (157px, mất cột "Xếp loại chung", cả 3 tab) · HT; Mở lại đánh giá — "Các lần mở lại" (101px); Phiếu nhập kho — chi tiết thực phẩm nhận (767px); Món ăn — nguyên liệu (186px); Danh sách trẻ — hộp phụ huynh (88px); Phiếu khám của lớp (86px) · Tổ trưởng; Xem trước Excel (64–201px) | Bảng nhiều cột trong khung cố định | Xem từng bảng: thu cột chữ dài, `table--wrap-head`; **không gộp cột** (quy ước đã chốt) |
| N6 | Thêm ở 1366px: cuộn ngang 28–68px | Chờ duyệt — sĩ số suất ăn, Đơn xin nghỉ, Định mức dinh dưỡng — tổng quan nhóm tuổi, Đánh giá hằng ngày · Tổ trưởng/GV, Đề xuất khen thưởng · GV | như N5 | như N5 |

`Tổng hợp cân đo` (564px) là bảng theo mẫu báo cáo của Bộ, cuộn ngang có thể chấp nhận; nhưng tiêu đề "Tháng 12/20…" bị cắt ở mép — nên dính tiêu đề cột trái khi cuộn.

### Nhẹ
| # | Lỗi | Màn |
| --- | --- | --- |
| K1 | Tiêu đề cột và ô căn khác nhau | Phiếu khám của lớp — cột "Phiếu khám" (tiêu đề trái, ô giữa) · Tổ trưởng, GV; Danh sách trẻ — hộp phụ huynh, cột "Tài khoản"; bản in sổ Mẫu 5 (Bữa ăn, Tên mẫu); bản in Phiếu đặt hàng tuần (Thực phẩm); biểu mẫu kiểm tra 3 bước (cột 2) |
| K2 | Ngày / hạn / số không căn giữa (quy ước: giá trị ngắn căn giữa) | "Hạn gần nhất": Kho khô, Lịch sử kho, Thiếu hụt kho, hộp Xem kho khô ở Bán trú hôm nay; "Ngày nhập": Phiếu nhập kho, Nhà cung cấp — phiếu nhập; "Lúc mở", "Ngày điểm danh", "Ngày / kỳ", "Hạn": hai màn Mở lại; "Chờ từ": Chờ duyệt; "Cập nhật": Đánh giá cuối năm; "Ngày": Đánh giá hằng ngày; "Đã có kết luận": Đợt khám; "NGÀY KHÁM": Sổ sức khỏe |
| K3 | Chữ ngắn bẻ 3–4 dòng | Đơn xin nghỉ (tên trẻ, "Lớp Nhà trẻ 1"); Đánh giá hằng ngày ("Tranh giành / đánh bạn", "Chiều (xế): ăn ít"); Chờ duyệt — "Hệ thống chốt theo giờ điểm danh" ở cột Người gửi; bản in sổ Mẫu 5; email ở Tài khoản nhân sự (1366) |
| K4 | Khoảng cách card 8px (<12) hoặc chữ chạm mép 0px | Tiếp nhận trẻ — "Thông tin tiếp nhận"; hộp Tạo năm học; hộp Thêm thực đơn mẫu — "Ghi chú" chạm mép |
| K5 | Cảnh báo React trong console | Xếp lớp (ô tích có `checked` không `onChange`); Cài đặt thông báo (danh sách thiếu `key`) |

## Lỗi trải nghiệm (xem ảnh tay)
| # | Người dùng gặp gì | Màn · vai | Gốc / đề xuất |
| --- | --- | --- | --- |
| T1 | **Bấm menu "Tổng quan đánh giá lớp" ra "Bạn không có quyền xem dữ liệu này"**; tab "Các lớp nhóm tuổi" ở Phiếu bé ngoan cũng vậy | Tổ trưởng | Menu/tab hiện nhưng BE (mock) trả 403 — cần đối chiếu quyền BE: ẩn menu/tab theo quyền, hoặc BE phải cho xem |
| T2 | Chữ lặp "Lớp Lớp Mầm 1", "Học lớp Lớp Mầm 1 từ…" | Điểm danh — "Lịch sử lớp cũ" · Tổ trưởng, GV | `src/utils/assessment/transferredHistory.js:23` ghép "Học lớp " với tên lớp đã có chữ "Lớp" |
| T3 | Danh sách điểm danh bị giới hạn chiều cao, cuộn trong khung nhỏ, dòng thứ 3 bị cắt ngang dù trang còn chỗ | Điểm danh & báo ăn · Tổ trưởng, GV | Khung bảng cao cố định cạnh khung Sức khỏe |
| T4 | Nút "Xác nhận tất cả (3 bữa)" mờ với Hiệu trưởng, nhãn ghi "Chờ Phó hiệu trưởng xác nhận" nhưng không nói HT có làm được không | Sổ suất ăn · HT | Thêm lý do khi nút khóa (`disabledReason`) |
| T5 | Hai nút "Lưu xếp loại" (trên và dưới) đều mờ, không nói vì sao; nút "Xuất Excel" rơi xuống dòng riêng | Xếp loại nhóm lớp · HT | Giữ 1 nút + lý do khi khóa; dồn Xuất Excel lên thanh công cụ |
| T6 | Chữ viết tắt khó hiểu với người không chuyên: SDDNC, SDDTC, PTBT, TS trẻ BT, "Chưa ĐD" | Tổng hợp cân đo, Sổ suất ăn · HT | Chú thích dưới bảng hoặc tooltip tiêu đề (bảng mẫu Bộ giữ chữ tắt) |
| T7 | Trang trắng vài giây khi mở, không có khung chờ | Cân đối khẩu phần, Định mức dinh dưỡng, Kho khô, Đề xuất khen thưởng · HT, PHT | Thêm `LoadingState`/khung chờ; kiểm lại tốc độ trên dev site |
| T8 | Bảng chờ dữ liệu bằng các dòng trống có viền (trông như bảng rỗng) | Tổng quan đánh giá lớp và các bảng `table--grid` khác | Dùng khung chờ `skeleton` chuẩn |

## Chỉ lỗi ở chế độ mẫu (không sửa giao diện)
- Trang chi tiết thực phẩm (`/menu/foods/:id`) sập "Hệ thống gặp sự cố": mock `menuPlanningMockRepository.js:673` trả món không có `portions`, còn API thật (`nutritionCatalogApi.js:450`) có ⇒ sửa mock nếu cần demo.
- Đi chợ theo ngày gọi máy chủ (502) dù đang chế độ mẫu; Đánh giá cuối năm chi tiết "bản demo".

## Chưa phủ
- **Kế hoạch giáo dục** (9 trang, kể cả Trang chủ và Chờ duyệt của Tổ trưởng): chế độ mẫu báo "chỉ dùng được khi nối máy chủ" ⇒ cần rà lại với BE thật.
- Bảng đổi số điện thoại và Duyệt thay đổi hồ sơ khi **có** yêu cầu chờ duyệt: dữ liệu mẫu rỗng ⇒ màu nút Duyệt/Từ chối chưa đo được trên dữ liệu (lỗi đã thấy trên dev site, đã chốt cách sửa).
- Màn hình < 1366px, dữ liệu thật (tên dài, nhiều phụ huynh), các bước giữa của luồng nhiều bước.

## Đề xuất chia đợt sửa
| Đợt | Gồm | Vì sao |
| --- | --- | --- |
| 1 | N1, N2, N3, K1, K2, T2 | Quy ước đã chốt, sửa nhỏ theo từng màn, ít rủi ro |
| 2 | N4, T1, T4, T5, K4, K5 | Cần chọn cách (N4) hoặc đối chiếu quyền BE (T1) |
| 3 | N5, N6, K3, T3, T6, T7, T8 | Sửa bố cục bảng/khung chờ, có thể đụng CSS chung (`components.css`) ⇒ cần bản tác động |
| Sau | Rà Kế hoạch giáo dục với BE thật | Chưa phủ |

## Câu hỏi mở
1. N4: nút "Trả lại GV kiểm tra" — viền đỏ trên từng dòng, hay đưa vào menu "…"?
2. T1: Tổ trưởng có được xem "Tổng quan đánh giá lớp" không? (quyết định ẩn menu hay BE mở quyền)
3. Chọn đợt sửa bắt đầu.
