---
title: Sắp lại sidebar theo việc hằng ngày của từng vai trò
status: approved
owner: thangnd
jira: G94-580 / FE-FEAT-225
branch: feature/G94-580-FE-FEAT-225-sidebar-daily-order
modules: [layout]
rules: [AUTH-20, EDU-108]
risk: medium
created: 2026-12-08
updated: 2026-12-08
---
# Sắp lại sidebar theo việc hằng ngày của từng vai trò

## Context
Người dùng là cán bộ trường mầm non, không rành máy tính. Sidebar hiện xếp theo phân hệ chứ không theo việc hay làm:
- Hiệu trưởng thấy khoảng 64 mục trong 12 nhóm. "Cấu hình trường" (thường chỉ dùng đầu năm) đứng thứ 4, trên điểm danh và kế hoạch (`origin/dev:src/layouts/menuConfig.js`, `MENUS[ROLES.PRINCIPAL]`).
- Việc hằng ngày của giáo viên (điểm danh, kế hoạch ngày, đánh giá ngày, đón trẻ) bị giấu trong nhóm; nhóm Đánh giá trẻ có 10 mục.
- Tên mục chưa khớp nhau: nhóm "Điểm danh & suất ăn" nhưng mục bên trong là "Điểm danh & báo ăn"; mục kế hoạch lặp chữ "Kế hoạch giáo dục…"; nhóm "Hệ thống" chỉ có Hồ sơ và Đổi mật khẩu, mà hai mục này đã có trong menu tài khoản (`origin/dev:src/layouts/UserMenu.jsx:93-106`).
- Giáo viên, tổ trưởng, bếp có nhóm "Thông báo" chỉ chứa một mục ⇒ tốn thêm một lần bấm.

Hiện trạng kỹ thuật (bản `dev`):
- Mỗi mục khai báo một lần trong `ITEMS`/`GROUPS`/`LINKS`; `MENUS[role]` là danh sách thứ tự riêng của từng vai trò ⇒ đổi thứ tự không phải đổi định nghĩa mục.
- Sidebar gom các mục liền nhau có cùng `section` dưới một nhãn, mục không có `section` nằm dưới nhãn "Menu"; nhóm `system` đứng riêng ở khu "Chung" (`origin/dev:src/layouts/Sidebar.jsx:117-127`).
- Breadcrumb lấy tên nhóm và tên mục từ chính menu (`origin/dev:src/utils/menuBreadcrumb.js`, `alignCrumbs`). Mục cấp 1 thì breadcrumb là `Trang chủ › <mục>`.
- Các bộ lọc trong `getMenuForRole` (`withBePermissions`, `withApiOnlyItems`, `hiddenItems`, phần lọc mục của `withVpAreas`) **chỉ lọc mục con trong nhóm**, không lọc link cấp 1.
- Mảng phụ trách của PHT đã có: `accountDutyTags(user)` trả `nutrition` (mã `NUTRITION_MANAGE`) và `academic` (mã `EDU_ACADEMIC_DUTY`), lấy từ `bePermissions` (`origin/dev:src/utils/account/accountPermissions.js:24-44`). Người dùng mock không có `bePermissions` ⇒ hàm trả rỗng.

## Quyết định đã chốt
1. Mục tiêu: mỗi vai trò thấy việc hay làm ở trên cùng; gom nhóm và đặt tên dễ hiểu — user, 2026-12-08.
2. PHT có chia việc: một người lo chuyên môn, một người lo bán trú ⇒ menu PHT sắp theo mảng phụ trách — user, 2026-12-08.
3. Cách làm A: sắp lại và đổi tên ngay trong cấu hình menu; việc hằng ngày đưa ra làm link cấp 1, **không lặp lại** trong nhóm; không làm lối tắt trùng (B), không làm tự ghim (C) — user, 2026-12-08.
4. Mức dùng của từng vai trò theo bảng mình đề xuất ngày 2026-12-08 (user không sửa).

## Thiết kế

### Khung chung
Thứ tự khu từ trên xuống. Nhãn khu dùng `section` sẵn có của Sidebar:

| Khu | Nội dung |
| --- | --- |
| **Hằng ngày** | Trang chủ, Chờ duyệt (nếu có), Thông báo, 1–4 việc hằng ngày của vai trò (link cấp 1, có biểu tượng) |
| **Lớp của tôi** (GV, TT) / **Chuyên môn** (HT, PHT) | Các nhóm nghiệp vụ; trong nhóm, mục hay dùng đứng trước, mục cuối kỳ/cuối năm đứng sau |
| **Bán trú** | Giữ nguyên cấu trúc bên trong như bản `dev` (theo `BE:docs/business/flows/meal-management-permissions.md` mục 1); chỉ đổi vị trí của cả khu |
| **Thiết lập** | Nhóm "Cấu hình trường"; nhận thêm "Cấu hình thông báo" và "Cấu hình kế hoạch" |

Bỏ nhóm "Hệ thống" ở mọi vai trò (đã có trong menu tài khoản) ⇒ khu "Chung" biến mất.

### Menu từng vai trò
Mục nào bị quyền BE ẩn thì vẫn ẩn như hiện tại; danh sách dưới đây là tối đa.

**Giáo viên**
```
HẰNG NGÀY     Trang chủ · Thông báo · Điểm danh & báo ăn · Kế hoạch ngày · Đánh giá hằng ngày · Đón trẻ
LỚP CỦA TÔI   Quản lý trẻ ▾      Danh sách trẻ · Đợt khám, kỳ cân đo · Xu hướng sức khỏe · Lớp năm học mới
              Điểm danh ▾        Tổng hợp điểm danh · Đơn nghỉ của phụ huynh
              Kế hoạch giáo dục ▾ Kế hoạch chủ đề · Chủ đề & chủ đề nhánh · Kho học liệu · Kế hoạch tổ · Kế hoạch năm học · Nguồn chương trình của Bộ
              Đánh giá trẻ ▾     Nhận xét tuần · Phiếu bé ngoan · Đề xuất khen thưởng · Đánh giá cuối chủ đề · Chất lượng tháng · Xếp loại nhóm lớp · Hồ sơ phát triển · Đánh giá học kỳ · Đánh giá cuối năm
```

**Tổ trưởng**: giống giáo viên, thêm "Chờ duyệt" sau Trang chủ; không có "Lớp năm học mới"; "Duyệt kế hoạch" đứng đầu nhóm Kế hoạch giáo dục; "Tổng quan đánh giá lớp" đứng đầu nhóm Đánh giá trẻ.

**Phó hiệu trưởng**
```
HẰNG NGÀY     Trang chủ · Chờ duyệt · Thông báo ▾ (Thông báo của tôi · Thông báo nhà trường) · Tổng hợp điểm danh
CHUYÊN MÔN    Quản lý trẻ ▾      (giữ như dev)
              Điểm danh ▾        Đơn nghỉ của phụ huynh · Sức khỏe trong ngày · Mở lại điểm danh
              Kế hoạch giáo dục ▾ Duyệt kế hoạch · Kế hoạch tổ · Kế hoạch chủ đề · Kế hoạch ngày · Chủ đề & chủ đề nhánh · Kế hoạch năm học · Nguồn chương trình của Bộ
              Đánh giá trẻ ▾     Tổng quan đánh giá lớp · Nhận xét tuần · Phiếu bé ngoan · Đánh giá cuối chủ đề · Chất lượng tháng · Xếp loại nhóm lớp · Tiến độ phát triển · Đánh giá học kỳ · Đánh giá cuối năm · Đề xuất khen thưởng · Mở lại đánh giá
BÁN TRÚ       (giữ như dev)
THIẾT LẬP     Cấu hình trường ▾  (các mục như dev) · Cấu hình thông báo
```
- PHT phụ trách bán trú: khu **Bán trú đứng ngay sau Hằng ngày**, Chuyên môn xuống dưới.
- PHT phụ trách chuyên môn, có cả hai mảng, hoặc không có thông tin: Chuyên môn trước, Bán trú sau.
- Cách nhận biết (đăng nhập BE): danh sách `key` của `accountDutyTags(user)` (hàm trả mảng object `{key,label,short}`) có `'nutrition'` và không có `'academic'`.
- Người dùng mock (không có `bePermissions`): mock không có khái niệm "phụ trách chuyên môn" nên coi PHT giữ dịch vụ bán trú chung là PHT bán trú, tức `areaAccess(user, 'menu').access === 'EDIT'` (mức `FULL` được đọc thành `access: 'EDIT'`, `scope: 'ALL'` — `origin/dev:src/models/school-config/schoolConfigConstants.js:217-247`; `defaultVpAreas` gán `FULL` khi `sharedService`). Mình tự quyết để bản demo xem được thứ tự này.

**Hiệu trưởng**: như PHT phụ trách chuyên môn, có thêm "Kế hoạch quá hạn" sau "Duyệt kế hoạch". Nhóm Cấu hình trường nhận thêm "Cấu hình thông báo" và "Cấu hình kế hoạch" ở cuối.

**Bếp (Web)**: Trang chủ · Thông báo. **Admin**: Tài khoản.

### Đổi tên
| Hiện tại | Mới | Ghi chú |
| --- | --- | --- |
| Nhóm "Điểm danh & suất ăn" | Điểm danh | Suất ăn đã nằm ở khu Bán trú |
| Kế hoạch giáo dục tổ / chủ đề / ngày | Kế hoạch tổ / chủ đề / ngày | Tên nhóm đã có chữ "Kế hoạch giáo dục"; breadcrumb đọc thành "Kế hoạch giáo dục › Kế hoạch ngày" |
| Dự kiến chủ đề - chủ đề nhánh | Chủ đề & chủ đề nhánh | |
| Duyệt kế hoạch giáo dục | Duyệt kế hoạch | |
| Nhóm "Thông báo" chỉ có một mục (GV, TT, bếp) | Link cấp 1 "Thông báo" | Bớt một lần bấm |

Chỉ đổi nhãn trên sidebar và breadcrumb; tiêu đề trong từng trang giữ nguyên (mình tự quyết). Nhãn khai báo một lần cho mọi vai trò, nên "Kế hoạch ngày" dùng chung cả khi là link cấp 1 (GV, TT) lẫn khi nằm trong nhóm (HT, PHT). Giáo viên vẫn gọi là "kế hoạch ngày", nên không cần tên riêng theo chỗ đặt (mình tự quyết).

## Làm rõ nghiệp vụ
- **Hiểu nghiệp vụ:** actor = HT, PHT (chuyên môn / bán trú), TT, GV, bếp, Admin · outcome = mở việc hằng ngày bằng một lần bấm · không đổi quyền, không đổi route.
- **Đối chiếu thiết kế ban đầu:** cấu trúc khu Bán trú giữ đúng `BE:docs/business/flows/meal-management-permissions.md` mục 1. Mảng phụ trách PHT theo AUTH-20 (`NUTRITION_MANAGE`) và EDU-108 (`EDU_ACADEMIC_DUTY`), FE chỉ đọc để sắp thứ tự, không dùng để cấp quyền.
- **Ảnh hưởng:** FE `src/layouts/menuConfig.js` (dùng chung mọi màn) · breadcrumb mọi màn có mục đổi nhóm hoặc thành link cấp 1 · ô tìm chức năng ở header (`HeaderSearch.jsx` đọc menu) · không ảnh hưởng BE/APP.

### Câu hỏi mở
- [x] Nhánh làm việc: worktree riêng `../CareNest_FE-sidebar-daily-order` từ `dev`

| Câu hỏi | Trả lời | Ai | Ngày | Rule/doc đã cập nhật |
| --- | --- | --- | --- | --- |
| PHT có chia việc chuyên môn / bán trú? | Có | user | 2026-12-08 | plan này |
| Cách làm | A — sắp lại trong cấu hình menu | user | 2026-12-08 | plan này |
| Nhánh | worktree riêng `../CareNest_FE-sidebar-daily-order`, nhánh `feature/G94-580-FE-FEAT-225-sidebar-daily-order` từ `dev` | user | 2026-12-08 | plan này |
| Mã Jira | G94-580 / FE-FEAT-225 (agent tạo theo yêu cầu, cha G94-85) | user | 2026-12-08 | plan này |
| Duyệt thiết kế (sau khi xem mockup `plans/mockups/sidebar-theo-viec-hang-ngay.html`) | Duyệt | user | 2026-12-08 | plan này |

## Acceptance criteria
- **AC-1**: Given giáo viên đăng nhập, When mở sidebar, Then 4 việc "Điểm danh & báo ăn", "Kế hoạch ngày", "Đánh giá hằng ngày", "Đón trẻ" là link cấp 1 trong khu Hằng ngày và không xuất hiện lại trong nhóm nào.
- **AC-2** (AUTH-20, EDU-108): Given PHT có `NUTRITION_MANAGE` và không có `EDU_ACADEMIC_DUTY`, Then khu Bán trú đứng ngay sau khu Hằng ngày; Given PHT có `EDU_ACADEMIC_DUTY` (hoặc cả hai, hoặc không có), Then khu Chuyên môn đứng trước Bán trú.
- **AC-3**: Given người dùng bị BE thu hồi quyền của một link cấp 1 (vd. `PICKUP_RECORD` cho "Đón trẻ", `ATTENDANCE_VIEW` cho "Tổng hợp điểm danh"), Then link đó bị ẩn như khi còn nằm trong nhóm.
- **AC-4**: Không vai trò nào còn nhóm "Hệ thống"; Hồ sơ và Đổi mật khẩu vẫn mở được từ menu tài khoản.
- **AC-5**: Mọi route trước đây có trong menu của một vai trò thì vẫn có trong menu của vai trò đó, trừ đúng hai route `/account/profile` và `/account/password` (chuyển hẳn sang menu tài khoản); khu Bán trú vẫn liền một khối.
- **AC-6**: Breadcrumb của link cấp 1 là `Trang chủ › <mục>`; của mục trong nhóm là `Trang chủ › <nhóm> › <mục>` theo tên mới (kiểm bằng menu thật của `getMenuForRole`, không dùng menu giả).
- **AC-7**: Đang ở `/attendance/summary`, `/attendance/leave-requests` hoặc `/attendance/meal-count` thì link cấp 1 "Điểm danh & báo ăn" (`/attendance`, `exact`) không sáng; chỉ mục đúng của trang sáng.

## Key decisions
| Quyết định | Chọn | Phương án khác | Vì sao |
| --- | --- | --- | --- |
| Cách đưa việc hằng ngày lên trên | Link cấp 1, không lặp (A) | Lối tắt trùng (B); tự ghim (C) | Menu ngắn, một màn một chỗ, hợp người không rành — user chọn |
| Nhận biết PHT bán trú | `accountDutyTags` + mock dùng mảng Thực đơn = Đầy đủ | Gọi thêm API phân công | Dữ liệu đã có sẵn khi đăng nhập, không thêm request |
| Khu Bán trú | Giữ cấu trúc bên trong | Gom "Danh mục & thiết lập" sang khu Thiết lập | Cấu trúc bán trú bám tài liệu BE; tách ra phải đổi cả tài liệu đó |
| Bộ lọc quyền | Áp cho cả link cấp 1 | Giữ việc hằng ngày trong nhóm | Không mở lộ mục bị thu hồi quyền |

## Phases
### Phase 1 — Menu theo khu và vai trò
- Files: M `src/layouts/menuConfig.js` · M `src/layouts/Sidebar.jsx` (link cấp 1 dùng `end={item.to === '/' || !!item.exact}`; bỏ `isGeneral`) · M các test đang khóa cấu trúc cũ: viết lại `tests/menu/notification-module.test.mjs` (dòng 21-40 khóa "mỗi vai trò có đúng một nhóm Thông báo chứa Cấu hình thông báo"), sửa `tests/auth/admin-web.test.mjs:33` (Admin còn 1 đường dẫn); người làm rà hết 16 file test đang import `getMenuForRole` · C `tests/menu/sidebar-daily-order.test.mjs`
- Steps:
  1. Thêm `icon` cho các mục được đưa lên cấp 1 (chọn trong `@/components/ui/icons`, không trùng biểu tượng nhóm).
  2. Đổi `MENUS[role]` theo mục "Menu từng vai trò"; gán `section` cho mọi mục cấp 1/nhóm.
  3. Sửa `withBePermissions`, `withApiOnlyItems`, `hiddenItems`, phần lọc mục của `withVpAreas` để lọc cả link cấp 1 theo `key`.
  4. `withTeacherAssignment`: khi phải chèn nhóm Cấu hình trường mới thì gắn `section: 'Thiết lập'` và đặt cuối menu.
  5. PHT: chọn thứ tự khu Chuyên môn/Bán trú theo mảng phụ trách.
  6. Bỏ `account` và `adminAccount` khỏi mọi vai trò, kể cả menu dự phòng cuối `getMenuForRole` (vai trò lạ); dọn `isGeneral` trong Sidebar.
  6b. Sidebar: link cấp 1 tôn trọng `exact` (AC-7).
  7. Đổi nhãn theo bảng "Đổi tên".
- Tests: AC-1..AC-6 → `tests/menu/sidebar-daily-order.test.mjs` (`node:test`, gọi `getMenuForRole` với từng vai trò; có PHT đăng nhập BE với từng tổ hợp mảng phụ trách và PHT mock có/không dịch vụ bán trú; AC-6 gọi `alignCrumbs` trên menu thật). AC-7 → kiểm thuộc tính `end` của link cấp 1 hoặc soát trên trình duyệt.
- Exit: `npm test` và `npm run lint` pass; mở thử trên trình duyệt từng vai trò (mock) để soát sidebar và breadcrumb (chỉ khi user cho mở trình duyệt).
- **Dừng chờ user review.**

## Test matrix
| AC | Rule | Test (tầng) | Phase | Kết quả |
| --- | --- | --- | --- | --- |
| AC-1 | — | sidebar-daily-order (unit) | 1 | |
| AC-2 | AUTH-20, EDU-108 | sidebar-daily-order (unit) | 1 | |
| AC-3 | — | sidebar-daily-order + menu-be-permissions (unit) | 1 | |
| AC-4 | — | sidebar-daily-order (unit) | 1 | |
| AC-5 | — | sidebar-daily-order: so tập route trước/sau (unit) | 1 | |
| AC-6 | — | sidebar-daily-order: `alignCrumbs` trên menu thật (unit) | 1 | |
| AC-7 | — | sidebar-daily-order hoặc soát trình duyệt | 1 | |

## Rủi ro & rollback
| Rủi ro | Tác động | Giảm thiểu | Rollback |
| --- | --- | --- | --- |
| Link cấp 1 lọt qua bộ lọc quyền | Hiện mục người dùng không có quyền (BE vẫn chặn 403) | AC-3 + sửa bộ lọc ở bước 3 | Revert commit |
| Người dùng quen menu cũ không tìm thấy mục | Hỏi lại, mất thời gian | Ô tìm chức năng ở header vẫn tìm theo tên; tên mục chỉ rút gọn | Revert commit |
| Mất mục khi chuyển | Một màn không còn lối vào | AC-5 so tập route | Revert commit |

## Validation log
- [x] Khẳng định về code có `file:line` (đọc trên `origin/dev`)
- [x] Đổi contract ⇒ không đổi contract BE
- [x] Mỗi AC có test; phase có Exit
- [x] ≤8 file mã nguồn, 1 phase
- [x] Không dùng rule PENDING/OPEN như đã chốt (mã quyền bán trú là đề xuất thiết kế P ở tài liệu BE, nhưng FE đang dùng; plan chỉ đọc để sắp thứ tự)
- [x] Người đọc độc lập rà như người làm (2026-12-08): đã sửa điều kiện mock (`EDIT`, không phải `FULL`), kiểu trả về `accountDutyTags`, thêm `Sidebar.jsx` (`exact` cho link cấp 1), số file test (16), AC-5 nêu rõ hai route được bỏ, AC-6 dùng menu thật
- [x] Tự review: không placeholder · không mâu thuẫn · scope vừa 1 plan · không câu mơ hồ

## Progress log
### 2026-12-08 — Phase 1 (chờ review)
- Commit: chưa commit
- Files: M `src/layouts/menuConfig.js`, `src/layouts/Sidebar.jsx`, `tests/auth/admin-web.test.mjs`, `tests/menu/notification-module.test.mjs`, `tests/menu/nutrition-flow.test.mjs` · C `tests/menu/sidebar-daily-order.test.mjs`
- Verify (repo dặn không chạy `scripts/verify.mjs`, dùng lệnh gốc):
  - `npm test` → exit 0; 11 bộ test, tổng 2180 pass, 0 fail (trước khi sửa: 11 bộ, 0 fail)
  - `npm run lint` → exit 0
  - `npm run build` → exit 0 (`✓ built in 2.28s`)
  - AC-5: so tập đường dẫn menu cũ (`origin/dev`) với mới cho từng vai trò ⇒ chỉ bớt `/account/profile`, `/account/password`, không thêm route nào
- Khác plan:
  - Thứ tự nhóm Đánh giá trẻ giữ theo kỳ (tuần → chủ đề → tháng → học kỳ → cuối năm → khen thưởng → xếp loại), không xếp lại như bản phác/mockup. Lý do: test `tests/menu/leave-requests-screen.test.mjs` khóa thứ tự theo kỳ đánh giá (quyết định có từ trước).
  - Không chạy Prettier trên `tests/auth/admin-web.test.mjs` vì file gốc trên `dev` chưa theo Prettier; chỉ sửa đúng các dòng liên quan.
- Chưa kiểm: chưa soát trên trình duyệt (repo dặn không tự mở trình duyệt).
- Tiếp: user review; commit `G94-580: ...` khi user cho phép.
