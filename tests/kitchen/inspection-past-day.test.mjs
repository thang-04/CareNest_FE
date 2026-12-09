import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mapDay } from '@/services/kitchen/api/inspectionMapper';

// INS-05 (chốt 05/12/2026): ngày đã qua không còn khóa chờ HT duyệt; quyền ghi chỉ theo `canEdit` BE trả và trạng thái ký.
// Fixture theo `InspectionDayResponse` BE (campusId, date, canEdit, sheets[]), không còn `approvals`.
const sheet = (tab, status = 'DRAFT', history = []) => ({
  tab,
  status,
  version: 1,
  saved: true,
  header: {},
  rows: [],
  signature: null,
  history,
  updatedAt: null,
});

test('ngày đã qua: mẫu nháp sửa được, mẫu đã ký chỉ mở bằng Sửa lại', () => {
  const day = mapDay({
    campusId: 1,
    date: '2026-11-09',
    canEdit: true,
    sheets: [sheet('FRESH'), sheet('SERVE', 'SIGNED')],
  });
  assert.equal(day.tabs.fresh.canEdit, true);
  assert.equal(day.tabs.serve.canEdit, false);
  assert.equal(day.tabs.serve.canReopen, true);
  assert.equal('approval' in day.tabs.fresh, false);
  assert.equal('canDecide' in day, false);
});

test('lịch sử giữ sự kiện ghi bù kèm lý do', () => {
  const day = mapDay({
    campusId: 1,
    date: '2026-11-09',
    canEdit: false,
    sheets: [
      sheet('DRY', 'DRAFT', [{ action: 'PAST_EDITED', actorName: 'PHT Demo', at: '2026-11-10T02:00:00Z', note: 'Quên ghi' }]),
    ],
  });
  assert.deepEqual(day.tabs.dry.history, [
    { action: 'PAST_EDITED', at: '2026-11-10T02:00:00Z', byName: 'PHT Demo', note: 'Quên ghi' },
  ]);
  assert.equal(day.tabs.dry.canEdit, false);
});
