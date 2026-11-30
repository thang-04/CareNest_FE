---
id: FE-BUG-261130-nutrition-year-groups
type: bug
screens: [menu-setup, school-config]
be_modules: [nutrition, organization]
rules: []
status: fixed
date: 2026-11-30
keywords: [nhóm tuổi, khối, năm học, định mức, cache]
similar_to: []
---

# FE-BUG-261130-nutrition-year-groups

- Status: fixed (local; chưa triển khai)
- Date: 2026-11-30
- Route: `/menu/setup`
- Branch: `fix/G94-529-FE-FIX-196-nutrition-year-age-groups`

## Root cause

Màn cấu hình trường đọc nhóm tuổi theo năm học, nhưng định mức đọc `/age-groups` không có `schoolYearId`, cache kết quả suốt phiên. Reload vẫn giữ tên và bữa cũ. Nhãn tuổi bỏ chữ “dưới” ở mốc kết thúc; bảng và danh sách định mức chưa chia khối.

## Fix

- Truyền năm học từ header qua hook/facade đến API; chưa chọn năm thì màn nối BE chưa tải danh mục chung.
- Đọc lại nhóm tuổi khi reload, giữ thứ tự và tên/bữa BE trả về cho năm đó. Năm không có nhóm trả trạng thái trống.
- Remount form theo năm học để không giữ form, nhóm đang chọn hoặc hộp xác nhận của năm trước.
- Hai màn dùng helper hiển thị chung `src/models/ageGroupDisplay.js`. Định mức chia khối ở bảng tổng quan và danh sách chọn nhóm; giữ các cột định mức đang có.
- Khi đọc định mức theo ngày, xác định năm chứa ngày trước. Không nuốt lỗi truy vấn nhóm của năm đã xác định. Nhánh tương thích dùng danh mục chung khi không xác định/không đọc được danh sách năm vẫn được giữ.
- Không thay đổi contract BE, số liệu định mức hay cách chọn phiên bản theo ngày hiệu lực.

## Attempts / verification

1. Tái hiện trên `origin/dev` bằng HTTP fixture: thiếu tham số năm, reload dùng cache, nhãn tuổi khác màn cấu hình.
2. Test trước sửa thất bại ở refresh, nhãn tuổi và lỗi đọc nhóm theo năm bị nuốt; sau sửa 31/31 test API/định mức đạt.
3. Lint chặn import chéo module; chuyển helper sang models chung, cấu hình trường re-export để giữ các consumer hiện có.
4. Suite dinh dưỡng 305/305 đạt; 7/7 test render danh sách và cấu hình khối/độ tuổi đạt. Build và lint các source sửa đạt; build còn cảnh báo annotation của mock có sẵn.
5. `npm test`: 2.132/2.132 đạt; thêm 2 test render danh sách chạy riêng đạt. Chưa UAT với BE/web đã triển khai. Các test dùng dữ liệu giả, test render dùng React server rendering.

## Regression tests

- `tests/menu/nutrition-catalog-api.test.mjs`: theo năm, reload, năm trống, tên/bữa mới và lỗi đọc nhóm theo năm.
- `tests/menu/nutrition-group-list.test.mjs`: gom đúng khối, giữ lựa chọn, bỏ khối trống.
- `tests/children/age-block-meals.test.mjs`, `tests/children/age-range-class-actions.test.mjs`: giữ hành vi màn cấu hình sau khi chia sẻ helper.
