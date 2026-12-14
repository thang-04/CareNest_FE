---
title: Khắc phục năm phát hiện kiểm thử kế hoạch giáo dục
status: done
owner: Tiền
jira: G94-573 / FE-FEAT-185
branch: feature/G94-573-FE-FEAT-185-split-class-docs
modules: [education-plan]
rules: [EDU-92, EDU-98, EDU-111]
risk: high
created: 2026-12-14
updated: 2026-12-14
---
# Khắc phục năm phát hiện kiểm thử kế hoạch giáo dục

## Context
Ảnh QA130 và QA131 cho thấy hai cột hoạt động bị chồng chữ. Bảng ở src/components/education-plan/WeekPlanBody.jsx:855 dùng kiểu cột của bảng mục tiêu tại src/styles/modules/education-plan.css:597. Ô năm học tại src/layouts/Header.jsx:25 bị co theo src/layouts/layout.css:570. Cấu hình hỗ trợ đọc màn hình ở src/components/ui/Sortable.jsx:83 sinh div trong tbody khi soạn giáo án.

## Quyết định đã chốt và làm rõ nghiệp vụ
Giáo viên giữ nguyên quyền, thứ tự hoạt động và thao tác soạn tại /education/day-plans/:classId. Tất cả vai trò vẫn chọn được năm học tại thanh đầu trang. Theo EDU-92, EDU-98 và EDU-111 đã xác nhận, giữ thao tác trên một hàng và một ghi chú cho mỗi nhánh. Xem BE docs/business/flows/education-plan.md:158,206,213 và bản chuẩn ngày 10/12. Không đổi API, dữ liệu cũ hoặc ứng dụng di động.

### Phạm vi đã duyệt
Tiền duyệt cả năm mục, component dùng chung và chạy lại E2E liên quan ngày 14/12/2026.

## Acceptance criteria và test matrix
| AC | Thay đổi và tiêu chí | Cách kiểm |
| --- | --- | --- |
| UI-01 | EDU-98. Tách kiểu cột bảng ngày, giữ chiều rộng nhập liệu, cuộn trong bảng khi thiếu chỗ. | Unit kiểm cấu hình bảng. Đối chiếu QA130, QA131 khi được yêu cầu E2E. |
| UI-02 | EDU-92. Hiện đủ năm học, chừa chỗ mũi tên, giữ trạng thái trong lựa chọn đầy đủ. | Unit nhãn dài, trống và năm hiện hành. |
| FE-01 | EDU-98. Đưa hướng dẫn đọc màn hình của DndContext ra khỏi bảng, giữ kéo thả và bàn phím. | Unit kiểm cấu hình accessibility và vị trí vùng hỗ trợ. |
| QA-01 | src/services/education-plan/educationPlanService.js:6 từ chối mock. Chuyển hướng dẫn và điểm chạy cũ sang 13 ca thật ở tests/e2e/system/edu-editor-layout.spec.mjs:1. | Kiểm tra đối chiếu ca, giữ đăng nhập thật và điều kiện dữ liệu QA. |
| QA-02 | EDU-111. src/models/education-plan/branchCalendar.mjs:108 đã sửa note theo khóa nhánh. Thay mô tả và bổ sung kiểm tra tại tests/education-plan/school-year-team.test.mjs:161. | Unit sửa từ tuần thứ hai, đổi độ dài nhánh, mở lại và kiểm tra nhánh kế bên. |

## Key decisions
Giới hạn CSS bảng theo vùng giáo án ngày để tránh thay đổi bảng mục tiêu. Dùng cổng hỗ trợ truy cập của thư viện thay cho ẩn hướng dẫn. Giữ bộ kiểm thử backend thật thay cho duy trì thêm một mô hình demo.

## Phases
Một đợt sửa FE và kiểm thử. Tách commit giao diện và kiểm thử nếu cần. Lệnh kiểm tra là node --import ./scripts/register-auth-test-loader.mjs --test với từng file unit liên quan, yêu cầu không lỗi. E2E chỉ khi Tiền yêu cầu trực tiếp.

## Rủi ro và rollback
Header đi qua MainLayout. SortableList có bốn nơi gọi trực tiếp và ảnh hưởng sáu màn kế hoạch giáo dục gồm cấu hình, ngày, tuần, chi tiết, soạn năm hoặc tổ và học liệu. Hoàn tác theo commit nếu có hồi quy. Không đụng thay đổi đang có của người dùng.

## Validation log
Đã kiểm tra nơi gọi bằng impact.mjs, đối chiếu nghiệp vụ, file và dòng ở trên. Không đổi contract. Bộ mock cũ bị loại khỏi Git bằng .git/info/exclude nên hướng dẫn dùng chung phải trỏ vào bộ test được quản lý trong Git.

39/39 unit đạt trong editor-layout, school-year-team, branch-name-enter và day-plan-template. Chạy lại 4/4 ca editor-layout sau khi giữ tiêu đề dính trên máy tính.

23/23 ca Playwright liên quan đạt trên Chromium local sau khi chạy lại. Lượt đầu 22 đạt, ca UI-02 lấy giá trị quá sớm khi danh sách năm chưa tải. Đã đợi tùy chọn thứ hai và năm hiện tại. Lượt sau 9/9 đạt gồm UI-02, EDU-92 tuần 1024px và UI-DAY-01 ở 375, 1024, 1280, 1366, 1440, 1536 và 1920px. Không chạy lại các ca độc lập đã đạt. EDU-22 kiểm tra lưu thật trên bản sao DB. ST-BRANCH-18 dùng dữ liệu đọc từ BE và mô phỏng lưu, mở lại nhánh.

## Progress log
14/12/2026. Tiền duyệt năm mục và E2E liên quan. Đã tách kiểu cột ngày, giữ chọn năm qua select gốc, chuyển nội dung hỗ trợ đọc màn hình ra ngoài bảng, cập nhật điểm chạy Playwright và kiểm tra ghi chú theo nhánh. Đã đối chiếu EDU-92, EDU-98 và EDU-111. Không thay đổi nghiệp vụ.
