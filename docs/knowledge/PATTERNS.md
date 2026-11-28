# Patterns & Lessons — CareNest_FE

Bài học tổng quát, mỗi pattern có nguồn. Pattern lấy từ thiết kế chỉ là 1 dòng trỏ tới nguồn; chi tiết đọc ở nguồn. Pattern rút ra từ incident thật thì ghi đủ: bối cảnh / quy tắc / ví dụ sai / nguồn. Pattern phía BE: `BE:docs/knowledge/PATTERNS.md`.

| ID | Quy tắc (1 dòng) | Nguồn |
| --- | --- | --- |
| FP-NO-CLIENT-RECOMPUTE | Số suất, định lượng, trend, tổng hợp báo cáo, trạng thái duyệt hiển thị đúng giá trị BE trả; client chỉ format (sai: đếm trẻ "có mặt" rồi hiển thị như số suất) | BE ADR-0005, PAT-STALE-DERIVED |
| FP-UI-HIDE-IS-NOT-AUTHZ | Ẩn nút/menu theo permission BE chỉ là UX; màn hình vẫn xử lý 403/404; không lọc dữ liệu theo scope ở client | BE `CROSS_REPO_MAP.md`, ADR-0003 |
| FP-REFETCH-AFTER-MUTATION | Sau lưu/xác nhận/duyệt ⇒ invalidate và lấy lại từ BE, không tự sửa cache số liệu dẫn xuất | `.claude/rules/state.md` |
| FP-AI-DRAFT-UI | Nội dung AI hiển thị nhãn DRAFT, có bước duyệt theo quyền; màn hình dùng được khi AI trả 503/504 | BE ADR-0008, PAT-AI-DRAFT |
| FP-NO-PARSE-DESC | Phân nhánh theo HTTP status; `desc` chỉ để hiển thị; cần phân biệt hơn ⇒ đề xuất BE thêm mã | `BE:docs/contracts/ERROR_CONTRACT.md`, FE-KI-002 |
| FP-AI-CONTEXT-MATCHES-SOURCE | Lớp AI context phải mô tả source thật: glob `paths:` của rule khớp đuôi file thật (sai: `*.ts` trong repo JSX ⇒ rule không bao giờ nạp, E7 nay là lỗi); scaffold xong ⇒ bỏ "chưa có source"/skeleton ngay; luật design/ranh giới module phải có cổng tự động (lint, `check-design`), không chỉ nằm trong doc | plan `docs/plans/active/2026-10-20-ai-context-design-sync.md` |

## FP-MOCK-READY-IDEMPOTENT — `ready()`/`ensure*` của mock repo phải bất biến

- Bối cảnh: `writeDb` phát `DB_CHANGED_EVENT`; mọi `useAsync` trên trang tải lại im lặng và gọi lại hàm đọc của mock repo.
- Quy tắc: hàm đọc chỉ gọi `writeDb` khi điều kiện kiểm tra đúng bằng điều kiện mà mutator sẽ xử lý (dùng chung một hàm điều kiện); gọi lần hai thì không ghi.
- Ví dụ sai: `ready()` kiểm "còn đơn báo nghỉ chưa có điểm danh" nhưng `ensureLeaveDemo` bỏ qua thứ Bảy ⇒ mỗi lần đọc đều ghi ⇒ tab treo.
- Nguồn: FE-BUG-261024-attendance-ready-write-loop

## Format pattern từ incident

```markdown
## FP-<SLUG> — <tên>
- Bối cảnh / Quy tắc / Ví dụ sai
- Nguồn: FE-BUG-YYMMDD-slug | FE-CASE-...
```

## FP-TEST-WEEK-RELATIVE — Test thực đơn không dùng tuần cố định

- Bối cảnh: seed thực đơn sinh tuần trước / tuần này / tuần sau theo ngày chạy (`buildRecentWeeklyMenus`), nên tuần cố định trong test sẽ trùng khi lịch trôi tới.
- Quy tắc: test tạo thực đơn tuần lấy tuần theo hôm nay, cách ít nhất 2 tuần (`addDays(schoolWeekStart(todayInput()), 7 * n)`), hoặc cố định clock của test.
- Ví dụ sai: `const WEEK = '2026-11-23'` ⇒ ngày 14/11 fail "Nhóm tuổi này đã có thực đơn tuần TT-20261123-MGN".
- Nguồn: FE-CASE-261027-ai-week-seed-date, FE-BUG-261024-menu-ai-week-verification

## FP-LAYOUT-OBSERVER-FEEDBACK — Đo cỡ rồi ghi cỡ không được tự kích lại chính nó

- Bối cảnh: ResizeObserver/MutationObserver đo một phần tử rồi ghi kích thước/tỉ lệ vào DOM. Nếu lần ghi làm đổi chính số đo (thanh cuộn của vùng cha bật/tắt, xuống hàng, đổi chiều cao) thì observer gọi lại mãi ⇒ màn nháy liên tục, chỉ lộ ở một khe cỡ cửa sổ.
- Quy tắc: (1) đầu vào của hàm đo không phụ thuộc đầu ra — vùng cuộn bao ngoài `scrollbar-gutter: stable`, chiều cao cố định, hoặc có độ trễ; (2) chỉ ghi DOM/setState khi giá trị thật sự đổi; (3) logic đo tách ra file JS thuần và có test mô phỏng vòng phản hồi (mẫu: `tests/hardening/print-paper-fit.test.mjs`); (4) kiểm tay ở ≥2 cỡ cửa sổ với browser pane đang hiển thị — pane ẩn không chạy observer.
- Ví dụ sai: `PrintPaperFit` cũ thu tờ theo `frame.clientWidth` trong thân modal `overflow-y: auto`.
- Nguồn: FE-BUG-261128-print-preview-scrollbar-loop

## FP-TEST-FIXTURE-BE-SHAPE — Test dùng shape BE thật, không chỉ shape mock

- Bối cảnh: mock repo tự đặt khóa/shape thuận tiện (M3 và M5 cùng khóa `bữa:món`), test viết theo mock nên pass; BE thật khóa khác (`bữa:khối:món` và `sample:<id>`) ⇒ chức năng hỏng chỉ trên môi trường thật.
- Quy tắc: hàm ghép/đối chiếu dữ liệu giữa hai nguồn BE phải có ít nhất một test dùng fixture chép từ code BE (dẫn class BE ở comment); không ghép theo `key`/id trừ khi contract BE nói hai bên cùng khóa.
- Ví dụ sai: `inspectionRows` M3 gộp ghép theo `row.key` ⇒ cột lưu mẫu luôn trống khi nối BE.
- Nguồn: FE-BUG-261128-combined-sample-key-mismatch

## FP-NO-SILENT-ACTION — Nút người dùng bấm không được thất bại im lặng

- Bối cảnh: thao tác (In, Ký, Lưu và rời) tự lưu ngầm trước; lưu ngầm bị chặn vì ô nhập sai thì trả `false` không báo gì ⇒ nút như không chạy.
- Quy tắc: mọi nhánh `return false`/bỏ ngang của thao tác người dùng bấm phải có phản hồi thấy được (toast, lỗi tại ô, hộp xác nhận); chỉ tác vụ nền (tự lưu theo giờ) mới được im lặng.
- Ví dụ sai: `saveTab(key, { quiet: true })` trước In/Ký ở Kiểm thực ba bước.
- Nguồn: FE-BUG-261128-inspection-silent-save
