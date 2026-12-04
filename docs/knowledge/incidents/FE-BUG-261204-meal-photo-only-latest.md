---
id: FE-BUG-261204-meal-photo-only-latest
type: bug
screens: [kitchen-meal-photos]
be_modules: [nutrition]
rules: [NUT-16]
status: fixed
date: 2026-12-04
keywords: [ảnh bữa ăn, nhiều ảnh, chỉ hiện 1 ảnh, photos, meal-photos/week, line-clamp, chữ đè chip]
similar_to: []
---

# FE-BUG-261204-meal-photo-only-latest — Bếp đăng 2 ảnh một bữa, Web chỉ hiện 1

## Symptom

HT/PHT mở `/kitchen/meal-photos`, bữa có nhiều ảnh bếp đăng từ App chỉ hiện ảnh mới nhất; không có số ảnh, không xem được ảnh còn lại. Cùng thẻ: dòng "Thực đơn" dài lộ nửa dòng thứ 3 đè lên hàng chip suất/mẫu.

## Điều kiện tái hiện

VPS dev, Cơ sở 1, ngày 30/11/2026, bữa chiều: `GET /api/nutrition/meal-photos/week` trả `photos` 2 phần tử, thẻ Web vẽ 1 ảnh.

## Attempts — đã thử

| #   | Cách thử                                    | Kết quả              | Vì sao không đúng / bài học |
| --- | ------------------------------------------- | -------------------- | --------------------------- |
| 1   | Đối chiếu API với số ảnh thẻ vẽ (UAT 04/12) | API 2 ảnh, thẻ 1 ảnh | Xác nhận lỗi ở FE           |

## Root cause

FE. BE `MealPhotoWeekResponse.WeekSession` trả `photos` (mọi ảnh, cũ → mới) và `photo` (= `entries.getLast()` trong `MealPhotoWeekServiceImpl`). `MealPhotoSessionCard` chỉ đọc `photo`. Chữ đè chip: `.kr-meal__menu` dùng `-webkit-line-clamp` kèm `padding-bottom`, dòng bị cắt vẫn hiện trong vùng padding.

## Fix

`kitchenRecordsApi.toPhotoWeek` chuẩn hóa `photos` (thiếu thì lấy `[photo]`); `MealPhotoSessionCard` xem từ ảnh mới nhất, nút ‹ › và "1/2 ảnh", người đăng/giờ theo ảnh đang xem. `.kr-meal__menu` dùng `margin-bottom` + `max-height: 2lh` thay padding.

## Regression test

`tests/kitchen/kitchen-records-api.test.mjs` — "ảnh bữa cả tuần: giữ đủ danh sách photos khi bếp đăng nhiều ảnh một bữa".

## Ảnh hưởng

Chỉ màn Ảnh bữa ăn (Web). App bếp đã hiện đủ ảnh. Không đổi contract BE.

## Lesson

DTO có cả bản đơn (`photo`) và bản danh sách (`photos`) thì màn hiển thị phải dùng danh sách; UAT phải đối chiếu số bản ghi API với số phần tử màn vẽ.
