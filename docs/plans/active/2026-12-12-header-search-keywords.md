---
title: Ô tìm chức năng ở header — sửa viền/độ rộng, tìm theo từ và từ khóa đồng nghĩa
status: in-progress  # draft → approved (chỉ user duyệt) → in-progress → done | blocked | cancelled
owner: thangnd
jira: G94-621 / FE-FIX-253
branch: fix/G94-621-FE-FIX-253-header-search
modules: []          # không có entry riêng cho header search trong .ai/CONTEXT_MAP.yaml; gần nhất là menu (identity-access, src/layouts/menuConfig.js)
rules: []            # chỉ là UX điều hướng phía client, không chạm business rule BE
risk: medium         # vùng dùng chung src/layouts/** + src/styles; không đổi quyền/route/contract
created: 2026-12-12
updated: 2026-12-12
---
# Ô tìm chức năng ở header — sửa viền/độ rộng, tìm theo từ và từ khóa đồng nghĩa

## Context

Người dùng phản ánh (12/12/2026): (1) bấm vào ô tìm thì hiện viền vuông xấu, ô hẹp; (2) gõ mà không ra trang cần tìm.

Hiện trạng code:
- **Viền vuông:**
  - `src/styles/base.css:44` khai báo `:focus-visible { outline: 2px …; outline-offset: 2px }` cho mọi phần tử.
  - `src/layouts/layout.css:592` tắt outline bằng `.header-search__input { outline: none }`, cùng độ ưu tiên (0,1,0).
  - `src/main.jsx:3` import `App` (kéo theo `layout.css` qua `MainLayout.jsx:15`) **trước** `src/main.jsx:5` import `@/styles/index.css` → trong bundle `base.css` đứng sau và thắng. Kết quả: input bên trong hiện khung vuông nằm trong khung bo tròn. Chưa chụp màn hình xác nhận, sẽ kiểm tra ở Phase 1.
- **Hẹp:** `src/layouts/layout.css:559-560` `.header__center { flex: 0 3 240px }`: tối đa 240px và còn co.
- **Gõ không ra kết quả:**
  - `src/layouts/HeaderSearch.jsx:62` chỉ khớp khi cả chuỗi gõ nằm liền trong `label` hoặc `group` (`includes`). "kho nhap" không ra "Phiếu nhập kho".
  - Không có từ đồng nghĩa: "nhập hàng" không ra "Phiếu nhập".
  - `HeaderSearch.jsx:38,63` cắt cứng 7 trang + 4 thao tác kể cả khi đã gõ.
- Danh sách tìm lấy từ `buildIndex` (`HeaderSearch.jsx:28`) dựa trên `getMenuForRole` + `getQuickActionsForRole`. Không gọi BE, giữ nguyên.

## Quyết định đã chốt
1. Lỗi chính cần sửa là "gõ không ra trang" (lựa chọn A). Không làm tìm dữ liệu (tên trẻ, món…) hay "gần đây". (Thắng, 12/12/2026)
2. Chọn cách 2: khớp theo từng từ + xếp hạng + trường `keywords` đồng nghĩa trên mục menu. Không dùng thư viện fuzzy. (Thắng, 12/12/2026)
3. Thiết kế 4 phần (giao diện, quy tắc tìm, bảng từ khóa đợt đầu, kỹ thuật) đã duyệt trong chat. (Thắng, 12/12/2026)

## Làm rõ nghiệp vụ
- **Hiểu nghiệp vụ:**
  - Actor: mọi vai trò Web.
  - Outcome: gõ cách nói quen thuộc vẫn mở được đúng màn hình.
  - Không rule BE. Flow `[S]` hoàn toàn phía client.
- **Đối chiếu thiết kế ban đầu:** comment `HeaderSearch.jsx` ghi "phương án A: gõ để lọc". Yêu cầu mới giữ đúng phạm vi đó (chỉ tìm chức năng), chỉ đổi cách khớp.
- **Ảnh hưởng:**
  - Header ở mọi route.
  - Không đổi quyền: index vẫn chỉ gồm menu và thao tác mà role được thấy.
  - Không dữ liệu dẫn xuất, không ảnh hưởng APP.

### Câu hỏi mở
- [x] Nhánh tạo từ `dev` (Thắng duyệt 12/12): worktree `CareNest_FE-header-search`. Task Jira G94-621 tạo 12/12, nhánh đổi tên theo mã.
- [x] (Thắng duyệt plan và cho làm hết các phase 12/12) `src/layouts/**` là vùng dùng chung (`guard.sharedGlobs`), nhiều người đã sửa (NhữĐìnhCần, nqtienvn, ATPX48-69, thangnd). Có cần báo người phụ trách layout trước khi sửa không?

| Câu hỏi | Trả lời | Ai | Ngày | Rule/doc đã cập nhật |
| --- | --- | --- | --- | --- |
| Lỗi tìm kiếm chính là gì | A: gõ không ra trang | Thắng | 2026-12-12 | — |
| Cách làm | Cách 2: từng từ + xếp hạng + keywords | Thắng | 2026-12-12 | — |
| Duyệt plan, tạo nhánh từ dev, làm hết các phase | Đồng ý | Thắng | 2026-12-12 | — |

## Acceptance criteria
- **AC-1:** Given ô tìm trên máy tính, When focus bằng chuột hoặc Tab, Then chỉ khung bo tròn đổi viền sang `--color-focus`, input bên trong không có outline.
- **AC-2:** Given màn hình máy tính ≥1025px, When mở trang bất kỳ, Then ô tìm giãn theo chỗ trống, tối đa 480px (cơ sở 420px). ≤640px vẫn là nút kính lúp và ô phủ header như cũ.
- **AC-3:** Given menu có "Phiếu nhập kho", When gõ "kho nhap", Then mục này có trong kết quả.
- **AC-4:** Given "Phiếu nhập" có từ khóa "nhập hàng", When gõ "nhập hàng", Then mục xuất hiện với dòng phụ `<nhóm> · khớp "nhập hàng"`.
- **AC-5:** Given câu gõ không dấu, When gõ "diem danh", Then ra "Điểm danh & báo ăn" / "Điểm danh & suất ăn".
- **AC-6:** Given nhiều mục khớp, Then thứ tự là: (1) tên bắt đầu bằng cụm gõ; (2) mọi từ nằm trong tên; (3) khớp qua từ khóa; (4) có từ chỉ khớp qua tên nhóm. Cùng hạng thì giữ thứ tự menu. Nhóm "Chức năng" luôn đứng trước "Tạo nhanh".
- **AC-7:** Given đã gõ và hơn 7 mục khớp, Then hiện đủ trong danh sách cuộn. Given chưa gõ, Then giữ 7 trang + 4 thao tác như cũ.
- **AC-8:** Given gõ "zzz", Then hiện `Không có chức năng nào khớp "zzz". Thử gõ ngắn hơn, vd "kho", "điểm danh".`
- **AC-9:** Given mục không khai báo `keywords`, Then vẫn tìm được theo tên trang và tên nhóm. Ctrl K / ↑↓ / Enter / Esc không đổi.

## Key decisions
| Quyết định | Chọn | Phương án khác | Vì sao |
| --- | --- | --- | --- |
| Cách khớp | Từng từ + xếp hạng + `keywords` | (1) chỉ từng từ; (3) Fuse.js | (1) không giải quyết từ đồng nghĩa. (3) thêm dependency, thứ tự kết quả khó đoán với tên tiếng Việt ngắn, 90 mục thì không cần. |
| Tắt viền input | Selector `.header-search__box .header-search__input:focus-visible` (0,3,0) | Đổi thứ tự import trong `main.jsx`; sửa `:focus-visible` toàn cục | Đổi thứ tự import ảnh hưởng toàn app. Sửa luật toàn cục làm yếu khả năng nhìn thấy focus ở chỗ khác. |
| Vị trí từ khóa | Trường `keywords` trên mục trong `menuConfig.js` / `quickActions.js` | File từ điển riêng | Nguồn menu duy nhất (comment `menuConfig.js:27-32`), đổi tên mục thì từ khóa đi cùng. |
| Tách logic | `src/layouts/headerSearchMatch.js` thuần JS | Để trong component | Test được bằng `node:test`. Đặt tên theo camelCase giống các file cùng thư mục. |

## Phases
### Phase 1 — Giao diện ô tìm
- Files:
  - M `src/layouts/layout.css`
- Steps:
  1. Thêm `.header-search__box .header-search__input:focus-visible { outline: none; }`.
  2. Đổi `.header__center` (`layout.css:559`) thành `flex: 1 1 420px; max-width: 480px`. Kiểm tra media 640px (`layout.css:718`) vẫn đè thành `0 0 auto`.
  3. Rà các input khác nằm trong khung tự vẽ viền mà tắt outline bằng class đơn (vd. `layout.css:106`, `layout.css:514`). Lỗi cùng nguyên nhân thì sửa cùng kiểu và ghi vào Progress log.
- Tests: AC-1, AC-2: thủ công trên local/dev, chụp ảnh máy tính / 1024px / 390px.
- Exit: `npm run build` exit 0. Có ảnh chụp đủ 3 kích thước.
- **Dừng chờ user review.**

### Phase 2 — Tìm theo từ + từ khóa
- Files:
  - C `src/layouts/headerSearchMatch.js`
  - M `src/layouts/HeaderSearch.jsx`
  - M `src/layouts/menuConfig.js`
  - M `src/layouts/quickActions.js`
  - C `tests/menu/header-search-match.test.mjs`
- Steps:
  1. Chuyển `fold` (`HeaderSearch.jsx:11`) sang `headerSearchMatch.js`.
  2. Thêm `searchItems(items, query)` trả về `[{ item, rank, matchedKeyword }]`. Hạng theo AC-6. `query` rỗng thì trả `items` nguyên thứ tự.
  3. `buildIndex` chép `keywords`.
  4. `results` dùng `searchItems`, chỉ cắt 7/4 khi chưa gõ.
  5. Dòng phụ hiện `khớp "…"` khi có `matchedKeyword`.
  6. `Highlight` tô từng từ.
  7. Sửa câu báo không có kết quả (AC-8).
  8. Thêm `keywords` theo bảng "Từ khóa đợt đầu".
- Tests: AC-3…AC-9 → `tests/menu/header-search-match.test.mjs`.
- Exit: `npm run test:menu` pass. `npm run verify` exit 0, đọc exit code trực tiếp (không qua pipe).
- **Dừng chờ user review.**

### Từ khóa đợt đầu
| Mục | Từ khóa |
|---|---|
| Phiếu nhập / Phiếu nhập kho | nhập hàng, nhận hàng, mua hàng, hóa đơn |
| Kiểm nhận hàng hôm nay | kiểm hàng, giao hàng, nhận thực phẩm |
| Kho thực phẩm / Tồn kho khô | tồn, hàng tồn, kho |
| Lịch sử nhập/trừ | xuất kho, trừ kho, lịch sử kho |
| Nhà cung cấp | ncc, đối tác, bên giao |
| Điểm danh & báo ăn / Điểm danh & suất ăn | có mặt, vắng, nghỉ, suất ăn, báo ăn |
| Tổng hợp điểm danh | báo cáo điểm danh, chuyên cần |
| Bán trú hôm nay | hôm nay, bữa ăn, ăn trưa |
| Thực đơn & dinh dưỡng / Mẫu thực đơn | thực đơn tuần, menu, khẩu phần |
| Cân đối khẩu phần | dinh dưỡng, calo, kcal, định mức |
| Bản dự trù | dự trù, đặt hàng, mua thực phẩm |
| Món ăn / Thực phẩm | công thức, nguyên liệu |
| Kiểm thực ba bước / Lưu mẫu thực phẩm | kiểm thực, mẫu lưu, an toàn thực phẩm |
| Danh sách trẻ / Quản lý trẻ | học sinh, bé, hồ sơ trẻ |
| Tiếp nhận trẻ | nhập học, thêm trẻ |
| Sức khỏe trong ngày / Phiếu theo dõi sức khỏe | ốm, sốt, khám, sức khỏe |
| Tổng hợp cân đo | cân nặng, chiều cao, bmi, suy dinh dưỡng |
| Xếp lớp / Xếp lớp năm học mới | chia lớp, chuyển lớp, lên lớp |
| Phân công giáo viên | gán giáo viên, phụ trách lớp |
| Tài khoản nhân sự / Tài khoản phụ huynh | user, người dùng, đăng nhập, mật khẩu |
| Vai trò & quyền | phân quyền, permission |
| Kế hoạch giáo dục ngày / tuần / chủ đề | giáo án, soạn bài |
| Đánh giá hằng ngày / học kỳ / cuối năm | nhận xét, đánh giá trẻ |
| Phiếu bé ngoan | khen thưởng, bé ngoan |
| Chờ duyệt | phê duyệt, duyệt |

Tên có cả ở menu và thao tác tạo nhanh thì khai báo ở cả hai. Các mục khác bổ sung dần.

## Test matrix
| AC | Rule | Test (tầng) | Phase | Kết quả |
| --- | --- | --- | --- | --- |
| AC-1 | — | Thủ công + ảnh chụp (UI) | 1 | chưa chạy |
| AC-2 | — | Thủ công + ảnh chụp 3 kích thước (UI) | 1 | chưa chạy |
| AC-3 | — | `header-search-match.test.mjs` "kho nhap" (unit) | 2 | chưa chạy |
| AC-4 | — | unit: "nhập hàng" → matchedKeyword | 2 | chưa chạy |
| AC-5 | — | unit: không dấu | 2 | chưa chạy |
| AC-6 | — | unit: thứ tự 4 hạng + nhóm Tạo nhanh sau | 2 | chưa chạy |
| AC-7 | — | unit: >7 kết quả không cắt; query rỗng giữ thứ tự | 2 | chưa chạy |
| AC-8 | — | unit: "zzz" → []; câu thông báo kiểm thủ công | 2 | chưa chạy |
| AC-9 | — | unit: mục không keywords; phím tắt kiểm thủ công | 2 | chưa chạy |

## Rủi ro & rollback
| Rủi ro | Tác động | Giảm thiểu | Rollback |
| --- | --- | --- | --- |
| Sửa vùng dùng chung `src/layouts/**` | Header mọi màn | Không đổi route/quyền/label; diff nhỏ, có unit test | Revert commit của phase |
| Từ khóa quá chung ("kho", "hôm nay") | Nhiều trang cùng khớp | Khớp qua từ khóa xếp sau khớp qua tên | Bỏ bớt từ khóa |
| Ô rộng hơn chèn breadcrumb ở 1025–1280px | Breadcrumb bị cắt sớm hơn | Kiểm ảnh 1024/1280; chỉnh `max-width` nếu cần | Trả lại `flex` cũ |
| Thứ tự CSS bundle khác giữa dev và build | Viền vẫn hiện ở build | Selector (0,3,0) không phụ thuộc thứ tự; kiểm cả `npm run build` + preview | — |

## Validation log
- [x] Khẳng định về code có `file:line`
- [x] Đổi contract ⇒ không đổi contract BE. Consumer `keywords`: chỉ `HeaderSearch.jsx`
- [x] Mỗi AC có test; mỗi phase có Exit = lệnh + kết quả mong đợi
- [x] 5 file + 1 test, 2 phase: không cần tách
- [x] Không dùng rule PENDING/OPEN
- [x] Tự review: không placeholder (trừ Jira/branch nằm ở Câu hỏi mở) · không mâu thuẫn · vừa 1 plan

## Progress log
### 2026-12-12 — Thiết kế (chờ review plan)
- Commit: chưa commit
- Verify: chưa chạy (chưa sửa code)
- Tiếp: trả lời Câu hỏi mở → user duyệt `approved` → Phase 1

### 2026-12-12 — Phase 1 + Phase 2 (chờ review)
- Commit: chưa commit (nhánh `fix/G94-621-FE-FIX-253-header-search` từ `origin/dev` 30dd8d36)
- Verify: `npm run verify` → exit 0 (lint, prettier, check-design ok, check-api 0 lỗi, build, toàn bộ test `ℹ fail 0`); `npm run test:menu` → 345/345 trước lần sửa cuối; `tests/menu/header-search-match.test.mjs` 11/11
- Kiểm thủ công (mock, PHT, localhost): focus không còn khung vuông; độ rộng ô cũ→mới: 1024px 164→212, 1280px 240→367, ≥1440px 240→480; "kho nhap" → Phiếu nhập, Lịch sử nhập/trừ, Phiếu nhập kho; "nhập hàng" → Phiếu nhập kèm `khớp "nhập hàng"`; "zzz" → câu gợi ý; 390px: kính lúp mở ô phủ header đúng
- Khác plan:
  - Bảng từ khóa map theo nhãn trên `dev` (khác nhánh lúc khảo sát): "Kiểm nhận hàng tươi", "Kế hoạch ngày/chủ đề/tổ", "Duyệt kế hoạch"; bỏ mục không có ("Kho thực phẩm", "Phiếu theo dõi sức khỏe"); bỏ từ khóa trùng tên trang ("kho", "dự trù", "kiểm thực", "hôm nay").
  - Thêm luật **khớp đầu chữ**: các từ trước phải trọn chữ, từ cuối (đang gõ) khớp đầu chữ. Lý do: ảnh chụp lần 1 "kho nhap" ra "Tài khoản phụ huynh" (kho ⊂ khoản qua từ khóa "đăng nhập").
  - Hạng 3 chỉ khi một từ khóa chứa nguyên cụm gõ; khớp rải rác (tên + nhóm/từ khóa) là hạng 4, giữ thứ tự menu, chỉ hiện `khớp "…"` khi có từ không thấy trong tên lẫn nhóm. Lý do: ảnh chụp lần 1 "Lịch sử nhập/trừ" (khớp "xuất kho") đứng trên "Phiếu nhập".
- Ghi chú: PHT không có "Điểm danh & báo ăn" trong menu nên gõ "vang" ra rỗng — đúng theo menu vai trò, không phải lỗi.
- Tiếp: Thắng review → commit/PR khi được phép
