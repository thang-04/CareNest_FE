# Đối chiếu kế hoạch giáo dục ngày 14/12/2026

## Đối chiếu gợi ý AI trên hồ sơ giáo dục (20/12/2026)

`ai-compare.spec.mjs` dùng bản sao riêng `eduqa_compare_…` từ dữ liệu QA 19/12. Cần teacher1 phụ trách lớp 6, kế hoạch tổ 66 đã duyệt và có thể tạo phiên bản, học kỳ 2 cho phép điều chỉnh, chủ đề 39 có hoạt động gắn dòng và giáo án 18/01/2027 cho phép sửa. Bộ test có lưu dữ liệu. Chỉ dùng bản sao có thể hủy.

Áp dụng cấu hình local và kiểm tra JDBC bên dưới. Trước khi khởi động BE thử nghiệm, đặt `CARENEST_AI_ENABLED=true`, trỏ cả `AI_GROQ_BASE_URL` và `CARENEST_AI_BASE_URL` tới `http://127.0.0.1:19187/v1`, dùng giá trị giả cho model và khóa của cả hai, tắt embedding và tác vụ gửi tin. Playwright mở máy chủ giả lập phản hồi AI tại cổng này. Đăng nhập, tạo phiên bản, xử lý prompt, kiểm quyền và lưu hồ sơ đi qua dịch vụ local thật.

Chạy riêng từ thư mục FE bằng `node node_modules/@playwright/test/cli.js test --config tests/e2e/edu-audit/playwright.config.mjs ai-compare.spec.mjs --workers=1`. AI-D1 đến AI-D7 kiểm tra giáo án ngày (AI-D7 kiểm tra thứ tự cô trước trẻ và bỏ chọn riêng bước 2 của trẻ), AI-C1 đến AI-C3 kiểm tra kế hoạch chủ đề, AI-T1 kiểm tra kế hoạch tổ. Kết quả chỉ xác nhận hành vi đối chiếu với phản hồi được định trước.

## Môi trường kiểm thử chung

Bộ kiểm thử riêng, ngoài các project mặc định. Có thao tác xóa, tạo phân công, đổi lịch năm và ban hành. Chỉ dùng trên bản sao PostgreSQL có thể hủy, backend local trỏ đúng bản sao này, Keycloak dev local và các tác vụ gửi tin tắt. Không trỏ tới dữ liệu đang dùng. Kiểm tra JDBC của tiến trình backend trước khi chạy vì việc thấy một kết nối JDBC trong PostgreSQL không xác định được tiến trình nào đang kết nối.

Dữ liệu gốc cần lớp Chồi 1 ID 6, chủ đề 13, nhánh bp_6_2 ngày 18/01/2027 một tuần và nhánh liền sau, giáo án nháp, năm 2027-2028 chưa lập kế hoạch nhóm thử nghiệm. Dùng đồng hồ trước ngày 18/01/2027. Chạy từ CareNest_FE. Đặt E2E_DEV_PASSWORD qua môi trường bảo mật. Đặt E2E_BE_URL cho API local, E2E_PG_CONTAINER và E2E_PG_DB cho DB tạm tên eduqa_… rồi xác nhận E2E_COVERAGE_CLONE bằng đúng tên DB tạm đó. Cần cổng 5191 trống.

```powershell
node node_modules/@playwright/test/cli.js test --config tests/e2e/edu-audit/playwright.config.mjs --workers=1
```

Giữ thứ tự khai báo, dùng bản sao mới cho mỗi lần chạy chuỗi. R03 chuẩn bị nhánh cho R04–R08 và R22. R33 tạo kế hoạch cho nhóm tổ, R47–R49, R53, R58 và R59 cần dữ liệu của các bước trước. R43, R44, R56 dựng trạng thái bằng SQL rồi khôi phục trong finally. R24 chủ động ngắt kết nối trình duyệt. Sau đợt chạy, dừng backend thử nghiệm và hủy bản sao. Không tái sử dụng DB dù các ca đạt.

Đợt 14/12 chạy theo nhóm trên một bản sao, giữ kết quả lần cuối từng mã. R15, R18, R22, R42, R43 và R44 từng lỗi, đã đạt sau khi sửa ERR06–ERR08. Chạy lại nhóm liên quan trên bản sao mới bằng cách thêm --grep "R0[3-7] |R1[589] |R22 |R4[234] " vào lệnh trên. R22 kiểm tra cả nội dung thẻ ở hai tuần của dữ liệu mẫu. R27–R32 kiểm tra phản hồi từ chối, cần đối chiếu cả giai đoạn và mã trong annotations. Đợt này R27–R31 bị từ chối khi gửi với 7214, 7031, 7037, 7025, 7214. R32 bị từ chối ngay khi tạo với 7214.
## Chạy riêng các ca phụ thuộc dữ liệu ban hành

Dùng hai bản sao QA riêng cho hai file. Bật `carenest.dev.clock.enabled=true` chỉ trên backend thử nghiệm local khi cần kiểm tra mốc hạn bằng `X-Dev-Now`. Luôn kiểm tra URL JDBC và biến `E2E_COVERAGE_CLONE` trước khi chạy.

- N22 cần ba bản phát hành của lớp 6, gồm gói học kỳ 2 và hồ sơ chủ đề 11. Nếu gói chỉ có một bản, cần thêm bản phát hành của chủ đề 13.
- N43 đọc kho trước V267 trong cùng PostgreSQL bằng `E2E_LEGACY_PG_DB` (mặc định `eduqa_all132_before267`). Cần bản học kỳ 1 phiên bản 1 và hồ sơ chủ đề phiên bản 1, 3 của lớp 6. Chỉ bản sao đang kiểm thử nhận dữ liệu tạm.
- N61 và N75 cần kế hoạch năm đã ban hành, kế hoạch tổ hiện hành và nháp điều chỉnh từ bản tổ đó cho nhóm 3, năm học 3.
- N70 cần gói học kỳ 1 lớp 6 đang soạn, thiếu hai tuần 04/01 và 11/01/2027, có tuần mẫu 28/12/2026. Khi chạy riêng phải chuẩn bị trạng thái này trước, vì test sẽ lưu đủ hai tuần. Kiểm tra annotations có cả hai lượt lưu thành công.
- S18 tự bổ sung phiên bản bằng luồng điều chỉnh, gửi và duyệt nếu gói học kỳ 2 lớp 6 có dưới ba bản. S82 kiểm tra hộp khôi phục, đóng bằng Escape để giữ bản cục bộ rồi khôi phục từ lịch sử.
