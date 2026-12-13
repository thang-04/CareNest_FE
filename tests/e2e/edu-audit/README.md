# Đối chiếu kế hoạch giáo dục ngày 14/12/2026

Bộ kiểm thử riêng, ngoài các project mặc định. Có thao tác xóa, tạo phân công, đổi lịch năm và ban hành. Chỉ dùng trên bản sao PostgreSQL có thể hủy, backend local trỏ đúng bản sao này, Keycloak dev local và các tác vụ gửi tin tắt. Không trỏ tới dữ liệu đang dùng. Kiểm tra JDBC của tiến trình backend trước khi chạy vì việc thấy một kết nối JDBC trong PostgreSQL không xác định được tiến trình nào đang kết nối.

Dữ liệu gốc cần lớp Chồi 1 ID 6, chủ đề 13, nhánh bp_6_2 ngày 18/01/2027 một tuần và nhánh liền sau, giáo án nháp, năm 2027-2028 chưa lập kế hoạch nhóm thử nghiệm. Dùng đồng hồ trước ngày 18/01/2027. Chạy từ CareNest_FE. Đặt E2E_DEV_PASSWORD qua môi trường bảo mật. Đặt E2E_BE_URL cho API local, E2E_PG_CONTAINER và E2E_PG_DB cho DB tạm tên eduqa_… rồi xác nhận E2E_COVERAGE_CLONE bằng đúng tên DB tạm đó. Cần cổng 5191 trống.

```powershell
node node_modules/@playwright/test/cli.js test --config tests/e2e/edu-audit/playwright.config.mjs --workers=1
```

Giữ thứ tự khai báo, dùng bản sao mới cho mỗi lần chạy chuỗi. R03 chuẩn bị nhánh cho R04–R08 và R22. R33 tạo kế hoạch cho nhóm tổ, R47–R49, R53, R58 và R59 cần dữ liệu của các bước trước. R43, R44, R56 dựng trạng thái bằng SQL rồi khôi phục trong finally. R24 chủ động ngắt kết nối trình duyệt. Sau đợt chạy, dừng backend thử nghiệm và hủy bản sao. Không tái sử dụng DB dù các ca đạt.

Đợt 14/12 chạy theo nhóm trên một bản sao, giữ kết quả lần cuối từng mã. R15, R18, R22, R42, R43 và R44 từng lỗi, đã đạt sau khi sửa ERR06–ERR08. Chạy lại nhóm liên quan trên bản sao mới bằng cách thêm --grep "R0[3-7] |R1[589] |R22 |R4[234] " vào lệnh trên. R22 kiểm tra cả nội dung thẻ ở hai tuần của dữ liệu mẫu. R27–R32 kiểm tra phản hồi từ chối, cần đối chiếu cả giai đoạn và mã trong annotations. Đợt này R27–R31 bị từ chối khi gửi với 7214, 7031, 7037, 7025, 7214. R32 bị từ chối ngay khi tạo với 7214.
