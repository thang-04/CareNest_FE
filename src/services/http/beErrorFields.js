/*
 * errorCode của BE (ApiCode, docs/contracts/ERROR_CONTRACT.md) → ô nhập trên form FE để hiện lỗi đỏ đúng chỗ.
 * Mã không có ở đây hiện ở đầu form/hộp thoại (_form). desc của BE đã là câu tiếng Việt, FE hiện thẳng.
 */
export const BE_ERROR_FIELDS = {
  2028: 'startDate', // SCHOOL_YEAR_START_LOCKED
  2029: 'endDate', // SCHOOL_YEAR_END_BEFORE_TODAY
  2107: 'isMain', // MAIN_CAMPUS_REQUIRED
  2320: 'userId', // SUBSTITUTE_TEACHER_ONLY
  2321: 'validTo', // SUBSTITUTE_END_REQUIRED
  2328: 'teacherIds', // CLASS_NEEDS_TWO_TEACHERS
  2329: 'homeroomTeacherId', // HOMEROOM_REQUIRED
  2330: 'replacedTeacherId', // SUBSTITUTE_REPLACED_REQUIRED
  2331: 'replacedTeacherId', // SUBSTITUTE_REPLACED_NOT_IN_CLASS
  2332: 'userId', // SUBSTITUTE_IS_CLASS_TEACHER
  2333: 'validFrom', // SUBSTITUTE_ALREADY_COVERED
  2334: 'userId', // SUBSTITUTE_TEACHER_BUSY
  4029: 'effectiveFrom', // CUTOFF_DATE_PAST
  7301: 'date', // ASSESSMENT_FUTURE_DATE
  7302: 'date', // ASSESSMENT_NOT_SCHOOL_DAY
  7303: 'date', // ASSESSMENT_DATE_OUT_OF_YEAR
  7344: 'month', // EVALUATION_MONTH_INVALID
  7365: 'weekStart', // WEEKLY_COMMENT_WEEK_INVALID
  7366: 'weekStart', // WEEKLY_COMMENT_FUTURE_WEEK
  7398: 'weekStart', // WEEKLY_COMMENT_WEEK_NOT_ENDED
  2004: 'name', // SCHOOL_YEAR_NAME_INVALID
  2005: 'endDate', // END_DATE_BEFORE_START
  2006: 'name', // SCHOOL_YEAR_EXISTS
  2007: '_form', // SCHOOL_YEAR_DATES_OVERLAP: lỗi của cả khoảng ngày, không gắn sai vào riêng ngày kết thúc
  2008: 'name', // SCHOOL_YEAR_NAME_LOCKED
  2009: 'name', // SCHOOL_YEAR_HAS_CLASSES
  2014: 'confirmName', // ACTIVATION_CONFIRM_MISMATCH
  2019: 'name', // SCHOOL_YEAR_OUT_OF_SEQUENCE
  2020: 'startDate', // SCHOOL_YEAR_START_BEFORE_LATEST_END
  2035: 'prepDate', // SCHOOL_YEAR_PREP_AFTER_START
  2036: 'prepDate', // SCHOOL_YEAR_PREP_BEFORE_PREVIOUS_END
  2037: 'prepDate', // SCHOOL_YEAR_PREP_IN_PAST
  2038: 'prepDate', // SCHOOL_YEAR_PREP_LOCKED
  2021: 'semester', // SEMESTER_OUT_OF_YEAR
  2022: '_form', // YEAR_COPY_TARGET_NOT_PLANNED
  2023: 'parts', // YEAR_COPY_PARTS_REQUIRED
  2024: 'semester', // SEMESTER_START_AFTER_END
  2025: 'semester2Start', // SEMESTER_OVERLAP
  2026: 'semester', // SEMESTER_DATE_REQUIRED
  2105: 'code', // CAMPUS_CODE_EXISTS
  2106: 'name', // CAMPUS_NAME_EXISTS
  2113: 'campusId', // CAMPUS_INACTIVE
  2114: 'room', // ROOM_CODE_EXISTS
  2115: 'name', // ROOM_NAME_EXISTS
  2116: 'capacity', // ROOM_CAPACITY_REQUIRED
  2117: 'capacity', // ROOM_CAPACITY_BELOW_CLASS_SIZE
  2119: 'managerUserId', // ROOM_MANAGER_INVALID
  2120: 'locationId', // ROOM_NOT_IN_CAMPUS
  2121: 'locationId', // ROOM_INACTIVE
  2122: 'locationId', // ROOM_TAKEN
  2123: 'managerUserId', // ROOM_KITCHEN_MANAGER_INVALID
  2204: 'name', // AGE_GROUP_NAME_EXISTS
  2205: 'ageToMonths', // AGE_RANGE_INVALID
  2206: 'ageToMonths', // AGE_RANGE_OVERLAP
  2208: 'maxClassSize', // AGE_GROUP_MAX_SIZE_CONFLICT
  2209: 'name', // CLASS_NAME_EXISTS
  2210: 'schoolYear', // CLASS_YEAR_IMMUTABLE
  2211: 'ageGroupId', // CLASS_AGE_GROUP_LOCKED
  2212: 'campusId', // CLASS_CAMPUS_LOCKED
  2214: 'capacity', // CLASS_MAX_SIZE_OUT_OF_RANGE
  2215: 'sourceYearId', // COPY_SOURCE_YEAR_INVALID
  2216: 'ageGroupId', // CLASS_PLACED_AGE_GROUP_LOCKED
  2217: 'campusId', // CLASS_PLACED_CAMPUS_LOCKED
  2301: 'teacherIds', // REPLACEMENT_TEACHER_REQUIRED
  2302: 'teacherIds', // TEACHERS_MUST_DIFFER
  2303: 'homeroomTeacherId', // HOMEROOM_NOT_IN_CLASS
  2304: 'teacherIds', // TEACHER_WRONG_CAMPUS
  2305: 'teacherIds', // TEACHER_ACCOUNT_LOCKED
  2306: 'teacherIds', // TEACHER_ALREADY_ASSIGNED
  2307: 'userId', // TEAM_LEADER_INVALID
  4001: 'effectiveFrom', // CUTOFF_DATE_OUT_OF_YEAR
  4002: 'time', // CUTOFF_UNCHANGED
  4012: 'date', // UNLOCK_DATE_OUT_OF_RANGE
  4014: 'until', // UNLOCK_DEADLINE_INVALID
  5005: 'note', // HEALTH_NOTE_REQUIRED
  5006: 'actions', // HEALTH_ACTIONS_NOT_ALLOWED
  5007: 'referral', // HEALTH_REFERRAL_INCOMPLETE
  6006: 'substitute', // MEAL_COUNT_UNCHANGED (hộp thoại điều chỉnh chỉ có ô suất thay thế)
  6075: 'substitute', // MEAL_SUBSTITUTE_EXCEEDS_EATING
  6012: 'nutrientSource', // NUTRIENT_SOURCE_REQUIRED
  6013: 'allergens', // ALLERGEN_INVALID
  6018: 'ingredients', // DISH_INGREDIENT_INVALID
  6020: 'effectiveFrom', // MEAL_CONFIG_LOCKED
  6021: 'effectiveFrom', // MEAL_CONFIG_DUPLICATED
  6022: 'effectiveFrom', // MEAL_CONFIG_DATE_INVALID
  6024: 'ingredients', // AGE_GROUP_INVALID
  6026: 'origin', // FOOD_ORIGIN_REQUIRED
  6206: 'name', // SUPPLIER_NAME_DUPLICATED
  1150: 'fullName', // IDENTITY_NAME_REJECTED (Keycloak từ chối ký tự trong họ tên)
  6041: 'periodTo', // FRESH_FORECAST_PERIOD_INVALID
  // Đánh giá hằng ngày: lỗi theo dòng trẻ / ô nhận xét (BE chưa trả childId nên trang hiện ở đầu bảng)
  7307: 'row', // ASSESSMENT_CHILD_NOT_PRESENT
  7311: 'comment', // ASSESSMENT_DIAGNOSTIC_TERM
  7322: 'classComment', // CLASS_COMMENT_TOO_LONG
  7325: 'month', // QUALITY_REPORT_MONTH_OUT_OF_YEAR
  7326: 'month', // QUALITY_REPORT_FUTURE_MONTH
  7323: 'classComment', // CLASS_COMMENT_DIAGNOSTIC_TERM
  // Đánh giá tháng / cuối năm: nội dung đánh giá
  7340: 'content', // EVALUATION_CONTENT_REQUIRED
  7341: 'content', // EVALUATION_CONTENT_TOO_SHORT
  7342: 'content', // EVALUATION_CONTENT_TOO_LONG
  7343: 'content', // EVALUATION_DIAGNOSTIC_TERM
  7345: 'programCompleted', // EVALUATION_PROGRAM_NOT_APPLICABLE
  7346: 'programCompleted', // EVALUATION_PROGRAM_REQUIRED
  // Mở lại ngày đánh giá
  7314: 'date', // ASSESSMENT_UNLOCK_DATE_OUT_OF_RANGE
  7315: 'date', // ASSESSMENT_DAY_NOT_LOCKED_YET
  7316: 'validUntil', // ASSESSMENT_UNLOCK_DEADLINE_INVALID
  7317: 'date', // ASSESSMENT_UNLOCK_ALREADY_ACTIVE
  // Mở lại nhận xét tuần theo lớp – tuần
  7401: 'weekStart', // WEEKLY_COMMENT_NOT_LOCKED_YET
  7402: 'weekStart', // WEEKLY_COMMENT_UNLOCK_ALREADY_ACTIVE
  // Mở lại đánh giá kỳ theo lớp – kỳ (BE OBS-30)
  7405: 'periodKey', // EVALUATION_NOT_LOCKED_YET
  7406: 'periodKey', // EVALUATION_UNLOCK_ALREADY_ACTIVE
  7408: 'periodKey', // EVALUATION_PERIOD_NOT_FOUND
  9005: 'to', // INVALID_DATE_RANGE
  9006: 'to', // DATE_RANGE_TOO_LONG
};
