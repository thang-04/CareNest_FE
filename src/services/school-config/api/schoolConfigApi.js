import { axiosClient } from '@/services/http/axiosClient';

/*
 * PROPOSED endpoints only – the backend contract is not agreed yet (CareNest_BE owns it).
 * Same function names and arguments as the mock repository; the user comes from the JWT, so `user` is ignored.
 */
/** client = axiosClient (mặc định) hoặc beClient (dev: nối thử BE thật, VITE_SCHOOL_CONFIG_API). */
export const createSchoolConfigApi = (axiosClient) => ({
  getSchoolYears: () => axiosClient.get('/school-years'),
  getSchoolYearById: (id) => axiosClient.get(`/school-years/${id}`),
  // BE CFG-YR-05: lớp năm đang chuẩn bị của GV / tổ trưởng kèm trẻ đã xếp (chỉ xem)
  getPrepClasses: (yearId) => axiosClient.get(`/school-years/${yearId}/prep-classes`),
  saveSchoolYear: (id, form) => (id ? axiosClient.put(`/school-years/${id}`, form) : axiosClient.post('/school-years', form)),
  // PENDING BE: kích hoạt kiểm tra lại các bước bắt buộc, áp dụng bản xếp lớp; payload { confirmName }
  activateSchoolYear: (id, payload) => axiosClient.post(`/school-years/${id}/activate`, payload),
  // PENDING BE: các bước chuẩn bị năm học và điều kiện kích hoạt
  getYearReadiness: (id) => axiosClient.get(`/school-years/${id}/readiness`),
  // PENDING BE: xếp lớp năm học mới (lên lớp / ở lại / nghỉ / ra trường)
  getPlacements: (yearId) => axiosClient.get(`/school-years/${yearId}/placements`),
  savePlacements: (yearId, payload) => axiosClient.put(`/school-years/${yearId}/placements`, payload),
  // PENDING BE: phạm vi tùy chọn { campusId, ageGroupId } = chỉ xếp các lớp năm cũ đang lọc trên màn hình
  autoPlace: (yearId, _user, scope = {}) => axiosClient.post(`/school-years/${yearId}/placements/auto`, scope),
  closeSchoolYear: (id) => axiosClient.post(`/school-years/${id}/close`),
  deleteSchoolYear: (id) => axiosClient.delete(`/school-years/${id}`),

  getStructure: (filters) => axiosClient.get('/school-structure', { params: filters }),
  // Có năm: nhóm tuổi và tên của năm đó; không có: danh mục chung
  getAgeGroups: (schoolYearId) => axiosClient.get('/age-groups', { params: { schoolYearId: schoolYearId || undefined } }),
  getAgeGroupCatalog: () => axiosClient.get('/age-groups/catalog'),
  // PENDING BE: nhóm tuổi gửi mealSessions (MORNING | LUNCH | AFTERNOON), mealsPerDay = số phần tử
  // Nhóm tuổi theo năm học (Cần chốt 22/10/2026): thêm / xóa chỉ ở năm đang chọn
  saveAgeGroup: (id, form, _user, schoolYearId) =>
    id
      ? axiosClient.put(`/age-groups/${id}`, form, { params: { schoolYearId } })
      : axiosClient.post('/age-groups', form, { params: { schoolYearId } }),
  deleteAgeGroup: (id, _user, schoolYearId) => axiosClient.delete(`/age-groups/${id}`, { params: { schoolYearId } }),
  saveClass: (id, form) => (id ? axiosClient.put(`/classes/${id}`, form) : axiosClient.post('/classes', form)),
  deleteClass: (id) => axiosClient.delete(`/classes/${id}`),
  // PENDING BE: sao chép lớp từ năm học khác (chỉ tên, nhóm tuổi, điểm trường, phòng, sĩ số)
  copyClasses: (targetYearId, payload) => axiosClient.post(`/school-years/${targetYearId}/classes/copy`, payload),
  // Thiết lập năm học: { sourceYearId, parts: CLASSES | TEACHERS | TEAM_LEADERS | VICE_PRINCIPALS | CUTOFF | SEMESTER | HOLIDAYS }
  copyYear: (targetYearId, payload) => axiosClient.post(`/school-years/${targetYearId}/copy`, payload),

  getCutoffSetting: (schoolYear) => axiosClient.get(`/school-years/${schoolYear}/cutoff`),
  saveCutoffSetting: (schoolYear, form) => axiosClient.put(`/school-years/${schoolYear}/cutoff`, form),
  cancelScheduledCutoff: (schoolYear, effectiveFrom) =>
    axiosClient.delete(`/school-years/${schoolYear}/cutoff`, { params: { effectiveFrom } }),
  saveSemester: (schoolYear, form) => axiosClient.put(`/school-years/${schoolYear}/semester`, form),
  // Học kỳ đã có đánh giá học kỳ thì khóa ngày (BE OBS-25)
  getSemesterLocks: (schoolYear) => axiosClient.get(`/school-years/${schoolYear}/semester-locks`),
  // Ngày nghỉ của năm học (BE SCH-05): thay cả danh sách
  getHolidays: (schoolYear) => axiosClient.get(`/school-years/${schoolYear}/holidays`),
  saveHolidays: (schoolYear, holidays) => axiosClient.put(`/school-years/${schoolYear}/holidays`, { holidays }),

  getCampuses: (schoolYear) => axiosClient.get('/campuses', { params: { schoolYear, withStats: true } }),
  getCampusDetail: (id, schoolYear) => axiosClient.get(`/campuses/${id}`, { params: { schoolYear } }),
  // Điểm trường theo năm học (BE V151): thêm vào / bỏ khỏi năm đang chọn, năm khác không đổi
  saveCampus: (id, form, _user, schoolYear) =>
    id
      ? axiosClient.put(`/campuses/${id}`, form, { params: { schoolYearId: schoolYear || undefined } })
      : axiosClient.post('/campuses', form, { params: { schoolYearId: schoolYear || undefined } }),
  deleteCampus: (id, _user, schoolYear) => axiosClient.delete(`/campuses/${id}`, { params: { schoolYearId: schoolYear || undefined } }),
  // CFG-CP-01: ngừng hoạt động / hoạt động lại điểm trường
  setCampusStatus: (id, status, _user, schoolYearId) =>
    axiosClient.patch(`/campuses/${id}/status`, { status }, { params: { schoolYearId } }),

  // PENDING BE: tài khoản nhân sự (đổi vai trò / điểm trường kết thúc phân công cũ ngay, giữ lịch sử)
  getStaffAccounts: () => axiosClient.get('/users', { params: { staff: true } }),
  getStaffImpact: (id, form) => axiosClient.get(`/users/${id}/role-change-impact`, { params: form }),
  saveStaffAccount: (id, form) => (id ? axiosClient.put(`/users/${id}`, form) : axiosClient.post('/users', form)),
  // PENDING BE: sửa thông tin hồ sơ nhân sự theo quyền PHT (không đổi vai trò / điểm trường / trạng thái)
  updateStaffProfile: (id, form) => axiosClient.patch(`/users/${id}/profile`, form),
  setStaffStatus: (id, status, reason) => axiosClient.patch(`/users/${id}/status`, { status, reason }),
  getViceAssignments: (schoolYear) => axiosClient.get(`/school-years/${schoolYear}/vice-principal-assignments`),
  // Quyền thao tác của một PHT = mặc định vai trò (ma trận) ± ngoại lệ theo người (BE PermissionController, AUTH-10)
  getVicePermissions: async (userId) => {
    const [catalog, roles, view] = await Promise.all([
      axiosClient.get('/permissions'),
      axiosClient.get('/role-permissions'),
      axiosClient.get(`/accounts/${userId}/permission-overrides`),
    ]);
    const defaults = roles.find((r) => r.role === 'VICE_PRINCIPAL')?.permissions || [];
    const overrides = view.overrides || [];
    return {
      items: (view.configurablePermissions || []).map((code) => {
        const roleOn = defaults.includes(code);
        const override = overrides.find((o) => o.permission === code);
        const effect = override?.effect;
        const permission = catalog.find((p) => p.code === code);
        return {
          code,
          label: permission?.description || code,
          roleOn,
          on: effect === 'GRANT' ? true : effect === 'REVOKE' ? false : roleOn,
          effect: effect || 'INHERIT',
          scope: override?.scope ?? null,
          campusId: override?.campusId ?? null,
          campusScoped: !!permission?.campusScoped,
        };
      }),
    };
  },
  saveViceAssignment: (schoolYear, userId, form) =>
    axiosClient.put(`/school-years/${schoolYear}/vice-principal-assignments/${userId}`, form),

  getTeacherAssignments: (filters) => axiosClient.get('/teacher-assignments', { params: filters }),
  saveClassTeachers: (classId, form) => axiosClient.put(`/classes/${classId}/teachers`, form),
  // GV dạy thay một lớp trong khoảng ngày cho một GV đứng lớp (BE AUTH-24, SCH-04: bắt buộc validTo, replacedTeacherId)
  assignSubstituteTeacher: ({ userId, classroomId, validFrom, validTo, replacedTeacherId }) =>
    axiosClient.post('/staff-assignments', { userId, classroomId, validFrom, validTo, substitute: true, replacedTeacherId }),
  // Giáo viên không cử dạy thay được trong khoảng ngày (SCH-04), kèm lý do
  getUnavailableSubstitutes: ({ classId, from, to }) =>
    axiosClient.get(`/classes/${classId}/substitute-unavailable`, { params: { from, to } }),
  // Kết thúc sớm đợt dạy thay; đợt chưa bắt đầu gửi ngày trước ngày bắt đầu thì BE hủy đợt
  endSubstituteTeacher: ({ assignmentId, validTo }) => axiosClient.patch(`/staff-assignments/${assignmentId}/end`, { validTo }),
  // PENDING BE: tổ trưởng 1 người / nhóm tuổi / năm học cho cả trường (không còn campusId trong payload)
  saveTeamLeader: (payload) => axiosClient.put('/team-leader-assignments', payload),
  getTeamLeaders: (filters) => axiosClient.get('/team-leader-assignments', { params: filters }),
  getClassTeacherHistory: (classId) => axiosClient.get(`/classes/${classId}/teacher-assignments/history`),
  getTeamLeaderHistory: (ageGroupId, schoolYear) =>
    axiosClient.get(`/age-groups/${ageGroupId}/team-leader-assignments/history`, { params: { schoolYear } }),

  getRolePermissions: () => axiosClient.get('/role-permissions'),
  saveRolePermissions: (role, payload) => axiosClient.put(`/role-permissions/${role}`, payload),
});

export const schoolConfigApi = createSchoolConfigApi(axiosClient);
