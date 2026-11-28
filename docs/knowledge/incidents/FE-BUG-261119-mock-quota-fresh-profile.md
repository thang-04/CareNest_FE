---
id: FE-BUG-261119-mock-quota-fresh-profile
type: bug
screens: [children-health-declaration]
be_modules: []
rules: []
status: fixed
date: 2026-11-19
keywords: [dữ liệu mẫu, mock, localStorage, quota, 507, Bộ nhớ trình duyệt đã đầy, playwright]
similar_to: [FE-BUG-261023-pickup-seed-quota, FE-BUG-261019-assessment-seed-quota]
---

# FE-BUG-261119-mock-quota-fresh-profile — Chế độ mock: màn Khai báo sức khỏe báo hết bộ nhớ ngay sau khi xóa dữ liệu demo

## Symptom
Mock mode (`VITE_USE_MOCK=true`), trình duyệt kiểm thử Playwright MCP. Đăng nhập Hiệu trưởng demo, vào trang chủ rồi mở `/children/ch_009/health-declaration`. Màn hiện lỗi thay cho nội dung:
```text
Không tải được dữ liệu
Bộ nhớ trình duyệt đã đầy. Hãy dùng ảnh nhỏ hơn hoặc reset dữ liệu demo.
```
Lỗi do `persist()` trong `src/mocks/mockDatabase.js` gặp lỗi khi `localStorage.setItem` và ném `ApiError(507)`. Console không có lỗi khác.

## Điều kiện tái hiện
Vite mock ở cổng riêng: `VITE_USE_MOCK=true VITE_SCHOOL_CONFIG_API=false VITE_AUTH_MODE=mock npx vite --port 5190 --strictPort`. Trình duyệt Chromium. `localStorage.clear()`, đăng nhập `hung.pham@carenest.edu.vn`, mở trang chủ, rồi mở màn Khai báo sức khỏe của trẻ mẫu `ch_009`.

## Attempts — đã thử (cập nhật mỗi phiên điều tra, để phiên sau không lặp lại)
| # | Cách thử | Kết quả | Vì sao không đúng / bài học |
| --- | --- | --- | --- |
| 1 | `localStorage.clear()` + `sessionStorage.clear()`, đăng nhập lại | Vẫn 507 ở cùng màn | Không phải dữ liệu cũ tích lại: một phiên mới cũng vượt hạn mức |
| 2 | Đo `JSON.stringify(buildSeedDatabase())` bằng node | 227.988 ký tự (`children` 154.308) | Seed gốc nhỏ. Phần lớn dữ liệu do repository khác sinh khi trang chủ tải (nghi điểm danh, đánh giá, bếp), chưa đo |
| 3 | Kiểm UI: `page.addInitScript` bọc `Storage.prototype.setItem` bằng try/catch | Màn tải được, dữ liệu giữ trong bộ nhớ trang | Chỉ là cách chạy kiểm thử, không phải fix |
| 4 | (28/11) Bọc `setItem` ghi lại lần ghi lỗi + stack, hồ sơ Chromium mới, Hiệu trưởng: trang chủ rồi `/children` | Sau trang chủ DB 2.909.055 ký tự (`periodicEvaluations` 664.906, `attendance` 656.700, `dailyAssessments` 476.736, `dailyObservations` 400.669). Lần ghi lỗi 5.712.270 ký tự, `healthMeasurements` 2.539.524, gọi từ `ensureChildRecordsSeeded` (`childrenMockRepository.js`) ⇐ `listChildren` | Ra nguyên nhân, xem Root cause |

## Root cause
Mock. `ensureChildRecordsSeeded` (lần đầu mở bất kỳ màn Trẻ/Sức khỏe) sinh `healthMeasurements` khoảng 2,5 triệu ký tự và ghi chung khóa `carenest.mockdb.v3` với dữ liệu mẫu điểm danh, đánh giá đã sinh khi trang chủ tải (~2,9 triệu). Tổng 5,7 triệu ký tự vượt hạn mức localStorage của Chromium ⇒ `persist()` ném 507. Tái hiện 100% trên hồ sơ trình duyệt mới, mọi vai trò, mọi màn `/children/*` (crawler 28/11).

## Fix
`src/mocks/storageCodec.js`: `mockDatabase` cất bản nén — phiếu khám chỉ cất phần khác phiếu trống, hành chính giống nhau giữa các phiếu cất một lần; đọc lên ghép lại đủ dạng, repository không đổi, dữ liệu demo giữ nguyên (vẫn khớp BE: đợt khám đã đóng là phiếu đã kết luận). Seed số đo 2.539.524 → 1.396.298 ký tự, tổng ~4,57/5,24 triệu. Không chọn bỏ phiếu đợt cũ: làm mock lệch BE và mất ca demo sổ cảnh báo.

## Regression test
`tests/hardening/mock-storage-codec.test.mjs`: nén rồi đọc lại đúng bản gốc, sửa riêng một phiếu không lẫn sang phiếu khác, đọc được DB chưa nén, seed sức khỏe sau nén dưới ngân sách 1,6 triệu ký tự. Crawler 4 vai trò trên hồ sơ trình duyệt mới: mọi màn `/children/*` tải được.

## Ảnh hưởng
Chỉ chế độ mock (demo, ảnh chụp kiểm UI). API thật không bị.

## Lesson
Mỗi lần thêm seed sinh lúc chạy, đo tổng `carenest.mockdb.v3` sau khi tải trang chủ trên hồ sơ trình duyệt mới.
