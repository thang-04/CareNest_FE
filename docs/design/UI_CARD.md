# Thẻ UI — đọc file này trước khi viết hoặc sửa giao diện Web

Bản rút gọn của `DESIGN.md` cho người và AI agent. Đủ cho việc dựng/sửa màn thông thường; chỉ mở `DESIGN.md` khi cần chi tiết (token §3, danh mục đầy đủ §6.3, công thức màn §8, trạng thái §9, thuật ngữ §10).
Xem trực tiếp mọi component: chạy dev rồi mở `/ui-kit` (mục `#primitives` là khung màn chuẩn).

## 1. Dùng component nào

Màn mới và màn đang sửa **bắt buộc** dùng bảng này; không viết tay `<button>`, `<table>`, `<input>`, `<select>`, `<textarea>` trong `src/pages/**` và `src/components/<module>/**` (`check-design` chặn file mới và file tăng vi phạm).
Import từ `@/components` trừ khi cột "Từ" ghi khác.

| Cần | Dùng | Từ |
| --- | --- | --- |
| Khung màn danh sách (đầu trang + thẻ + lọc + bảng) | `ListPage` | `@/components` |
| Thanh nút header không xuống dòng | `ResponsiveToolbar` (EDU-92: thiếu chiều rộng → menu ba gạch, giữ control gốc) | `@/components` |
| Thanh thao tác ghim sát dưới header, trước thẻ lọc/tab | `PageToolbar` — `leading` chứa Quay lại bên trái, summary cạnh đó, children là nút chi tiết/gửi bên phải; dùng ResponsiveToolbar, thiếu chỗ thu menu ba gạch. Trang dùng `.page--toolbar` bỏ khoảng trống đầu trang/tiêu đề ẩn | `@/components` |
| Đầu trang (breadcrumb, tiêu đề, nút) | `PageHeader` | `@/components` |
| Bảng danh sách có đang tải / trống / lỗi / phân trang; nhóm dòng (`groupBy`), gộp ô dọc (cột `rowSpan`) | `DataTable` | `@/components` |
| Nút (kể cả nút đang gửi); nút chỉ icon `variant="icon"` (`.icon-btn`), nút dạng chữ `variant="link"` (`.link-btn`) | `Button` — `variant`, `size`, `icon`, `loading` | `@/components` |
| Ô nhập có nhãn + lỗi | `TextField`, `SelectField`, `TextAreaField`; ô đặc biệt bọc `FormField` | `@/components` |
| Ô số có phần thập phân (kg, %, hệ số) | `DecimalField` — `onChange(value)` nhận chuỗi số dấu chấm. Không dùng `type="number"` cho số lẻ: Chrome tiếng Anh nhận `3,5` thành 35 | `@/components` |
| Ô tích (nhãn bọc ngoài do nơi dùng đặt) | `Checkbox` | `@/components` |
| Ngày, tuần, học kỳ, mật khẩu | `DateInput`, `WeekPicker`, `SemesterSelect`, `PasswordInput` | `@/components/form/…` |
| Chọn có tìm kiếm | `SearchSelect` | `@/components` |
| Ô tìm trong thanh lọc | `SearchSubmit` | `@/components/ui/SearchSubmit` |
| Bộ lọc đồng bộ URL + chip đang lọc | `useFilterParams` + `FilterChips` | `@/hooks/useFilterParams`, `@/components/ui/FilterChips` |
| Chọn điểm trường | `CampusFilter` | `@/components/ui/CampusFilter` |
| Tab | `Tabs` | `@/components/ui/Tabs` |
| Modal / form trong modal | `Modal` | `@/components` |
| Hộp xác nhận (xóa, gửi, duyệt) | `ConfirmationModal` (tự khóa nút khi đang chạy) | `@/components` |
| Đang tải / trống / lỗi ngoài bảng | `LoadingState`, `EmptyState` (chỗ hẹp: `size="sm"`), `ErrorState` (tự xử lý 401/403/404) | `@/components` |
| Dòng thông báo (chuông, trang Thông báo) | `NotificationItem`, `NotificationSkeleton` | `@/components/ui/NotificationItem` |
| Hiển thị HTML có định dạng từ BE, fallback chữ thường | `RichBody` (lọc HTML trước khi hiển thị) | `@/components` |
| Che màn khi đang gửi | `SubmitOverlay` | `@/components` |
| Thông báo kết quả | `useToast()` — lỗi: `toast.error(err, 'Tiêu đề')` | `@/contexts/ToastContext` |
| Nhãn trạng thái | `createStatusBadge` (mỗi feature một bảng map) | `@/components` |
| Thao tác trên dòng | `RowActions`, `RowMenu` | `@/components` |
| Hàng bảng bấm được | `clickableRowProps` (hoặc `onRowClick` của `DataTable`) | `@/utils/clickableRow` |
| Thẻ số liệu | `StatCard` | `@/components` |
| Xuất Excel (luôn có bước xem trước) | `exportWithPreview`, `exportWithPreviewWorkbook` | `@/components/ui/ExportPreview` |
| Nhập / tải tệp Excel (tệp mẫu → chọn tệp → xem trước hợp lệ/lỗi → xác nhận) | `ImportDialog` | `@/components/upload/ImportDialog` |
| Icon | chỉ qua `@/components/ui/icons` | — |
| Nhãn lặp lại (Lưu, Hủy, Đóng, Đang lưu…) | `LABELS` | `@/components` |
| Màn chỉ xem (nhãn "Chỉ xem" ở đầu trang) | `PageHeader`/`ListPage` `readOnly`; trạng thái + lý do từ `AreaGate`: `usePageReadOnly()` | `@/components`, `@/contexts/PageReadOnlyContext` |
| Nút khóa có lý do (thiếu quyền, chưa đến giờ, quá hạn, đã khóa) | `Button disabledReason="…"` (không dùng `disabled` cho trường hợp này) | `@/components` |
| Dòng lý do dưới tên mục (chưa đến giờ / quá hạn / đã khóa) | `LockNote kind="notYet" \| "overdue" \| "locked"` | `@/components` |
| Bóng chữ giải thích (hover, focus, chạm) | `Tooltip content` | `@/components` |

Thiếu component ⇒ thêm vào `src/components/ui` (vùng dùng chung: in bản tác động trước, AGENTS.md › Chế độ làm việc) và thêm vào `/ui-kit`; không dựng bản riêng trong module. Màn mẫu: `src/pages/kitchen/SupplierListPage.jsx`.

## 2. Luật cứng

1. Màu, cỡ chữ, khoảng cách, bo góc, bóng, `z-index` chỉ qua `var(--token)` semantic trong `src/styles/tokens.css`. Không mã hex, không px cứng, không token nguyên thủy (`--blue-700`).
2. `style={{}}` chỉ cho giá trị động (chiều rộng %, màu từ dữ liệu). Khoảng cách/chữ dùng class tiện ích (`.mt-16`, `.text-sm`, `.fw-600`).
3. CSS module (`src/styles/modules/<module>.css`) chỉ chứa class có tiền tố của module; **không** viết lại `.btn`, `.card`, `.table`, `.modal`, `.tabs`, `.filter-bar`, `.page__head`. Cần biến thể ⇒ thêm vào phần chung.
4. Không import CSS của module khác. Class nhiều module cần ⇒ chuyển vào `src/styles/components.css`.
5. Mỗi vùng thao tác (đầu trang, chân modal, thanh lọc) một nút chính (`variant="primary"`). Chữ trên nút là động từ.
6. Màn tải dữ liệu đủ: đang tải, trống, lỗi, 403, 404. Thao tác ghi: khóa nút khi đang gửi (`loading`), giữ dữ liệu người dùng khi lỗi, hiện lỗi field BE trả về.
7. Hành động không hoàn tác được có `ConfirmationModal`.
8. Phần tử bấm được là `Button`/`a`; không `onClick` trên `div/tr/td` (hàng bảng dùng `clickableRowProps`). Nút chỉ có icon có `aria-label`.
9. Không cuộn ngang trang ở 360–1440px: bảng nằm trong `.table-wrap` (`DataTable` đã có).
10. Không tự tính nghiệp vụ ở UI (số suất, tổng hợp, trạng thái); hiển thị giá trị BE trả. Ẩn nút theo quyền chỉ là UX.
11. Màu trạng thái luôn kèm chữ. Không tô màu đánh giá số đo sức khỏe khi BE không trả nhãn.
12. Không dữ liệu/ảnh trẻ thật trong mock, test, ảnh chụp.
13. Hàm ngày/số dùng `src/utils/format.js`; thiếu thì thêm một lần ở đó, không viết lại trong module.
14. **Vị trí nút Lưu theo loại màn** (user chốt 12/11/2026, `DESIGN.md` §6.3): form ngắn → hàng `.page-actions` cuối form; nội dung dài (giáo án, hồ sơ nhiều khối, > ~1,5 màn hình) → **cả** đầu trang (`.page__head > .page__actions`) **và** cuối trang, cùng nhãn, cùng handler (gán JSX nút vào một biến rồi đặt hai chỗ); bảng/lưới nhập → đầu màn; nhiều bước → cuối bước; modal → chân modal. Không thanh nút nổi dính đáy (`.page-actions--sticky` chỉ Phiếu khám).
15. **Danh sách:** bấm dòng mở chi tiết (`clickableRowProps`), không icon/nút "Xem"; cột thao tác tiêu đề "Thao tác"; cột đầu "STT"; một cột một thông tin; thanh lọc nằm cùng thẻ với bảng. Mỗi luồng giữ ô lọc nghiệp vụ riêng; nút "Đặt lại bộ lọc" không bắt buộc.
16. **Đầu trang:** tên trang + đường dẫn tự lên thanh trên qua `Breadcrumb` — không vẽ thêm đường dẫn hay lặp tên trang trong thân; không thêm nút "Tạo nhanh" lên thanh trên.
17. Trống ⇒ `EmptyState` (hình + tiêu đề + mô tả), không `<p className="muted">` hay `<td colSpan>` chữ trơn. Nhãn trạng thái vòng đời (nháp/chờ duyệt/đã duyệt) ⇒ `createStatusBadge`; nhãn riêng khác được giữ.

18. **Chỉ xem và nút khóa** (`DESIGN.md` §9, xem `/ui-kit#locks`):
    - Thiếu quyền ghi cả màn ⇒ `readOnly` ở đầu trang; nút chính khóa bằng `disabledReason`; nút trên từng dòng ẩn.
    - Có quyền nhưng sai thời điểm/trạng thái ⇒ `LockNote` dưới tên mục + nút giữ tên, khóa bằng `disabledReason`.
    - Hành động không áp dụng cho mục ⇒ ẩn.
    - `disabled` chỉ dùng khi đang gửi hoặc form chưa đủ dữ liệu.
    - Giờ, hạn, lý do lấy từ dữ liệu BE (`can*`, mốc giờ), không tự tính.
    - Màn có đầu trang viết tay (không dùng `PageHeader`) gọi `usePageReadOnly()` và tự đặt `<ReadOnlyTag />`; chưa làm thì `AreaGate` hiện dải chữ dự phòng.
19. **Cỡ hộp theo nội dung** (user chốt 09/12/2026; hộp quá bé hay quá to, nội dung bị phóng đều là lỗi):

    | Nội dung | `Modal size` |
    | --- | --- |
    | Xác nhận, 1–2 câu chữ | `ConfirmationModal` / `sm` |
    | Form ≤8 ô | `md` (560px, một cột) |
    | Form >8 ô, chi tiết nhiều khối | `lg` (860px, `form-grid` 2 cột) |
    | Bảng ≥4 cột | `table` (rộng theo bảng 860–1280px) |
    | Xem trước bản in (`PrintPaperFit`) | `print` + `className="print-modal"` (co theo tờ giấy, mở 100%, thanh thu phóng; `check-design` chặn) |

    `xl`/`full` chỉ cho trình sửa thật sự rộng (Sửa ngày, Lập dự trù, biểu mẫu kiểm thực, `ImportDialog`). Bên trong hộp: 1–2 bản ghi ⇒ khối nhãn : giá trị thay bảng nhiều cột; không lặp thông tin đã có ở tiêu đề hộp; bảng theo luật bảng (một thông tin một cột). Kiểm trên app: `node scripts/audit-modal-fit.mjs --url <dev server>` (thêm tình huống khi làm hộp mới).

## 3. Tự kiểm trước khi báo xong

- [ ] Chỉ component ở mục 1 và token; `node scripts/check-design.mjs` pass.
- [ ] Một nút chính mỗi vùng; nhãn lấy từ `LABELS` khi có.
- [ ] Đủ đang tải / trống / lỗi / 403 / 404; nút gửi khóa khi đang gửi; có hộp xác nhận cho thao tác không hoàn tác.
- [ ] Có breadcrumb + tiêu đề trang (`PageHeader`/`ListPage`).
- [ ] Nút Lưu đúng vị trí theo loại màn (luật 14); màn dài có nút ở cả đầu và cuối.
- [ ] Danh sách: bấm dòng mở chi tiết, dùng được Tab/Enter; xuất Excel có xem trước; nhập tệp qua `ImportDialog`.
- [ ] Mở màn ở 360, 768, 1440px: không tràn ngang; dùng được bằng bàn phím (Tab, Enter).
- [ ] Hộp thoại: cỡ đúng luật 19; mở ở 1366 và 1920px không cuộn ngang trong hộp, không thừa khoảng trống lớn, bản in không tự phóng.
- [ ] Thuật ngữ đúng `DESIGN.md` §10.2; không dữ liệu trẻ thật.
- [ ] Component chung mới đã có trong `/ui-kit` và bảng mục 1.
- [ ] Sửa `src/components/ui`, `src/styles/*.css`, layout, route/menu ⇒ đã in bản tác động (`node scripts/ai-layer/impact.mjs <file>`) và được người làm đồng ý.
