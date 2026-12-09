---
title: Cỡ modal theo nội dung + xem trước in đúng cỡ thật, có thu phóng
status: in-progress
owner: thangnd
jira: G94-596
branch: fix/G94-596-FE-FIX-228-modal-size
modules: [ui, print, children, kitchen, menu-planning, school-config, education-plan, assessment]
rules: []
risk: medium
created: 2026-12-09
updated: 2026-12-09
---

# Cỡ modal theo nội dung + xem trước in đúng cỡ thật, có thu phóng

Làn L: vùng dùng chung (`src/components/ui/Modal.jsx`, `src/styles/components.css`, `src/components/print/**`, `src/styles/print.css`), >8 file, ≥2 nhóm màn. Không đổi nghiệp vụ, route, quyền, contract BE, dependency.

## Context

User báo (08–09/12/2026): modal cần nhiều thông tin thì bé, modal khác lại to, thông tin bên trong không hợp lý, dù đã yêu cầu rà UI/UX trước đó. Cả hai chiều đều là UI/UX xấu:

1. **Hộp nhỏ hơn nội dung.** Ví dụ: modal Phụ huynh (`src/pages/children/ParentActivationPage.jsx:452`, `size="lg"`) có bảng 5 cột ô `nowrap`. Bảng rộng hơn phần thân hộp (`.modal--lg` tối đa 860px, `src/styles/components.css:1334`) nên cuộn ngang, cắt cột "Phụ huynh".
2. **Hộp to hơn nội dung, nội dung bị phóng.** Ví dụ: xem trước in Bảng đi chợ (`src/pages/kitchen/DayMarketPage.jsx:159`, `size="full"`). `PrintPaperFit` phóng tờ giấy cho kín bề ngang hộp, tối đa ×2 (`src/components/print/PrintPaperFit.jsx:4`, `:30`). Trên màn ~1900px, A4 ngang phóng ~1,6×, A4 dọc ×2, chữ to khó nhìn. Hành vi này có từ commit `190a4090` (G94-272, 11/11) để bỏ dải trắng hai bên; ghi ở `DESIGN.md:448`.

**Vì sao các đợt rà trước bỏ sót**

- `DESIGN.md:388` chỉ liệt kê cỡ `md|lg|xl|full`, không nói khi nào dùng cỡ nào; `docs/design/UI_CARD.md` không có luật cỡ. Hiện có 115 chỗ `<Modal>`: 32 `lg`, 24 `md`, 16 `xl`, 5 `full`, 11 `sm`, còn lại đổi cỡ theo điều kiện.
- Đợt 1 (`2026-10-20-style-sync-by-flow.md`) đồng bộ CSS/token. Đợt 2 (`2026-11-12-ui-layout-sync-round2.md`) đồng bộ bố cục và thao tác, và chỉ kiểm "0 tràn ngang" ở mức trang. Bảng cuộn trong `.table-wrap` của modal không làm trang tràn ngang, nên không bị bắt. Không đợt nào đo độ rộng hộp so với nội dung.
- Các modal giáo dục truyền `width={…}` qua `eduUi.Modal`, được đổi sang `size` (`src/components/education-plan/eduUi.jsx:325-326`). Không phải lỗi, nhưng là một cách chọn cỡ thứ hai.

## Quyết định đã chốt

1. Hộp to hơn nội dung, nội dung phóng to bất thường = UI/UX xấu, xử lý ngang với hộp quá bé — user, 09/12/2026.
2. Xem trước in mở ở **đúng cỡ thật (100%), không tự phóng**, có **thu phóng tùy chỉnh** — user, 09/12/2026.
3. Hướng chung: **cỡ hộp theo loại nội dung + kiểm tự động** (phương án A); không để mọi hộp tự giãn (B), không chỉ sửa tay từng hộp (C) — user, 09/12/2026.

## Làm rõ nghiệp vụ

- **Hiểu nghiệp vụ:** không đổi nghiệp vụ. Actor: mọi vai trò dùng web. Outcome: modal đủ rộng cho nội dung, không thừa, đọc được không cần cuộn ngang trên màn ≥1366px.
- **Đối chiếu thiết kế ban đầu:** `DESIGN.md:388` (lớp nổi chung) và `DESIGN.md:448` (In A4: phóng/thu vừa khung) đổi theo plan này.
- **Ảnh hưởng:** chỉ giao diện. Không đổi quyền/scope, dữ liệu, API.

### Câu hỏi mở

- [x] Mã Jira và nhánh cho việc này?
- [x] Modal thuộc module người khác (giáo dục, đánh giá): sửa luôn hay tạo task cho chủ module?
- [x] Duyệt luật bố cục bên trong modal.

| Câu hỏi | Trả lời | Ai | Ngày | Rule/doc đã cập nhật |
| --- | --- | --- | --- | --- |
| Jira / nhánh | Chưa commit trong đợt này; hỏi mã Jira và nhánh khi user bảo commit | thangnd duyệt plan | 2026-12-09 | — |
| Module người khác | Mặc định an toàn: sửa phần chung + module của Thắng; hộp giáo dục / đánh giá chỉ liệt kê từ kết quả `modal-fit` để tạo task cho chủ module, trừ khi user bảo sửa luôn | thangnd duyệt plan | 2026-12-09 | — |
| Luật bố cục bên trong | Duyệt cả 4 luật | thangnd | 2026-12-09 | Phase 3 ghi vào `UI_CARD.md` |

## Thiết kế

### Năm loại hộp

| Loại | `size` | Độ rộng | Khi nào |
| --- | --- | --- | --- |
| Xác nhận | `sm` / `ConfirmationModal` | 420px (giữ) | Câu hỏi + 1 ô lý do |
| Form ngắn | `md` | 560px, một cột | ≤8 ô nhập |
| Form dài / chi tiết | `lg` | 860px, lưới 2 cột (`form-grid`), màn ≤768px về 1 cột | >8 ô nhập, hoặc chi tiết nhiều khối |
| Bảng | `table` (mới) | Co theo bảng: tối thiểu 860px, tối đa `min(1280px, 100vw − 48px)` | Thân hộp có bảng ≥4 cột |
| Xem trước in | `print` (mới) | Co theo tờ giấy + lề; A4 dọc ~860px, A4 ngang ~1180px | Mọi hộp bọc `PrintPaperFit` |

- `xl` (1100px) và `full` giữ cho trình sửa thật sự rộng: `DayEditorModal`, `FreshForecastCreateModal`, `InspectionFormModal`, `ImportDialog` xem trước. Mỗi chỗ dùng phải có lý do trong DESIGN.
- `table`: `.modal--table { width: fit-content; min-width: min(860px, 100%); max-width: min(1280px, 100%) }`. Bảng trong hộp không có cột rộng tự do (ô chữ dài được xuống dòng), nên `fit-content` không giãn vô hạn. Màn hẹp hơn bảng thì vẫn cuộn trong `.table-wrap` như hiện nay.
- Cỡ do loại nội dung quyết định, không đặt theo cảm tính; `eduUi.Modal` `width` → `size` giữ nguyên, không mở rộng.

### Xem trước in

- `PrintPaperFit` mặc định 100%. Khung hẹp hơn tờ giấy thì mặc định thu vừa khung (<100%). Không bao giờ tự phóng quá 100%.
- Thanh thu phóng trong `PrintToolbar`: `[−] 100% [+]` · `[Vừa khung]`. Bước 10%, giới hạn 50–200%. Mở lại hộp ⇒ về mặc định; không lưu mức đã chỉnh.
- Phần "In" / "Xuất PDF" không chịu ảnh hưởng của mức thu phóng (tờ `.print-sheet` vẫn khổ thật; `print.css` bỏ transform khi in).
- Hộp dùng `size="print"`. Bỏ `full`/`xl` ở 7 màn in: `DayMarketPage`, `WeeklyForecastPage`, `FoodSampleLogPage`, `FoodSampleQueuePage`, `MenuStatisticsPage`, `FreshForecastDetail`, `InspectionPrintDialog`.

### Luật bố cục bên trong (user duyệt 09/12/2026)

1. Hộp hiện 1–2 bản ghi ⇒ khối thông tin (nhãn : giá trị), không dùng bảng nhiều cột. Ví dụ: Phụ huynh của bé — mỗi phụ huynh một khối: tên + quan hệ, tên đăng nhập, CCCD, trạng thái; nút thao tác ở góc khối.
2. Không lặp lại thông tin đã có ở tiêu đề hộp hoặc dòng đang mở (vd. tên bé đã ở tiêu đề).
3. Bảng trong hộp theo luật bảng hiện có: một thông tin một cột, chữ dài căn trái, giá trị ngắn căn giữa.
4. Hộp chỉ có 1–2 câu chữ ⇒ `sm`/`md`, không `lg`/`xl`.

### Kiểm tự động

- Playwright (`@playwright/test` đã có, `package.json:62`), test mới `tests/e2e/modal-fit.spec.*`. Mở danh sách modal đại diện mỗi loại (bằng route + thao tác, dữ liệu mock), ở viewport 1366 và 1920. Mỗi modal đo:
  - `scrollWidth > clientWidth + 1` ở `.modal__body` hoặc `.table-wrap` trong hộp ⇒ **quá bé**.
  - Tổng độ rộng nội dung < 55% độ rộng thân hộp với hộp ≥`lg` ⇒ **quá to**.
  - Hộp in: tỉ lệ transform của `.print-preview__scale` ≤ 1 khi mở.
- Luật tĩnh trong `scripts/check-design.mjs`: `<Modal>` không `size` mà thân có `<table`/`DataTable` ⇒ cảnh báo; `PrintPaperFit` trong hộp không phải `size="print"` ⇒ lỗi.
- Ghi bước kiểm vào `docs/quality/VERIFICATION.md` mục giao diện, để đợt rà sau chạy được.

## Acceptance criteria

- **AC-1:** Given màn 1366px, When mở modal Phụ huynh của bé có phụ huynh đã liên kết, Then không có thanh cuộn ngang, mọi thông tin phụ huynh thấy đủ.
- **AC-2:** Given màn 1920px, When mở xem trước in Bảng đi chợ, Then tờ giấy hiện 100%, hộp rộng theo tờ giấy (không full màn).
- **AC-3:** Given xem trước in đang mở, When bấm `+` / `−` / `Vừa khung`, Then tờ đổi cỡ theo bước 10% trong 50–200%, nhãn % cập nhật; In/Xuất PDF vẫn ra khổ thật.
- **AC-4:** Given màn hẹp hơn tờ giấy (1280px, A4 ngang), When mở xem trước in, Then mặc định thu vừa khung, không cuộn ngang.
- **AC-5:** Given mọi modal trong danh sách kiểm, When chạy `modal-fit` ở 1366 và 1920, Then 0 hộp quá bé, 0 hộp quá to.
- **AC-6:** `check-design` báo lỗi khi thêm hộp in không dùng `size="print"`.

## Key decisions

| Quyết định | Chọn | Phương án khác | Vì sao |
| --- | --- | --- | --- |
| Cách chọn cỡ | 5 loại theo nội dung + kiểm tự động | Hộp tự giãn mọi lúc; sửa tay từng hộp | User chọn 09/12; tự giãn làm hộp chữ dài quá to; sửa tay không ngăn tái phát |
| Hộp bảng | Cỡ mới `table` co theo bảng, 860–1280px | Nâng `lg` lên 1100px | Không làm form `lg` phình theo |
| Xem trước in | 100%, chỉ tự thu, thu phóng tay | Kín bề ngang (hiện tại); vừa trọn trang | User chọn 09/12 |
| Lưu mức thu phóng | Không lưu | Lưu localStorage | YAGNI; mở lại là cỡ thật |

## Phases

### Phase 1 — Phần chung: cỡ hộp, xem trước in, thu phóng

- Files: M `src/components/ui/Modal.jsx` (nhận `size="table" | "print"`) · M `src/styles/components.css` (`.modal--table`, `.modal--print`) · M `src/components/print/PrintPaperFit.jsx` (mức 100%, chỉ tự thu, nhận `zoom`) · M `src/components/print/PrintToolbar.jsx` (thanh thu phóng) · M `src/styles/print.css` · M `src/pages/UiKitPage.jsx` (mẫu 5 loại hộp).
- Steps: 1. Thêm 2 cỡ. 2. `PrintPaperFit`: `scale = zoom ?? min(1, avail / naturalW)`. 3. State zoom ở chỗ gọi chung (hook nhỏ trong `components/print`), `PrintToolbar` hiển thị. 4. UiKit thêm ví dụ.
- Tests: AC-3, AC-4 bằng Playwright trên UiKit; unit cho hàm tính scale.
- Exit: `node scripts/verify.mjs` → `VERIFY PASS full`, skip 0.
- **Dừng chờ user review.**

### Phase 2 — 7 màn in + hộp có bảng của module Thắng

- Files: 7 màn in ở mục "Xem trước in"; `ParentActivationPage.jsx` + `GuardianPanel.jsx` (khối thông tin, nếu luật 1 được duyệt); hộp bảng kitchen / menu-planning / school-config: `FreshReturnModal`, `SupplierContractModal`, `DishInfoModal`, `AllergyMenuChanges`, `AssignmentHistoryModal`, `CopyClassesModal`, `TeamLeaderModal`, `VicePrincipalAssignmentPage`, `DailyHealthHistoryModal`.
- Steps: đổi `size`; form >8 ô sang lưới 2 cột (`ClassFormModal`, `RoomFormModal`, `StaffAccountModals.jsx:336`); hộp ít chữ hạ cỡ (`WeeklyMenuExportModal`, `AiEvaluationDraftPage.jsx:185`, `EvaluationReviewView.jsx:548`). Danh sách cuối cùng theo kết quả đo Phase 3, mục này là danh sách nghi lệch đọc từ code.
- Tests: AC-1, AC-2 (Playwright).
- Exit: `VERIFY PASS full`; ảnh trước/sau 1366 + 1920.
- **Dừng chờ user review.**

### Phase 3 — Kiểm tự động + tài liệu

- Files: C `tests/e2e/modal-fit.spec.*` · M `scripts/check-design.mjs` · M `docs/design/UI_CARD.md` (bảng 5 loại hộp + luật bố cục) · M `DESIGN.md:388`, `:448` · M `docs/quality/VERIFICATION.md`.
- Tests: AC-5, AC-6.
- Exit: `VERIFY PASS full`; `node scripts/check-ai-layer.mjs` pass; `modal-fit` 0 lỗi.
- **Dừng chờ user review.**

Hộp của module giáo dục / đánh giá: theo trả lời câu hỏi mở 2 (sửa ở Phase 2 hoặc tạo task cho chủ module, dùng kết quả `modal-fit` làm danh sách).

## Test matrix

| AC | Rule | Test (tầng) | Phase | Kết quả |
| --- | --- | --- | --- | --- |
| AC-1 | — | Playwright `modal-fit` (Phụ huynh) | 2 | |
| AC-2 | — | Playwright `modal-fit` (Bảng đi chợ) | 2 | |
| AC-3 | — | Playwright UiKit thu phóng | 1 | |
| AC-4 | — | Playwright UiKit 1280px + unit scale | 1 | |
| AC-5 | — | Playwright `modal-fit` toàn danh sách | 3 | |
| AC-6 | — | `check-design` fixture | 3 | |

## Rủi ro & rollback

| Rủi ro | Tác động | Giảm thiểu | Rollback |
| --- | --- | --- | --- |
| `fit-content` giãn quá mức với bảng có ô chữ dài | Hộp bảng rộng 1280px dù ít cột | Tối đa 1280px; `modal-fit` đo "quá to" | Bỏ `modal--table`, về `lg`/`xl` |
| Đổi thu phóng làm hỏng In/PDF | Bản in sai khổ | `print.css` bỏ transform; kiểm bản PDF 7 màn | Revert `PrintPaperFit` |
| e2e bám tiêu đề/nhãn cũ | Test e2e cũ fail | Giữ tiêu đề hộp, nhãn nút | — |
| Sửa module người khác | Xung đột nhánh | Theo câu hỏi mở 2 | — |

## Validation log

- [x] Khẳng định về code có `file:line`
- [x] Đổi contract ⇒ không đổi contract BE; `Modal` thêm 2 giá trị `size`, không đổi giá trị cũ
- [x] Mỗi AC có test; mỗi phase có Exit = lệnh + kết quả mong đợi
- [x] >8 file: đã chia 3 phase, dừng sau mỗi phase; phần module người khác tách theo câu hỏi mở 2
- [x] Không dùng rule PENDING/OPEN như đã chốt
- [x] Tự review: luật bố cục bên trong ghi rõ "cần duyệt", chưa coi là chốt

## Progress log

### 2026-12-09 — Phase 1 (chờ review)

- Commit: chưa commit.
- Làm: `Modal` nhận `size="table"` / `"print"` qua class sẵn có; `.modal--table` (fit-content 860–1280px), `.modal--print` (fit-content, tối thiểu 560px) ở `components.css`; `printZoom.js` (mặc định 100%, chỉ tự thu, bước 10%, 50–200%); `PrintPaperFit` thêm thanh thu phóng `[−] % [+] [100%] [Vừa khung]`, đo bề ngang tối đa theo nền hộp; `print.css` thanh thu phóng + `justify-content: safe center` để tờ phóng to cuộn được từ mép trái; icon `ZoomIn`, `ZoomOut`, `ArrowAutofitWidth`; UiKit thêm 2 hộp mẫu.
- Verify: `node scripts/verify.mjs` → `VERIFY FAIL full`. Lỗi duy nhất: cổng contract báo `src/services/nutritionCatalogApi.js` gọi `GET /nutrition/age-group-configs/statuses` BE không có — thay đổi chưa commit có sẵn của việc G94-447, không thuộc plan này. Chạy riêng: `eslint` file đổi 0 lỗi; `check-design` ok; `vite build` đạt; `tests/kitchen/print-zoom.test.mjs` 5/5.
- Đo trên app (Chromium headless, UiKit, 1920 + 1280): hộp `print` 890px, tờ A4 dọc `scale(1)`, nhãn 100%; `+` → 110%; "Vừa khung" → 200% (1920) / 143% (1280); hộp `table` 860px, 0 tràn ngang.
- Khác plan: thanh thu phóng đặt trong `PrintPaperFit` (đầu khung giấy), không trong `PrintToolbar` — 7 màn không phải sửa để có thu phóng.
- Ảnh hưởng ngay: 7 màn in đang dùng `PrintPaperFit` mở ở 100% thay vì phóng kín hộp; hộp của chúng vẫn `full`/`xl` tới Phase 2.
- Tiếp: Phase 2 khi user duyệt.

### 2026-12-09 — Phase 2 + 3 (user "duyệt all"; chờ review)

- Commit: chưa commit.
- Phase 2: 7 màn in → `size="print"` + `className="print-modal"` (`DayMarketPage`, `InspectionPrintDialog` trước dùng `kb-print-modal` không có CSS, nên khi In thiếu luật định vị của `.print-modal` — nay đồng nhất); `ParentActivationPage` hộp Phụ huynh → `size="table"`; `FreshReturnModal`, `SupplierContractModal` → `size="table"`.
- Khác plan:
  - Bảng "Tài khoản đã liên kết" **chưa** đổi sang khối thông tin: `GuardianPanel.jsx:166` ghi "Bảng thay thẻ từng phụ huynh (user yêu cầu 2026-11-11)" (commit `03b75c6d`). Luật 1 (09/12) ngược quyết định cũ ⇒ hỏi user trước khi đảo. Hiện tại hộp co theo bảng nên hết cuộn ngang.
  - `WeeklyMenuExportModal` giữ `xl`: hộp có khung xem trước văn bản (iframe), không phải "ít nội dung" như đoán từ code.
  - `AllergyMenuChanges` (`md`, bảng 3 cột ngắn), `DishInfoModal` (`lg`, 3 cột) giữ: dưới ngưỡng ≥4 cột.
  - Kiểm tự động là script `scripts/audit-modal-fit.mjs` chạy với dev server chế độ mock, không phải `tests/e2e` (bộ e2e cần BE thật + Keycloak, chạy bản build nên không có `/ui-kit`).
  - Hộp module của Cần (school-config, attendance, assessment) chưa sửa theo trả lời câu hỏi mở 2: `AssignmentHistoryModal`, `CopyClassesModal`, `TeamLeaderModal`, `VicePrincipalAssignmentPage.jsx:203`, `DailyHealthHistoryModal` (bảng 4–6 cột trong `lg`); `ClassFormModal`, `RoomFormModal`, `StaffAccountModals.jsx:336` (form 12–16 ô trong `md`); `AiEvaluationDraftPage.jsx:185`, `EvaluationReviewView.jsx:548` (ít chữ trong `lg`) — cần đo bằng script rồi tạo task cho chủ module.
- Phase 3: `check-design` thêm `printModalSize` (hộp `.print-modal` không `size="print"` ⇒ fail; thử đổi `DayMarketPage` về `xl` → `printModalSize 1/0` FAIL, trả lại → ok); `scripts/audit-modal-fit.mjs`; `UI_CARD.md` luật 19 + dòng tự kiểm; `DESIGN.md` lớp nổi chung + In A4; `VERIFICATION.md` dòng bằng chứng hộp thoại.
- Verify: `node scripts/verify.mjs` → `VERIFY FAIL full` — vẫn chỉ 1 test fail: cổng contract `nutritionCatalogApi.js` `GET /nutrition/age-group-configs/statuses` (thay đổi chưa commit của G94-447, không thuộc plan). Các bộ test khác 0 fail. Riêng: `check-design` ok; `vite build` đạt; `eslint` 0 lỗi (cảnh báo `no-console` ở 2 script CLI, giống script cũ); `check-ai-layer` 0 lỗi.
- Đo trên app (`audit-modal-fit`, dev server mock, Hiệu trưởng, 1366 + 1920): `đo 6 hộp, 0 lỗi` — UiKit table 860px, UiKit print 890px, Phụ huynh của bé `modal--table` 860px không cuộn. Bảng đi chợ SKIP: màn gọi API thật, mock không có dữ liệu. Thử ngược: đặt hộp Phụ huynh `md` → `FAIL … table-wrap +318px` (script bắt được lỗi).
- Chưa kiểm: 7 màn in với dữ liệu thật (cần BE); bản In/PDF sau đổi hộp.

### 2026-12-09 — Trả lời 2 câu hỏi còn lại (chờ review)

- User: (1) hộp Phụ huynh dùng khối thông tin (thay quyết định bảng 11/11); (2) sửa luôn hộp module của Cần.
- Commit: chưa commit.
- (1) `GuardianPanel.jsx`: "Tài khoản đã liên kết" thành khối mỗi phụ huynh (tên + quan hệ + trạng thái; `dl.info-list` Tên đăng nhập, Số CCCD; nút "Cấp mật khẩu mới" + menu "…"); `parent-accounts.css` thêm `.pa-guardian-cards`, `.pa-guardian-card`. `ParentActivationPage`: bé đã có tài khoản ⇒ `size="md"` (520px), chưa có ⇒ `size="table"` (bảng chọn người nhận khi kích hoạt giữ nguyên).
- (2) `size="table"`: `AssignmentHistoryModal`, `CopyClassesModal`, `TeamLeaderModal`, `VicePrincipalAssignmentPage.jsx:203`, `DailyHealthHistoryModal`. `size="lg"` (form 12–16 ô đã chia `grid-2` nhưng bị ép trong 520px): `ClassFormModal`, `RoomFormModal`, `StaffAccountModals.jsx:336`.
- Khác plan: `AiEvaluationDraftPage.jsx:185`, `EvaluationReviewView.jsx:548` giữ `lg` — hộp hiện cả đoạn đánh giá AI dài, không phải "ít chữ" như đoán từ code.
- `audit-modal-fit` thêm tình huống Thêm lớp, Thêm phòng, Phụ huynh (kích hoạt): `đo 12 hộp, 0 lỗi` (mock, Hiệu trưởng, 1366 + 1920). Ảnh hộp Phụ huynh 520px: một khối, không thừa khoảng trống.
- Chưa đo trên app: hộp của Cần chỉ mở được khi có dữ liệu (Lịch sử phân công, Chép lớp, Tổ trưởng, Phân công PHT, Lịch sử sức khỏe, Sửa hồ sơ nhân sự).

### 2026-12-09 — Chuyển sang nhánh `fix/G94-596-FE-FIX-228-modal-size` (từ `dev`)

- Task Jira G94-596 (user bảo tạo). Nhánh tạo trong worktree `../CareNest_FE-modal` vì thư mục chính còn thay đổi chưa commit của G94-447 đè file đã đổi trên `dev`.
- Xung đột với `dev`, đã giải:
  - `PrintPaperFit.jsx`: `dev` (G94-512) tách đo tờ giấy ra `paperFit.js` + chừa chỗ thanh cuộn. `createPaperMeasure` nhận thêm `options` (`availOf`, `scaleFor`, `onScale`), mặc định giữ hành vi cũ nên `tests/hardening/print-paper-fit.test.mjs` không đổi; `PrintPaperFit` truyền mức tự động 100% / thu vừa khung và thanh thu phóng.
  - `GuardianPanel.jsx`: khối thông tin làm lại trên bản `dev` (giữ nút "Cấp lại mật khẩu tạm", mục "Gửi lại mã kích hoạt").
  - `InspectionPrintDialog.jsx`, `DailyHealthHistoryModal.jsx`: giữ tiêu đề mới của `dev`, đổi cỡ (`print`, `table`).
  - `components.css`: thêm `.modal--table`, `.modal--print` cạnh chú thích mới.
- `MenuStatisticsPage.jsx` không còn trên `dev` ⇒ bỏ. 2 hộp in mới của `dev` (`FreshHandlingCard`, `SchoolForecastWorkspace`) → `size="print"` (luật `printModalSize` bắt được).
- Không đưa vào commit: `be-api-routes.json` và incident `FE-ENV-261209-api-contract-sync-wrong-be-branch` (thuộc G94-447, còn ở thư mục chính).
- Verify (worktree): `VERIFY PASS full`. `audit-modal-fit` (dev server worktree, mock): `đo 12 hộp, 0 lỗi`; xem trước in: 100% khi mở, `+` → 110%, Vừa khung → 200% (1920) / 142% (1280).
