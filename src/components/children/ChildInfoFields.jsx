import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DateInput } from '@/components/form/DateInput';
import { normalizeRecipients } from '@/utils/children/accountRecipient';
import { Plus, Trash2, UserCheck } from '@/components/ui/icons';
import { IntakeChoiceField, IntakeField, IntakePortraitField, IntakeSheet } from './IntakeSheet';
import { ChildProfileFields } from './ChildProfileFields';
import { ParentAccountBadge } from './ChildBadges';
import { GENDER_LABELS } from '@/models/School';
import { GUARDIAN_RELATIONS, MAX_GUARDIANS } from '@/models/children/childrenConstants';
import { emptyGuardian, withGuardianAccounts } from '@/utils/children/childrenHelpers';
import { normalizePhone } from '@/utils/children/childrenValidation';
import { normalizeCitizenId } from '@/utils/citizenId';
import { todayInput } from '@/utils/format';
import { PortraitPicker } from './PortraitPicker';

/**
 * CCCD trùng tài khoản phụ huynh có sẵn (BE trả): ai, đang là phụ huynh của trẻ nào; lưu thì liên kết trẻ (user chốt 2026-10-23).
 * SĐT tài khoản chỉ đổi qua yêu cầu đổi SĐT (G94-180/AUTH-21, sửa 2026-11-11).
 */
function AccountNotice({ account, guardian }) {
  const kids = account.children.map((c) => `${c.fullName}${c.className ? ` (${c.className})` : ''}`);
  if (account.otherChildrenCount) kids.push(`${account.otherChildrenCount} trẻ ở điểm trường khác`);
  return (
    <div className="alert alert--info mt-12">
      <UserCheck size={18} />
      <div className="tr-cell-stack">
        <span className="row row--wrap gap-2">
          <b>CCCD này đã có tài khoản phụ huynh</b> <ParentAccountBadge status={account.status} />
        </span>
        {kids.length > 0 && <span className="text-sm">Đang là phụ huynh của: {kids.join(', ')}.</span>}
        {normalizePhone(guardian.phone) !== normalizePhone(account.phone) && (
          <span className="text-sm">
            <b>Số điện thoại khác tài khoản ({account.phone}).</b> Lưu hồ sơ không đổi số điện thoại của tài khoản; đổi số qua yêu cầu đổi
            SĐT.
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * Child identity + parents / guardians block (enrollment step 1 and profile edit).
 * value: { fullName, dateOfBirth, gender, guardians[] }; errors keyed like 'guardians.0.phone'.
 * accountGuardianPhones / accountGuardianIds: SĐT, CCCD ban đầu của phụ huynh đã có tài khoản (Sửa hồ sơ) — không xóa ở form
 *   (gỡ ở màn Tài khoản phụ huynh); ô vẫn sửa được, tài khoản đổi theo (user chốt 2026-10-28).
 * accountOf(idNumber): tài khoản phụ huynh có CCCD đó (BE trả) hoặc null — có thì điền ô trống theo tài khoản.
 * accountReadOnly: người lưu không có quyền kích hoạt tài khoản phụ huynh ⇒ họ tên, SĐT, email của phụ huynh đã có tài khoản
 *   theo tài khoản, không sửa được (P-18 A).
 * childId: hồ sơ đang sửa (để biết tài khoản đã liên kết trẻ này chưa). sheet: bố cục phiếu khi tiếp nhận; split: giữ bố cục cũ nếu caller cần.
 */
export function ChildInfoFields({
  value,
  onChange,
  errors = {},
  onBlurField,
  accountGuardianPhones = [],
  accountGuardianIds = [],
  accountOf = () => null,
  accountReadOnly = false,
  childId = null,
  onPhoneChange,
  split = false,
  sheet = false,
  photosEnabled = false,
  photosReadOnly = false,
  photoChangeLabel,
  disabled = false,
}) {
  const set = (field, v) => onChange({ ...value, [field]: v });
  const setGuardian = (i, field, v) =>
    set(
      'guardians',
      value.guardians.map((g, idx) => (idx === i ? { ...g, [field]: v } : g)),
    );

  const Fields = sheet ? IntakeSheet : 'div';
  const childBlock = (
    <>
      {!sheet && <h2 className="card__title mb-12">Thông tin của trẻ</h2>}
      <div className={!sheet && photosEnabled ? 'tr-intake-person' : undefined}>
        {photosEnabled && !sheet && (
          <div className="mb-16">
            <PortraitPicker
              required
              label="Ảnh của trẻ"
              file={value.photoFile}
              photoUrl={value.photoUrl}
              changeLabel={photoChangeLabel}
              readOnly={photosReadOnly}
              onChange={(file) => set('photoFile', file)}
              error={errors.photo}
              disabled={disabled}
            />
          </div>
        )}
        <Fields {...(sheet ? { title: 'I. Thông tin của trẻ' } : { className: split ? 'stack gap-4' : 'grid-3' })}>
          {photosEnabled && sheet && (
            <IntakePortraitField
              required
              label="Ảnh của trẻ"
              file={value.photoFile}
              photoUrl={value.photoUrl}
              changeLabel={photoChangeLabel}
              readOnly={photosReadOnly}
              onChange={(file) => set('photoFile', file)}
              error={errors.photo}
              disabled={disabled}
            />
          )}
          <IntakeField sheet={sheet} label="Họ và tên trẻ" required error={errors.fullName}>
            <input
              className="input"
              value={value.fullName}
              maxLength={100}
              autoComplete="off"
              onChange={(e) => set('fullName', e.target.value)}
              onBlur={() => onBlurField?.('fullName')}
            />
          </IntakeField>
          <IntakeField sheet={sheet} label="Ngày sinh" required error={errors.dateOfBirth}>
            <DateInput
              value={value.dateOfBirth}
              max={todayInput()}
              onChange={(next) => set('dateOfBirth', next)}
              onBlur={() => onBlurField?.('dateOfBirth')}
            />
          </IntakeField>
          {sheet ? (
            <IntakeChoiceField
              sheet
              name="tr-gender"
              label="Giới tính"
              options={Object.entries(GENDER_LABELS).map(([value, label]) => ({ value, label }))}
              value={value.gender}
              onChange={(v) => set('gender', v)}
              error={errors.gender}
              disabled={disabled}
            />
          ) : (
            <fieldset className="field tr-fieldset">
              <legend className="field__label">
                Giới tính<span className="req">*</span>
              </legend>
              <div className="row gap-5 tr-field-row">
                {Object.entries(GENDER_LABELS).map(([k, label]) => (
                  <label key={k} className="radio">
                    <input type="radio" name="tr-gender" value={k} checked={value.gender === k} onChange={() => set('gender', k)} />
                    {label}
                  </label>
                ))}
              </div>
              {errors.gender && (
                <span className="field__error" role="alert">
                  {errors.gender}
                </span>
              )}
            </fieldset>
          )}
        </Fields>
      </div>
    </>
  );

  const single = value.guardians.length === 1;
  const addGuardian = value.guardians.length < MAX_GUARDIANS && (
    <button
      type="button"
      className={sheet ? 'btn tr-add-guardian' : 'btn btn--sm'}
      onClick={() => set('guardians', [...value.guardians, { ...emptyGuardian(), accountRecipient: false }])}
    >
      <Plus size={15} /> Thêm phụ huynh
    </button>
  );
  const recipientRadio = (g, i) => (
    <label className={sheet ? 'tr-intake-recipient radio' : 'row gap-2 mb-12'}>
      <input
        type="radio"
        name="accountRecipient"
        aria-label={`Phụ huynh ${i + 1} nhận tài khoản phụ huynh`}
        checked={single || g.accountRecipient === true}
        disabled={disabled || single}
        onChange={() =>
          set(
            'guardians',
            value.guardians.map((guardian, index) => ({ ...guardian, accountRecipient: index === i })),
          )
        }
      />
      Nhận tài khoản phụ huynh
    </label>
  );

  const guardianBlock = (
    <>
      {sheet ? (
        // Dải phần như I, II bên cột trái; nút thêm phụ huynh nằm cuối danh sách
        <h2 className="tr-intake-band">III. Phụ huynh / người giám hộ</h2>
      ) : (
        <div className={`row row--between row--wrap mb-12 ${split ? '' : 'mt-16'}`}>
          <h2 className="card__title">Phụ huynh / người giám hộ</h2>
          {addGuardian}
        </div>
      )}
      {errors.accountRecipient && (
        <div className="alert alert--danger mb-12" role="alert">
          {errors.accountRecipient}
        </div>
      )}
      {errors.guardians && (
        <div className="alert alert--danger mb-12" role="alert">
          {errors.guardians}
        </div>
      )}
      <div className="stack gap-3">
        {value.guardians.map((g, i) => {
          const holder =
            accountGuardianPhones.includes(g.phone) || (!!g.idNumber && accountGuardianIds.includes(normalizeCitizenId(g.idNumber)));
          const acc = accountOf(g.idNumber);
          const locked = !!acc && accountReadOnly;
          const recipient = !childId && (value.guardians.length === 1 || g.accountRecipient === true);
          const [shown] = withGuardianAccounts([g], accountOf, { accountOnly: accountReadOnly });
          return (
            <div
              key={i}
              className={'tr-guardian' + (sheet ? ' tr-intake-guardian' : '') + (sheet && recipient ? ' tr-intake-guardian--selected' : '')}
            >
              <div className="tr-guardian__head">
                <div className="row row--wrap gap-2">
                  <h3 className="text-sm fw-600">Phụ huynh {i + 1}</h3>
                  {/* Một phụ huynh: chỉ nhãn (không còn gì để chọn); từ 2 phụ huynh: ô chọn người nhận ở đầu thẻ */}
                  {sheet && recipient && single && <StatusBadge tone="teal" icon={UserCheck} label="Người nhận tài khoản" />}
                </div>
                <div className="row row--wrap gap-2">
                  {sheet && !childId && !single && recipientRadio(g, i)}
                  {!single && !holder && (
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Xóa phụ huynh ${i + 1}`}
                      title="Xóa phụ huynh"
                      onClick={() => set('guardians', normalizeRecipients(value.guardians.filter((_, idx) => idx !== i)))}
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
              {!sheet && !childId && recipientRadio(g, i)}
              <div className={!sheet && photosEnabled ? 'tr-intake-person' : undefined}>
                {photosEnabled && !sheet && (
                  <div className="mb-12">
                    <PortraitPicker
                      required
                      label={`Ảnh phụ huynh ${i + 1}`}
                      identity={g}
                      file={g.photoFile}
                      photoUrl={g.photoUrl}
                      changeLabel={photoChangeLabel}
                      readOnly={photosReadOnly}
                      onChange={(file) => setGuardian(i, 'photoFile', file)}
                      error={errors[`guardians.${i}.photo`]}
                      disabled={disabled}
                    />
                  </div>
                )}
                <Fields {...(sheet ? { title: 'Thông tin phụ huynh ' + (i + 1), band: false } : { className: 'tr-guardian__grid' })}>
                  {photosEnabled && sheet && (
                    <IntakePortraitField
                      required
                      label={`Ảnh phụ huynh ${i + 1}`}
                      identity={g}
                      file={g.photoFile}
                      photoUrl={g.photoUrl}
                      changeLabel={photoChangeLabel}
                      readOnly={photosReadOnly}
                      onChange={(file) => setGuardian(i, 'photoFile', file)}
                      error={errors[`guardians.${i}.photo`]}
                      disabled={disabled}
                    />
                  )}
                  <IntakeField sheet={sheet} label="Số CCCD" required error={errors[`guardians.${i}.idNumber`]}>
                    <input
                      className="input"
                      inputMode="numeric"
                      autoComplete="off"
                      maxLength={15}
                      value={g.idNumber || ''}
                      onChange={(e) => setGuardian(i, 'idNumber', e.target.value)}
                      onBlur={() => onBlurField?.(`guardians.${i}.idNumber`)}
                    />
                  </IntakeField>
                  <IntakeField sheet={sheet} label="Họ và tên" required error={errors[`guardians.${i}.fullName`]}>
                    <input
                      className="input"
                      value={shown.fullName}
                      maxLength={150}
                      readOnly={locked}
                      onChange={(e) => setGuardian(i, 'fullName', e.target.value)}
                    />
                  </IntakeField>
                  <IntakeField
                    sheet={sheet}
                    label="Số điện thoại"
                    required
                    error={errors[`guardians.${i}.phone`]}
                    action={
                      g.savedPhone &&
                      g.id &&
                      onPhoneChange && (
                        <Button size="sm" onClick={() => onPhoneChange(g)}>
                          Đổi số
                        </Button>
                      )
                    }
                  >
                    {/* G94-180/AUTH-21: SĐT đã lưu không sửa ở hồ sơ; đổi số qua yêu cầu đổi SĐT do HT/PHT duyệt */}
                    <input
                      className="input"
                      inputMode="tel"
                      placeholder="0912 345 678"
                      value={shown.phone}
                      readOnly={locked || !!g.savedPhone}
                      onChange={(e) => setGuardian(i, 'phone', e.target.value)}
                      onBlur={() => onBlurField?.(`guardians.${i}.phone`)}
                    />
                  </IntakeField>
                  <IntakeField
                    sheet={sheet}
                    label="Quan hệ với trẻ"
                    required
                    error={errors[`guardians.${i}.relation`]}
                    hint={acc?.relation && acc.relation !== g.relation ? `Hồ sơ trẻ khác ghi: ${acc.relation} – kiểm tra lại` : undefined}
                  >
                    <select className="select" value={g.relation} onChange={(e) => setGuardian(i, 'relation', e.target.value)}>
                      <option value="">Chọn quan hệ</option>
                      {GUARDIAN_RELATIONS.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </IntakeField>
                  <IntakeField sheet={sheet} label="Email" error={errors[`guardians.${i}.email`]}>
                    <input
                      className="input"
                      type="email"
                      placeholder={acc ? '' : 'ten@example.com'}
                      value={shown.email}
                      readOnly={locked}
                      onChange={(e) => setGuardian(i, 'email', e.target.value)}
                      onBlur={() => onBlurField?.(`guardians.${i}.email`)}
                    />
                  </IntakeField>
                </Fields>
              </div>
              {acc && (childId || value.guardians.length === 1 || g.accountRecipient) && <AccountNotice account={acc} guardian={shown} />}
            </div>
          );
        })}
        {sheet && addGuardian}
      </div>
    </>
  );

  if (sheet)
    return (
      <div className="tr-intake tr-intake-cols">
        <div className="stack gap-5">
          <section aria-label="Thông tin của trẻ">{childBlock}</section>
          <section aria-label="Thông tin hành chính">
            <ChildProfileFields sheet value={value.profile} onChange={(profile) => set('profile', profile)} errors={errors} />
          </section>
        </div>
        <section aria-label="Phụ huynh / người giám hộ">{guardianBlock}</section>
      </div>
    );

  if (!split)
    return (
      <>
        {childBlock}
        {guardianBlock}
      </>
    );
  return (
    <div className="tr-info-split">
      <section className="tr-info-split__child">{childBlock}</section>
      <section className="tr-info-split__guardians">{guardianBlock}</section>
    </div>
  );
}
