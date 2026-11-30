---
id: FE-BUG-261130-week-allergy-label-overflow
type: bug
screens: [menu-weekly]
be_modules: [nutrition]
rules: []
status: fixed
date: 2026-11-30
keywords: [dị ứng, thực đơn tuần, nowrap, tràn bảng]
similar_to: []
---

# Nhãn lưu ý dị ứng tràn sang cột ngày

## Root cause

`MealPlanGrid` và `WeekGrid` đặt `.td-week__allergy-label` trong `th.td-week__label` rộng 104px. Nhãn inline-flex kế thừa `white-space: nowrap` từ `.table th`, nên không xuống dòng và tràn sang cột đầu tiên.

## Fix

Chỉ sửa CSS module: nhãn dùng flex trong chiều rộng ô, `white-space: normal`, `overflow-wrap: anywhere`; icon không co lại. Giữ cột, cấu trúc bảng và nội dung dị ứng.

## Verification

- Chromium headless với fixture cùng cấu trúc DOM của hàng dị ứng và CSS thật: ở 360/768/1440px, trước sửa tràn 17,72px; sau sửa nằm trong ô, không gây tràn ngang trang và icon vẫn rộng 14px.
- Ảnh trước/sau đã kiểm tra. Đây là kiểm tra layout cô lập, chưa UAT trang nối BE đã triển khai.
- `tests/menu/allergy-row-layout.test.mjs`: 4/4 đạt. Prettier CSS và `git diff --check` đạt.
