---
title: Đi chợ theo ngày — lựa chọn "Cả trường"
status: in-progress
owner: thangnd
jira: G94-525 / FE-FEAT-194
branch: feature/G94-525-FE-FEAT-194-day-market-school
depends: BE G94-524 / BE-FEAT-193 (`BE:docs/plans/active/2026-11-29-day-market-school-wide.md`)
created: 2026-11-29
updated: 2026-11-29
---
# Đi chợ theo ngày — "Cả trường"

## Context
PHT phụ trách dinh dưỡng làm chung 2 điểm trường; màn `/kitchen/market-day` chỉ xem từng cơ sở. User chốt 29/11/2026: thêm "Cả trường", BE gộp số (`GET /nutrition/day-market` bỏ `campusId`, trả `campuses[]`).

## Quyết định
- Ô Điểm trường thêm "Cả trường" (`ALL_CAMPUSES = 'all'` trên URL) khi tài khoản xem được >1 điểm trường; mặc định vẫn cơ sở của tài khoản.
- FE không cộng số: khối "Theo điểm trường" chép `campuses[]` và dòng cả trường từ `totals` BE.
- Mỗi dòng thực phẩm không tách lượng từng cơ sở (bảng đã rộng); khối theo điểm trường là đủ.
- Không sửa mock kitchen: màn này luôn gọi `freshGoodsApi` (BE thật).

## Việc
- [x] `kitchenConstants.ALL_CAMPUSES`; `freshGoodsApi.getDayMarket` bỏ `campusId` khi cả trường; `toDayMarket` map `campuses`.
- [x] `KbCampusFilter` prop `allLabel`.
- [x] `DayMarketCampuses` (DataTable); trang thêm khối, nhãn "Còn điểm trường chưa chốt suất", tên tệp `ca-truong-<ngày>`.
- [x] Bản in: mỗi điểm trường 1 dòng; Excel: mục "Theo điểm trường".
- [x] Test `tests/kitchen/day-market-school.test.mjs`.

## Progress log
- 2026-11-29: code xong; test day-market 22/22 pass.
