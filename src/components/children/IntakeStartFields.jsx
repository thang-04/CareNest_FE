import { FormField } from '@/components/form/FormField';
import { TextField } from '@/components/form/Field';
import { DateInput } from '@/components/form/DateInput';
import { NO_INTAKE_YEAR } from '@/utils/schoolYearPrep';
import { todayInput } from '@/utils/format';

export function IntakeStartFields({ year, startDate, onStartDateChange, errors = {}, className = '' }) {
  const planned = year?.status === 'PLANNED';
  return (
    <div className={className}>
      <TextField
        label="Năm học tiếp nhận"
        readOnly
        value={year ? `${year.label} · ${planned ? 'Sắp diễn ra' : 'Đang hoạt động'}` : NO_INTAKE_YEAR}
        error={errors.schoolYearId}
      />
      {year && (
        <FormField
          label="Ngày bắt đầu đi học"
          required={!planned}
          hint={planned ? 'Để trống = ngày học đầu tiên của năm học' : undefined}
          error={errors.startDate}
        >
          <DateInput value={startDate} min={planned ? year.startDate : todayInput()} max={year.endDate} onChange={onStartDateChange} />
        </FormField>
      )}
    </div>
  );
}
