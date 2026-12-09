---
title: Rà soát UI/UX toàn bộ web (mọi route × vai trò)
status: in-progress        # draft → approved (chỉ user duyệt) → in-progress → done | blocked | cancelled
owner: thangnd
jira: G94-597 / FE-FIX-229
branch: fix/G94-597-FE-FIX-229-ui-ux-audit
modules: []
rules: []
risk: medium         # chỉ đo + báo cáo; phần sửa đụng CSS chung nên tách đợt, mỗi đợt duyệt riêng
created: 2026-12-09
updated: 2026-12-09
---
# Rà soát UI/UX toàn bộ web (mọi route × vai trò)

## Context
User phát hiện tay 3 lỗi trên `dev.carenest.edu.vn` (chạy code nhánh `dev`) và hỏi "còn nhiều luồng khác thì sao":
1. Cột Thao tác lệch ở Tài khoản phụ huynh: tiêu đề căn giữa (`.table .cell--actions` — `src/styles/components.css:927`) nhưng nội dung bị `.pa-line--actions { justify-content: flex-end }` (`src/styles/modules/parent-accounts.css:276`) đẩy sang phải ⇒ nút "Kích hoạt tài khoản" và "…" không thẳng nhau.
2. Card "Yêu cầu đổi số điện thoại" dính sát card trên, cột Thao tác thiếu `cell--actions` (`origin/dev:src/components/account/PhoneChangeReview.jsx`, chèn ở `origin/dev:src/pages/children/ParentActivationPage.jsx:503`).
3. Nút Duyệt / Từ chối cùng màu trung tính (cùng file trên). Mẫu đã có ở `src/pages/children/ProfileChangeReviewPage.jsx:168` (Duyệt = primary + icon ✓).

Quy mô: `origin/dev:src/routes/AppRoutes.jsx` có ~194 khai báo `path=`, 5 vai demo ⇒ không rà tay hết được. Đợt 20/10 đã có cách đo DOM (`docs/knowledge/incidents/FE-BUG-261020-card-edge-and-table-overflow.md`) và script Playwright đo modal (`scripts/audit-modal-fit.mjs`) — tái dùng, mở rộng.

## Quyết định đã chốt
1. Phạm vi: **lỗi hiển thị + lỗi trải nghiệm** — user, 2026-12-09.
2. Cách làm: **máy đo trước (Playwright, mọi route × vai) + người xem ảnh và đi tay luồng chính** — user, 2026-12-09.
3. Rà trước, sửa sau: đợt đầu chỉ ra báo cáo; user chọn lỗi/đợt sửa rồi mới code — đề xuất của agent, user chọn cách có bước này.
4. Cột Thao tác căn giữa toàn bộ (khớp tiêu đề, khớp quy ước bảng "giá trị ngắn căn giữa") — user chốt 2026-12-09.
5. Nút duyệt: Duyệt = `primary` + icon ✓; Từ chối = `outline-danger` + icon ✕; nút đỏ đặc chỉ ở bước xác nhận trong hộp thoại — user chốt 2026-12-09; đổi luôn nút Từ chối ở Duyệt thay đổi hồ sơ cho đồng bộ.

## Làm rõ nghiệp vụ
- **Hiểu nghiệp vụ:** không đổi nghiệp vụ; chỉ cách hiển thị và trải nghiệm. Lỗi trải nghiệm nào chạm luật (bước thừa nhưng do BE yêu cầu) ⇒ ghi vào báo cáo, không sửa, hỏi user.
- **Ảnh hưởng:** mọi màn trên `dev`. Sửa CSS chung (`src/styles/*.css`, `src/components/ui/**` — `guard.sharedGlobs`) là điểm dừng cứng: in bản tác động trước khi sửa. Màn của thành viên khác (vd. `PhoneChangeReview.jsx`, commit ATPX48-69 29/11) ⇒ báo user trước khi sửa.

### Câu hỏi mở
- [x] 0. Bề mặt rà: chỉ trang trong menu, hay thêm trang chi tiết + tab + hộp thoại mở được bằng nút xem/thêm/sửa (không bấm nút gửi/xóa/duyệt)?
- [x] 1. Cột Thao tác có nội dung lẫn lộn (nút chữ / "…"): căn giữa tất cả (đề xuất) hay chia ô cố định?
- [x] 2. Đồng ý quy ước màu Duyệt/Từ chối ở Quyết định 5, và đổi luôn nút Từ chối ở Duyệt thay đổi hồ sơ cho đồng bộ?

| Câu hỏi | Trả lời | Ai | Ngày | Rule/doc đã cập nhật |
| --- | --- | --- | --- | --- |
| 0. Bề mặt rà | (b) menu + trang chi tiết dòng đầu + tab + hộp thoại Xem/Thêm/Sửa/In (không bấm Lưu/Gửi/Xóa/Duyệt) | user | 2026-12-09 | plan này |
| 1. Cột Thao tác | Căn giữa tất cả | user | 2026-12-09 | plan này |
| 2. Màu nút | Đồng ý; đổi cả màn Duyệt thay đổi hồ sơ | user | 2026-12-09 | plan này |

## Acceptance criteria
- **AC-1:** Given code `origin/dev` chạy chế độ mock, When chạy script rà, Then mọi route trong menu của từng vai, trang chi tiết mở từ dòng đầu mỗi danh sách, từng tab và hộp thoại mở bằng nút Xem/Thêm/Sửa/In (HT, PHT, Tổ trưởng, GV, Bếp) được mở ở 1440×900 và 1366×768, có ảnh toàn trang và kết quả đo; route không mở được (lỗi, trắng, 403 bất thường) cũng ghi vào báo cáo.
- **AC-2:** Script bắt lại được 3 lỗi user đã thấy (Context 1–3) — dùng làm mẫu chứng minh luật đo đúng.
- **AC-3:** Báo cáo gom lỗi theo **nguyên nhân gốc** (một chỗ CSS chung gây nhiều màn tính là 1 mục, liệt kê các màn bị), mỗi mục có: mức (Chặn / Nặng / Nhẹ), loại, route + vai, ảnh, file nghi là gốc, đề xuất sửa.
- **AC-4:** Lỗi trải nghiệm có mục riêng, mỗi mục nói rõ người dùng gặp gì ở bước nào, theo ngôn ngữ người dùng không chuyên.
- **AC-5:** Sau mỗi đợt sửa, chạy lại script ⇒ lỗi đã sửa không còn, không phát sinh lỗi mới ở màn khác.

## Quyết định của agent (người làm tự chốt, user xem lại được)
- **Vai:** dùng đúng danh sách "Tài khoản demo" ở `/login` (mỗi vai 1 tài khoản). Có PHT thứ hai thuộc điểm trường khác thì đo thêm PHT đó, vì cột/dữ liệu đổi theo điểm trường.
- **Dữ liệu mock:** không sửa seed mock (mock repo là BE giả, thuộc code sản phẩm). Trạng thái cần cho lỗi mẫu (yêu cầu đổi số chờ duyệt, phụ huynh chưa kích hoạt) kiểm có sẵn trước; thiếu trạng thái nào (vd. danh sách rỗng cho L8) thì ghi "chưa phủ" trong báo cáo, không tự dựng.
- **Môi trường:** worktree cài theo lockfile của `dev` (`npm ci`); script nạp `@playwright/test` theo bản trong worktree đó. Script và phần sửa đều vào nhánh tạo từ `dev`.
- **Đối chiếu khi chạy lại (AC-5):** mỗi lỗi có dấu vân tay `luật + route + vai + selector ổn định` (không dùng id/giờ mock). Kết quả lần đầu lưu JSON làm mốc trong thư mục tạm, không commit; lỗi mới = vân tay chưa có trong mốc.
- **L7:** danh sách chữ nút tự rút từ code (`grep` các nút Duyệt/Từ chối/Xóa/Khóa/Hủy...), không có danh sách chuẩn sẵn.

## Luật đo tự động (máy)
| Mã | Luật | Ngưỡng / cách đo |
| --- | --- | --- |
| L1 | Cột Thao tác: tiêu đề và nội dung căn khác nhau; hoặc tâm nút giữa các dòng lệch nhau | so `text-align` th với vị trí tâm khối nút trong td; độ lệch tâm giữa các dòng > 4px |
| L2 | Tiêu đề cột và ô căn khác nhau (mọi cột) | th căn giữa còn td căn trái hoặc ngược lại |
| L3 | Hai card/section liền nhau không có khoảng cách | khoảng dọc giữa hai `.card` anh em < 16px |
| L4 | Nội dung chạm mép card | phần tử lá cách mép `.card` < 8px (bỏ qua hàng full-bleed đúng thiết kế) |
| L5 | Tràn | `.table-wrap` / `.modal__body` scrollWidth > clientWidth; trang tràn ngang; chip/nút tràn ô |
| L6 | Bảng `.table--grid` thiếu viền ô | ô thiếu 1 trong 4 viền |
| L7 | Nút hành động thiếu màu/icon theo nghĩa | chữ Duyệt/Phê duyệt/Xác nhận không `primary`/`success`; chữ Từ chối/Xóa/Khóa/Hủy không `danger`/`outline-danger`; nút có chữ thiếu icon so với nút cùng nhóm |
| L8 | Trống bằng chữ trơn | vùng dữ liệu rỗng hiển thị `<p>`/`.muted` thay vì `EmptyState` |
| L9 | Chữ ngắn bẻ dòng | ô ≤40 ký tự xuống ≥3 dòng; ngày/số/trạng thái bị căn phải hoặc trái |
| L10 | Lỗi console / request lỗi khi mở trang | `console.error`, response ≥500 |

Báo dư đã biết (ô `rowSpan`, hàng `.notif-item` full-bleed) ghi vào danh sách bỏ qua trong script, không để lẫn vào báo cáo.

## Rà trải nghiệm (người xem)
- Xem ảnh từng màn × vai: câu chữ khó hiểu / thuật ngữ kỹ thuật, nút mơ hồ, thông tin quan trọng bị chìm, trạng thái DRAFT/chờ duyệt không rõ.
- Đi tay luồng chính theo vai: tiếp nhận trẻ → xếp lớp → kích hoạt tài khoản; điểm danh + suất ăn; thực đơn → đặt hàng → nhập kho; kế hoạch giáo dục gửi duyệt → duyệt/trả; đánh giá trẻ; thông báo; các hàng chờ duyệt. Ghi: bước thừa, bấm xong không có phản hồi, thao tác phá hủy không hỏi lại, nút bị khóa không nói lý do, mất dữ liệu khi lỗi.

## Key decisions
| Quyết định | Chọn | Phương án khác | Vì sao |
| --- | --- | --- | --- |
| Cách rà | Script Playwright + xem ảnh + đi tay | Đi tay hết; chia nhiều agent song song | 194 route × 5 vai không rà tay đủ; chạy lại được sau khi sửa; một người chấm nên báo cáo đồng đều |
| Môi trường | Worktree tách riêng (detached) ở `origin/dev`, `npm run dev` chế độ mock | Đo trực tiếp `dev.carenest.edu.vn` | Không đụng nhánh đang làm; mock có tài khoản demo đủ 5 vai; không nhập mật khẩu thật lên site |
| Nơi để script | `scripts/audit-ui-layout.mjs` trong nhánh sửa (cạnh `audit-modal-fit.mjs`) | file tạm ngoài repo | Đợt sửa sau cần chạy lại để kiểm (AC-5) |
| Thứ tự sửa | Theo nguyên nhân gốc: CSS chung trước, rồi từng màn | Theo từng màn | Một chỗ chung sửa nhiều màn một lần, ít sửa lặp |

## Phases
### Phase 1 — Dựng script đo + chạy rà (không sửa giao diện)
- Files: tạo worktree detached `origin/dev` ở thư mục tạm; C `scripts/audit-ui-layout.mjs` (viết trong worktree, đưa vào nhánh sửa khi có Jira); ảnh + JSON kết quả ở thư mục tạm (không commit).
- Steps: 1. `npm ci` + `npm run dev` trong worktree. 2. Lấy danh sách route từ menu từng vai (đọc DOM sidebar sau đăng nhập, không chép tay). 3. Viết luật L1–L10, thử trên 3 lỗi mẫu (AC-2). 4. Chạy toàn bộ, 2 cỡ màn.
- Exit: script chạy hết, có số route đã mở/lỗi mỗi vai; 3 lỗi mẫu có trong kết quả.
- **Dừng, báo số liệu ngắn.**

### Phase 2 — Xem ảnh, đi tay luồng, viết báo cáo
- Files: C `docs/quality/reports/2026-12-xx-ui-ux-full-audit.md` (ảnh minh họa chọn lọc, không dữ liệu trẻ thật — mock).
- Steps: 1. Lọc báo dư. 2. Gom theo nguyên nhân gốc. 3. Xem ảnh + đi tay luồng (mục "Rà trải nghiệm"). 4. Xếp mức, đề xuất đợt sửa.
- Exit: báo cáo đạt AC-3, AC-4.
- **Dừng chờ user chọn lỗi/đợt sửa.**

### Phase 3+ — Sửa theo đợt user chọn (plan con hoặc cập nhật plan này)
- Điều kiện: user cho mã Jira ⇒ tạo nhánh `fix/<mã-jira>-FE-FIX-xx-ui-ux-audit` từ `dev` (chưa có — hỏi trước Phase 3).
- Mỗi đợt: bản tác động nếu đụng `sharedGlobs` hoặc màn của người khác → sửa → `node scripts/verify.mjs` → chạy lại script (AC-5) → chụp trước/sau → dừng review.

## Test matrix
| AC | Rule | Test (tầng) | Phase | Kết quả |
| --- | --- | --- | --- | --- |
| AC-1 | — | `node scripts/audit-ui-layout.mjs` (e2e đo DOM) | 1 | |
| AC-2 | — | kết quả script chứa 3 lỗi mẫu | 1 | |
| AC-3, AC-4 | — | đọc báo cáo | 2 | |
| AC-5 | — | chạy lại script + `node scripts/verify.mjs` | 3+ | |

## Rủi ro & rollback
| Rủi ro | Tác động | Giảm thiểu | Rollback |
| --- | --- | --- | --- |
| Báo dư nhiều, báo cáo loãng | User mất thời gian lọc | Thử luật trên lỗi mẫu trước; danh sách bỏ qua; gom theo gốc | Hạ ngưỡng / bỏ luật nhiễu |
| Mock khác dữ liệu thật trên dev site | Sót lỗi chỉ có ở dữ liệu thật (tên dài, nhiều dòng) | Ghi rõ giới hạn trong báo cáo; user có thể đối chiếu vài màn trên site | — |
| Sửa CSS chung làm vỡ màn khác | Lỗi lan | Bản tác động + chạy lại script toàn bộ sau mỗi đợt | `git revert` đợt đó |
| Màn đang có người khác sửa trên `dev` | Xung đột | Báo user trước khi sửa màn của người khác | — |

## Validation log
- [x] Khẳng định về code có `file:line`
- [x] Đổi contract ⇒ không đổi contract BE
- [x] Mỗi AC có cách kiểm; mỗi phase có Exit
- [x] >3 phase ⇒ phần sửa (Phase 3+) để đợt riêng sau báo cáo
- [x] Không dùng rule PENDING/OPEN
- [x] Tự review: câu hỏi mở đã trả lời; mã Jira dời sang điều kiện Phase 3

## Progress log
### 2026-12-09 — Plan duyệt, bắt đầu Phase 1
- User trả lời câu 0 (b), 1 (căn giữa), 2 (đồng ý). Mã Jira hỏi trước Phase 3.
- Commit: chưa commit

### 2026-12-09 — Phase 1 (chờ review)
- Nhánh `fix/G94-597-FE-FIX-229-ui-ux-audit` (từ `origin/dev` 14d12b01), worktree `../CareNest_FE-ui-ux-audit`, `node_modules` liên kết tới repo chính (cùng package.json).
- Script `scripts/audit-ui-layout.mjs` bắt lại lỗi mẫu 1 (L1 lệch 71px) và 2 (L3 0px, L4, L1 tiêu đề). Lỗi mẫu 3 (màu nút): mock không có yêu cầu đổi số / sửa hồ sơ chờ duyệt ⇒ chưa phủ trên màn đó.
- Chạy toàn bộ: 518 trạng thái, 250 phát hiện thô (L10 60, L9 51, L6 41, L7 34, L5 27, L4 15, L3 10, L1 6, L2 6). HT 65 trang, PHT 59, Tổ trưởng 29, GV 27, Bếp 2.
- Chưa lọc báo dư (nghi L6 viền cạnh ngoài, L7 nút Hủy/Đóng thiếu icon). Verify: chưa chạy `node scripts/verify.mjs` (chưa sửa code sản phẩm).
- Tiếp: Phase 2 — lọc, xem ảnh, đi tay luồng, viết báo cáo.

### 2026-12-09 — Phase 2 (chờ user chọn đợt sửa)
- Script sửa: chờ nội dung đứng yên + hết hiệu ứng chuyển trang (lần 1 đo cả trang tải dở); L6 chỉ xét cạnh giữa hai ô; L7 icon chỉ so trong ô bảng; thêm L11 cột Thao tác trống. Chạy lại: 539 trạng thái.
- Báo cáo: `docs/quality/reports/2026-12-09-ui-ux-full-audit.md` (~45 lỗi thật: Nặng 6 nhóm, Nhẹ 5, Trải nghiệm 8). Ảnh ngoài repo: `../_uat-261209-ui-audit/`.
- Chưa phủ: Kế hoạch giáo dục (mock cần máy chủ), bảng duyệt khi có yêu cầu chờ.
- Commit: chưa commit. Verify: chưa sửa code sản phẩm.

### 2026-12-09 — Phase 3 Đợt 1 (chờ review)
- N1 cột Thao tác Tài khoản phụ huynh căn giữa; N2 card đổi số: `card__header/__body`, `mt-16`, cột Thao tác `cell--actions`, Duyệt `primary`+✓ / Từ chối `outline-danger`+✕ (cả Duyệt thay đổi hồ sơ); N3 ẩn cột Thao tác trống (Mở lại điểm danh, Mở lại đánh giá, Tổng quan đánh giá lớp, Đề xuất khen thưởng, Điểm trường khi không có quyền quản lý); K1/K2 căn giữa ngày/hạn/cập nhật ~10 màn + 2 tiêu đề lệch; T2 bỏ "Lớp Lớp" (`transferredHistory.js`, thêm test).
- Không sửa: bản in (Mẫu 5, phiếu đặt hàng, biểu mẫu 3 bước) — giữ theo mẫu in; "Nội dung" ở Chờ duyệt là báo nhầm.
- Kiểm: eslint + prettier các file đổi (sạch); `npm run test:hardening|children|assessment|dashboard|kitchen` pass 208/478/22/105/260, fail 0; `vite build` OK; chạy lại script trên 10 màn đã sửa: hết L1/L3/L7/L11 và lệch căn đã báo; đo tay: lệch tâm cột Thao tác 0px, card đổi số cách 16px.
- Chưa chạy `node scripts/verify.mjs` (theo quy trình trực tiếp 07/11: kiểm bằng lệnh gốc). Commit: chưa commit.

### 2026-12-09 — Đợt 2 · T1 (chờ review)
- User chốt: Tổ trưởng không xem "Tổng quan đánh giá lớp" (chỉ HT, PHT). Bỏ khỏi menu Tổ trưởng (`menuConfig.js`) và route (`AppRoutes.jsx`); cập nhật `tests/menu/sidebar-daily-order.test.mjs`.
- Kiểm: eslint sạch; test menu 329, hardening 208, auth 132, assessment 22, dashboard 105 pass, fail 0; vite build OK. Commit: chưa.
- Chờ: mục 2b, 3, 4, 5 của Đợt 2.

### 2026-12-09 — Đợt 2 · 2b/3/4/5 (chờ review)
- Sổ suất ăn: nút "Trả lại" viền đỏ chữ ngắn (câu đủ ở tooltip + aria-label); "Xác nhận tất cả" dùng `Button disabledReason` (lý do hiện thấy được).
- Xếp loại nhóm lớp: "Chưa có thay đổi để lưu" cạnh nút Lưu mờ; In + Xuất Excel gom nhóm không rơi lẻ; chuyển sang `Button`.
- Thêm thực đơn mẫu: khối chọn nhóm tuổi dùng `EmptyState` + cách card trên 16px. Thanh bước (`.stepper-card`) cách card dưới 16px (Tiếp nhận trẻ, Tạo năm học).
- Console: radio Xếp lớp `readOnly`; bảng Quy tắc thông báo `rowKey="type"` — kiểm lại bằng Playwright: hết cảnh báo.
- Kiểm: eslint sạch; test hardening 208, children 480, assessment 22, menu 329, dashboard 105, kitchen 260 pass, fail 0; vite build OK; đo lại 4 màn: hết L3/L4/L7 (còn 1 báo nhầm L4 "Ghi chú" trong details đóng). Commit: chưa.

### 2026-12-09 — Đợt 3 · A, C (chờ review); B dừng hỏi
- A: class chung `.table--sticky-first` (+ `.table--sticky-2` dính STT + tên) cho bảng bản chất rộng: Xếp loại nhóm lớp, sửa phiếu nhập kho, Tổng hợp cân đo, nguyên liệu món ăn, Đánh giá hằng ngày. `table--wrap-head` cho Chờ duyệt, Đơn xin nghỉ, phiếu khám lớp, Định mức dinh dưỡng; nút thao tác phiếu khám được xếp chồng khi chật. Đo lại: Chờ duyệt, Đơn xin nghỉ, phiếu khám lớp hết tràn; bảng rộng cuộn trong khung, cột tên dính (ảnh đã xem).
- C: chữ tắt Tổng hợp cân đo có chú thích khi rê chuột (`<abbr>`) + dòng giải thích dưới bảng; "Chưa ĐD" → "Chưa điểm danh" (Sổ suất ăn, Tổng hợp điểm danh).
- B: danh sách điểm danh vừa màn hình do NhữĐìnhCần chủ ý làm (G94-179, 29/11: "nút Lưu đứng yên") — B1 đảo quyết định này ⇒ dừng, hỏi user.
- Kiểm: eslint sạch; test hardening 208, children 480, health 148, assessment 22, menu 329, dashboard 105, kitchen 260 pass, fail 0; vite build OK. Commit: chưa.
- B (user chọn phương án 3): giữ khung vừa màn hình của G94-179, thêm chiều cao tối thiểu `--space-16 × 9.5` cho khung điểm danh (cả màn cao và màn thấp); trang dùng min-height để dài ra khi cần. Đo 1440×900: danh sách 251px → 615px (thấy đủ 6 trẻ). Hệ quả: ở 1440×900 nút Lưu sức khỏe không còn trong khung nhìn đầu, phải cuộn trang. Cần báo NhữĐìnhCần.
