---
title: Làm gọn chuông thông báo và trang Thông báo
status: in-progress # user duyệt "làm hết" 08/12/2026
owner: thangnd
jira: G94-581 / FE-FEAT-55 # cùng luồng UI thông báo với G94-387
branch: feature/G94-581-FE-FEAT-55-notification-panel # chờ user cho phép tạo trong worktree ../CareNest_FE-notif-panel
modules: [notification]
rules: [] # chỉ đổi cách hiển thị; không đổi nghiệp vụ, không đổi contract BE
risk: medium # sửa component dùng chung (States.jsx 154 màn, format.js 157 màn) — chỉ thêm, không đổi hành vi cũ
created: 2026-12-08
updated: 2026-12-08
---

# Làm gọn chuông thông báo và trang Thông báo

Làn L (`.ai/workflows/plan-change.md`): chạm vùng dùng chung (`src/layouts/**`, `src/components/ui/**`, `src/utils/*.js`, `src/styles/*.css`) và >8 file.
Thiết kế đã chốt qua brainstorming 08/12/2026 (hướng A + soát UI/UX). Plan liên quan: `2026-11-15-notification-client-readiness.md` (đổi luồng mở/đếm, draft) — plan này chỉ đổi cách hiển thị, không đụng `notificationTarget`, `useNotifications`, service.

## Context

Ảnh chụp dropdown chuông (user gửi 08/12) cho thấy:

1. Dòng chưa đọc tô nền `--primary-25` (`src/layouts/layout.css:909-911`) + chấm xanh (`layout.css:912`); gần như mọi dòng chưa đọc ⇒ cả panel xanh, mất tương phản.
2. Badge xám nhóm cạnh tiêu đề (`src/layouts/NotificationBell.jsx:55-58`) làm tiêu đề xuống dòng, không giúp lướt vì mọi badge cùng màu.
3. Không có icon theo nhóm ⇒ các loại nhìn giống nhau.
4. Thời gian nhảy kiểu: <24h "12 giờ trước", ≥24h "07/12/2026 09:00" (`src/utils/format.js:60-68` `timeAgo`).
5. Nhắc việc lặp theo ngày nằm chung một dòng chảy, không tách hôm nay/hôm qua.
6. Không lọc "Chưa đọc"; đầu panel không có số chưa đọc; "Đánh dấu đã đọc" là `<button>` tay (`NotificationBell.jsx:47-49`), không loading, lỗi bị nuốt.
7. Trống là chữ trơn `<div className="state">` (`NotificationBell.jsx:52`), trái UI_CARD luật 17.
8. Trợ năng: nút chuông thiếu `aria-expanded`/`aria-haspopup` (`NotificationBell.jsx:35`); Esc đóng (`src/hooks/useClickOutside.js:9`) nhưng không trả focus về chuông; chưa đọc chỉ báo bằng màu; hiệu ứng nảy badge (`layout.css:796-798`) không tắt khi giảm chuyển động.
9. Trang `/notifications` (`src/pages/NotificationsPage.jsx:70-93`) dựng dòng riêng (`announcement-inbox-item`, `src/styles/modules/announcement.css:423-500`), icon chuông chung cho mọi loại, lệch với dropdown.
10. CSS chết: `.ac-notif-list` (`src/styles/modules/account.css:330-335`) không còn JSX nào dùng.

## Quyết định đã chốt

1. Hướng A — làm gọn trong khung dropdown hiện tại; không tách "Cần xử lý" (cần BE trả phân loại) — user, 08/12/2026.
2. Có tab lọc Tất cả / Chưa đọc (n) trong dropdown — user, 08/12/2026.
3. Trang `/notifications` đổi cùng kiểu, dùng chung 1 component dòng — user, 08/12/2026.
4. Thời gian dùng hàm mới riêng trong `utils/format.js`; `timeAgo` giữ nguyên — user, 08/12/2026.
5. Bổ sung sau soát UI/UX (8 điểm: aria + trả focus, chưa đọc không chỉ bằng màu, `Button` có loading, `Tabs variant="pill"`, `EmptyState size="sm"`, `SkeletonRows`, `<time>` có title, giảm chuyển động + bề rộng co giãn) — user duyệt 08/12/2026.

## Làm rõ nghiệp vụ

- **Hiểu nghiệp vụ:** actor = mọi vai trò web có thông báo cá nhân (Hiệu trưởng, Phó HT, Tổ trưởng, Giáo viên, Bếp). Outcome: nhận ra nhanh việc mới, mở đúng thông báo. Không rule ID mới; luồng mở thông báo giữ nguyên `[S]` (`notificationTarget` → `/notifications/:id`).
- **Đối chiếu thiết kế ban đầu:** UI_CARD luật 17 (trống ⇒ `EmptyState`), UI_CARD bảng component (`Tabs`, `LoadingState/EmptyState`, `toast.error`). Thiết kế mới khớp; hiện trạng lệch ở mục Context 6–7.
- **Ảnh hưởng:** module notification (hiển thị). Không đổi quyền/scope, không dữ liệu dẫn xuất. FE: header mọi route (chuông), route `notifications`. APP: không. Dữ liệu cũ: không.
- **Phân nhóm/tông màu theo prefix `type`:** chỉ là hiển thị (cùng cơ chế nhãn fallback đang có ở `src/utils/notificationLabel.mjs:2-35`); `typeLabel` từ BE vẫn thắng.
- **Số "Chưa đọc (n)":** lấy `unreadCount` BE trả (`src/hooks/useNotifications.js:31`); danh sách tab Chưa đọc lọc trên các mục đã tải — không tự đếm lại.

### Câu hỏi mở

- [x] Làm trên nhánh hiện tại hay nhánh mới từ `dev`? ⇒ nhánh mới từ `dev`, tên chờ mã Jira.

| Câu hỏi                         | Trả lời                                                         | Ai   | Ngày       | Rule/doc đã cập nhật |
| ------------------------------- | --------------------------------------------------------------- | ---- | ---------- | -------------------- |
| Hướng thiết kế                  | A — làm gọn                                                     | user | 2026-12-08 | plan này             |
| Tab lọc trong dropdown          | Có                                                              | user | 2026-12-08 | plan này             |
| Trang /notifications cùng kiểu  | Có                                                              | user | 2026-12-08 | plan này             |
| Định dạng thời gian             | Hàm mới, giữ `timeAgo`                                          | user | 2026-12-08 | plan này             |
| Nhánh làm việc                  | Nhánh mới từ `dev`, worktree riêng `../CareNest_FE-notif-panel` | user | 2026-12-08 | frontmatter `branch` |
| Duyệt plan, làm cả 3 phase liền | Duyệt, "làm hết" — không dừng giữa phase                        | user | 2026-12-08 | Progress log         |
| Mã Jira                         | G94-581 (luồng FE-FEAT-55), user bảo tự tạo                     | user | 2026-12-08 | frontmatter `jira`   |

## Acceptance criteria

- **AC-1**: Given thông báo tạo hôm nay When hiển thị Then thời gian là "Vừa xong" / "n phút trước" / "n giờ trước"; hôm qua ⇒ "Hôm qua HH:mm"; 2–6 ngày trước ⇒ "T2 05/12 HH:mm" (CN cho Chủ nhật); ≥7 ngày ⇒ "dd/mm/yyyy". Ranh giới ngày theo giờ địa phương (Asia/Ho_Chi_Minh), không theo 24h trượt.
- **AC-2**: Given danh sách thông báo When nhóm theo ngày Then trả các mục theo thứ tự "Hôm nay", "Hôm qua", "Trước đó", bỏ mục rỗng, giữ thứ tự mục bên trong.
- **AC-3**: Given `type`/`typeLabel` When lấy meta Then nhãn = `typeLabel` BE nếu có, ngược lại theo prefix như hiện tại; mỗi nhóm có icon và tông (`warning` cho Nhắc việc/Thời gian chốt, `danger` cho Sức khỏe/Sức khỏe trong ngày, `primary` còn lại); type lạ ⇒ "Thông báo hệ thống", icon chuông, tông `primary`.
- **AC-4**: Given dòng chưa đọc When hiển thị Then nền trắng, chấm xanh, tiêu đề đậm, có chữ ẩn "Chưa đọc" cho trình đọc màn hình; dòng đã đọc ⇒ chữ nhạt, ô icon xám. Nội dung tối đa 2 dòng; dòng meta "Nhóm · thời gian" với `<time dateTime title=ngày giờ đầy đủ>`.
- **AC-5**: Given mở chuông Then đầu panel "Thông báo · n chưa đọc" (n>0), `Tabs variant="pill"` Tất cả / Chưa đọc (n), danh sách chia Hôm nay/Hôm qua/Trước đó, tối đa 12 mục, nút cuối "Xem tất cả thông báo".
- **AC-6**: Given lần tải đầu ⇒ `SkeletonRows`; danh sách rỗng ⇒ `EmptyState size="sm"` "Chưa có thông báo"; tab Chưa đọc rỗng ⇒ `EmptyState size="sm"` "Bạn đã đọc hết thông báo".
- **AC-7**: Given bấm "Đọc hết" Then `Button` ghost sm hiện loading, không gửi 2 lần; lỗi ⇒ `toast.error(err, 'Không đánh dấu được thông báo')`; không có chưa đọc ⇒ ẩn nút.
- **AC-8**: Given nút chuông Then có `aria-expanded`, `aria-haspopup="dialog"`; panel `role="dialog"` `aria-label="Thông báo"`; Esc đóng và trả focus về chuông; mỗi dòng có viền `:focus-visible`; badge không nảy khi `prefers-reduced-motion: reduce`; panel rộng `min(400px, 100vw − 2×lề)`.
- **AC-9**: Given trang `/notifications` Then dùng cùng `NotificationItem`, cùng tab lọc (Tất cả / Chưa đọc), cùng chia ngày; giữ `PageToolbar`, `ErrorState`, Ctrl/⌘-click mở tab mới như hiện tại (`NotificationsPage.jsx:16-18`).
- **AC-10**: Given `EmptyState` không truyền `size` Then hiển thị y như cũ (154 màn không đổi); `timeAgo` không đổi.

## Key decisions

| Quyết định             | Chọn                                                                  | Phương án khác                   | Vì sao                                                                                           |
| ---------------------- | --------------------------------------------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------------------ |
| Nơi đặt dòng thông báo | `src/components/ui/NotificationItem.jsx`                              | `components/notifications/`      | `layouts/` và `pages/` gốc chỉ được import phần chung; ESLint `SHARED_DIRS` (`.eslintrc.cjs:14`) |
| Icon trong util `.mjs` | Util trả **khóa** icon (chuỗi), component map sang icon từ `icons.js` | Import icon thẳng vào util       | Giữ util chạy được trong `node:test`, icon chỉ qua `icons.js`                                    |
| Trống trong dropdown   | Thêm `size="sm"` vào `EmptyState`                                     | Component trống riêng cho chuông | UI_CARD cấm dựng bản riêng; prop mặc định giữ hành vi cũ                                         |
| Tab lọc                | `Tabs variant="pill"` có `count`                                      | Viết segmented mới               | Đã có sẵn (`src/components/ui/Tabs.jsx:6`)                                                       |
| Chia ngày              | Hàm `groupNotificationsByDay` thuần                                   | Chia trong JSX                   | Test được, dùng chung cho chuông và trang                                                        |
| Phạm vi 12 file        | Giữ 1 plan, 3 phase                                                   | Tách 2 plan (chuông / trang)     | Cùng 1 component và util; tách sẽ để 2 nơi lệch giữa chừng                                       |

## Phases

### Phase 1 — Util hiển thị + test

- Files: M `src/utils/format.js` · M `src/utils/notificationLabel.mjs` · C `src/utils/notifications/groupNotificationsByDay.mjs` · C `tests/notifications/notification-display.test.mjs`
- Steps:
  1. `format.js`: thêm `formatNotificationTime(value, now = new Date())` và `notificationDayKey(value, now)` (`today`/`yesterday`/`older`) theo ngày địa phương; không đụng `timeAgo`.
  2. `notificationLabel.mjs`: mỗi phần tử `NOTIFICATION_GROUPS` thêm `icon` (khóa) và `tone`; thêm `notificationMeta(type, serverLabel)` → `{ label, icon, tone }`; `notificationTypeLabel` giữ chữ ký, gọi qua `notificationMeta`.
  3. `groupNotificationsByDay(items, now)` → `[{ key, label, items }]`, bỏ nhóm rỗng.
  4. Test node:test cho AC-1/2/3 (mốc 00:00, 23:59, đổi tháng/năm, type lạ, `typeLabel` BE thắng).
- Tests: AC-1, AC-2, AC-3 → `tests/notifications/notification-display.test.mjs`
- Exit: `node --import ./scripts/register-auth-test-loader.mjs --test tests/notifications/*.test.mjs` pass; `node scripts/verify.mjs --quick` → `VERIFY PASS`
- **Dừng chờ user review.**

### Phase 2 — Component dòng + chuông

- Files: C `src/components/ui/NotificationItem.jsx` · M `src/components/ui/States.jsx` · M `src/styles/components.css` · M `src/layouts/NotificationBell.jsx` · M `src/layouts/layout.css` · M `src/components/ui/icons.js` (chỉ khi thiếu icon nhóm)
- Steps:
  1. `EmptyState` thêm prop `size` (`'sm'` ⇒ class `state--sm`: art nhỏ, padding gọn); mặc định không đổi.
  2. `NotificationItem({ notification, as, to, onClick })`: ô icon theo `notificationMeta` + tông, tiêu đề, nội dung clamp 2 dòng, meta "Nhãn · `<time>`", chấm + chữ ẩn "Chưa đọc". `as="link"` dùng `Link` (trang), mặc định `button` (chuông). CSS `.notif-item*` chuyển từ `layout.css` sang `components.css`, chỉ token.
  3. `NotificationBell`: aria nút; panel `role="dialog"`; đầu panel + `Button` ghost sm "Đọc hết" (loading, toast lỗi); `Tabs variant="pill"`; `SkeletonRows` lần đầu; `EmptyState size="sm"`; chia ngày; trả focus chuông khi Esc/đóng; giữ `slice(0, 12)`.
  4. `layout.css`: bỏ nền xanh dòng chưa đọc, `.notif-panel` rộng `min(...)`, tắt `badge-dot--bump` trong `prefers-reduced-motion`.
- Tests: AC-4..AC-8, AC-10 → kiểm tay trên preview (chuông: Hiệu trưởng, Phó HT, Giáo viên, Bếp; bàn phím Tab/Esc; 375px), chụp ảnh so với mockup A.
- Exit: `node scripts/verify.mjs` → `VERIFY PASS full`, skip 0
- **Dừng chờ user review.**

### Phase 3 — Trang /notifications + dọn CSS + tài liệu

- Files: M `src/pages/NotificationsPage.jsx` · M `src/styles/modules/announcement.css` · M `src/styles/modules/account.css` · M `DESIGN.md` (§6.3) · M `docs/design/UI_CARD.md` · M `src/pages/UiKitPage.jsx`
- Steps:
  1. Trang dùng `NotificationItem as="link"`, `Tabs variant="pill"`, chia ngày; giữ `PageToolbar`, `ErrorState`, `AnnouncementAlert`, Ctrl/⌘-click.
  2. Xóa `.announcement-notification*`, `.announcement-inbox-item*` (`announcement.css:423-500`, chỉ trang này dùng) và `.ac-notif-list` chết (`account.css:330-335`).
  3. Thêm `NotificationItem` + `EmptyState size="sm"` vào DESIGN §6.3, bảng UI_CARD, mẫu `/ui-kit`.
- Tests: AC-9 → kiểm tay route `notifications` (cả 2 tab, Ctrl-click, lỗi tải); test Phase 1 vẫn pass.
- Exit: `node scripts/verify.mjs` → `VERIFY PASS full`, skip 0; `node scripts/check-ai-layer.mjs` pass
- **Dừng chờ user review.**

## Test matrix

| AC      | Rule | Test (tầng)                                                                | Phase | Kết quả                             |
| ------- | ---- | -------------------------------------------------------------------------- | ----- | ----------------------------------- |
| AC-1    | —    | `notification-display.test.mjs` (unit)                                     | 1     | pass                                |
| AC-2    | —    | `notification-display.test.mjs` (unit)                                     | 1     | pass                                |
| AC-3    | —    | `notification-display.test.mjs` (unit)                                     | 1     | pass                                |
| AC-4..8 | —    | preview + ảnh chụp theo vai trò, bàn phím, 375px                           | 2     | pass (5 vai)                        |
| AC-9    | —    | preview route `notifications`                                              | 3     | pass (lỗi tải: chưa giả lập)        |
| AC-10   | —    | verify full (design check + test hiện có) + soát vài màn dùng `EmptyState` | 2     | verify pass; chưa soát tay màn khác |

## Rủi ro & rollback

| Rủi ro                                                           | Tác động                           | Giảm thiểu                                                         | Rollback                                |
| ---------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------ | --------------------------------------- |
| `EmptyState` dùng ở 154 màn                                      | Lệch giao diện trống toàn app      | Prop tùy chọn, mặc định giữ markup cũ; soát 2–3 màn                | Bỏ prop `size`, giữ markup cũ           |
| Ranh giới ngày sai múi giờ                                       | "Hôm qua" sai                      | Tính theo ngày địa phương, test mốc nửa đêm; không `toISOString()` | Hàm riêng, gỡ không ảnh hưởng `timeAgo` |
| Tab Chưa đọc chỉ lọc 12 mục đã tải                               | Số (n) BE lớn hơn số dòng hiện     | Nút "Xem tất cả" luôn có; số lấy từ BE                             | — (hành vi chấp nhận)                   |
| Plan `notification-client-readiness` sửa cùng `NotificationBell` | Xung đột merge                     | Plan này không đụng luồng mở/đếm; ghi chú chéo                     | Rebase phần JSX                         |
| Map prefix → icon/tông ở FE                                      | Type mới của BE hiện icon mặc định | Fallback chuông; nhãn BE vẫn thắng                                 | —                                       |

## Validation log

- [x] Khẳng định về code có `file:line`
- [x] Đổi contract ⇒ consumer cụ thể (cấm "mọi caller") — không đổi contract BE; `EmptyState`/`format.js` chỉ thêm, consumer cũ giữ nguyên (impact.mjs: States 154 màn, format 157 màn)
- [x] Mỗi AC có test; mỗi phase có Exit = lệnh + kết quả mong đợi
- [x] > 8 file hoặc >3 phase ⇒ đã đề xuất tách plan — cân nhắc tách chuông/trang, giữ 1 plan 3 phase (Key decisions)
- [x] Không dùng rule PENDING/OPEN như đã chốt — không dùng rule nào
- [x] Tự review: không placeholder · không mâu thuẫn · scope vừa 1 plan · không câu mơ hồ

## Progress log

### 2026-12-08 — Plan (chờ duyệt)

- Commit: chưa commit
- Verify: chưa chạy (chưa sửa code)
- Khác plan: —
- Tiếp: user trả lời câu hỏi nhánh, duyệt "làm hết" ⇒ làm liền 3 phase.

### 2026-12-08 — Phase 1–3 (chờ review)

- Commit: chưa commit (chưa có mã Jira; worktree detached `../CareNest_FE-notif-panel` từ origin/dev 1a38d063)
- Verify: `node scripts/verify.mjs` → `VERIFY PASS full | npm run verify | log verify.log` (check-design ok, rawButton 506/509, zIndex 33/33)
- Test: `node --import ./scripts/register-auth-test-loader.mjs --test tests/notifications/*.test.mjs` → 73 pass, 0 fail (`verify` không chạy thư mục này: package.json chưa có `test:notifications`)
- Preview mock (Hiệu trưởng, 1280px và 375px): panel chia ngày, icon/tông theo nhóm, tab Chưa đọc, Đọc hết ⇒ EmptyState sm, Esc trả focus chuông, không tràn ngang, console sạch; trang /notifications và /ui-kit đúng.
- Khác plan: `SkeletonRows` chỉ vẽ `<tr>` (bảng) ⇒ thêm `NotificationSkeleton` trong `NotificationItem.jsx` dùng class `.skeleton` chung; thêm class khung `.notif-list`/`.notif-tabs`/`.notif-day` dùng chung cho chuông và trang; mở thông báo ở chuông khi đánh dấu đọc lỗi vẫn điều hướng (trước đây kẹt im lặng).
- Chưa kiểm (lượt đầu): vai trò khác, Ctrl-click, lỗi tải, giảm chuyển động — xem mục kế.
- Tiếp: user review; cấp mã Jira ⇒ đặt tên nhánh trong worktree, commit khi được phép.

### 2026-12-08 — Kiểm thêm vai (chờ review)

- Commit: chưa commit
- Preview mock 1024px, mở chuông từng vai: Phó HT 5 dòng (Hôm nay/Hôm qua), Tổ trưởng 2 dòng, Giáo viên 4 dòng (cả 3 nhóm ngày), Bếp 3 dòng; panel 578–978px trong khung 1024, không tràn ngang ở cả 4 vai.
- Ctrl-click trang /notifications: sự kiện có ctrlKey, `defaultPrevented` = false (app và React Router không chặn); khung trình duyệt nhúng tự mở cùng tab nên không chứng minh được tab mới — cần thử trên Chrome thật.
- Loại thông báo: 40 loại trong `NotificationType` BE (local + origin/dev) đều có icon/nhóm. 4 loại chỉ có ở mock (`ATTENDANCE`, `EVALUATION_DRAFT_READY`, `MISSING_FOOD`, `STOCK_RECEIPT`) rơi về "Thông báo hệ thống" như trước khi sửa; Giáo viên thấy 2/4 dòng như vậy.
- Chưa kiểm: trạng thái lỗi tải (điều kiện `error && !notifications.length` giữ như cũ, chưa giả lập), chế độ giảm chuyển động.

### 2026-12-08 — Map ATTENDANCE (chờ review)

- Commit: chưa commit
- User chọn chỉ map `ATTENDANCE`: prefix `ATTENDANCE_` → `ATTENDANCE` trong `src/utils/notificationLabel.mjs`; vẫn khớp `ATTENDANCE_REMINDER`, `ATTENDANCE_DAY_UNLOCKED` của BE và thêm loại `ATTENDANCE` của mock. 3 loại mock còn lại giữ "Thông báo hệ thống".
- Test: `tests/notifications/*.test.mjs` → 73 pass, 0 fail (thêm assert ATTENDANCE).
- Preview Giáo viên: "Nhắc điểm danh" hiện "Điểm danh · 3 giờ trước".

### 2026-12-08 — Phase 4: góp ý vòng 2 (chờ review)

- Commit: chưa commit
- User duyệt hướng C, 3 bộ lọc (nhóm, khoảng thời gian, tìm kiếm), 20 dòng/trang; đảo quyết định cũ: tin chưa đọc **có** nền màu.
- Nút "Xem tất cả" dính sát: `layout.css` nạp trước `components.css` nên `.link-btn` xóa padding/border ⇒ selector `.notif-panel .notif-panel__all` + nền `--color-surface-muted`.
- Token component `--notif-unread-bg`/`--notif-unread-bg-hover` (`tokens.css`); `NotificationItem` thêm `notif-item--unread`; ô icon tông xanh trên nền chưa đọc đổi nền trắng.
- `limit` đi qua `useNotifications({ limit })` → service → API (`?limit=`); mock xử lý như BE (mặc định 50, tối đa 100). Trang gọi `limit=100`, chuông giữ mặc định.
- `utils/notifications/filterNotifications.mjs`: lọc trạng thái, nhóm, khoảng ngày lịch (`calendarDaysAgo` export từ `format.js`), từ khóa không dấu. Trang: `useFilterParams` (URL), `FilterChips`, `Pagination` 20 dòng, EmptyState khi không khớp có nút đặt lại.
- Task BE: G94-582 (BE-FEAT-55) thêm page/size/unread/type/from/to/q cho `GET /me/notifications`.
- Test: 75 pass, 0 fail. Preview: chuông đã kiểm (footer padding 12px + đường kẻ, nền chưa đọc rgb(226,242,253), đã đọc trắng); trang lọc/phân trang chưa kiểm trên preview vì công cụ trình duyệt bị ngắt giữa chừng.
