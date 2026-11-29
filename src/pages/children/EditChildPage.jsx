import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Save } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useChildDetail, useCitizenIdAccounts, useLatestProfileChanges } from '@/hooks/children/useChildRecords';
import { Breadcrumb } from '@/components/ui/Breadcrumb';
import { LoadingState, Spinner } from '@/components/ui/States';
import { StatusPage } from '@/components/ui/StatusPage';
import { FormField } from '@/components/form/FormField';
import { PhoneChangeModal } from '@/components/children/PhoneChangeModal';
import { ChildInfoFields } from '@/components/children/ChildInfoFields';
import { ChildAccessState } from '@/components/children/ChildAccessState';
import { submitProfileChange, updateChild, replaceChildPhoto, replaceGuardianPhoto } from '@/services/children/childrenService';
import { ProfileChangeNotice } from '@/components/children/ProfileChangeNotice';
import { PARENT_ACCOUNT_STATUS, PROFILE_CHANGE_KIND } from '@/models/children/childrenConstants';
import { emptyChildProfile } from '@/models/children/childProfile';
import { portraitFileError } from '@/utils/children/enrollmentPhotos';
import { saveProfilePhotos } from '@/utils/children/profilePhotos';
import { isDemoModule } from '@/services/demoSource';
import { hasErrors, validateChildInfo } from '@/utils/children/childrenValidation';
import { canEditChild, canProposeChildEdit } from '@/utils/children/childrenPermissions';
import { useChildYearLock } from '@/hooks/children/useChildYearLock';
import { YearLockedNotice } from '@/components/children/YearLockedNotice';
import { withGuardianAccounts } from '@/utils/children/childrenHelpers';
import { normalizeCitizenId } from '@/utils/citizenId';
import { childCrumb, childrenCrumbs } from '@/utils/children/breadcrumbs';
import '@/styles/modules/children.css';

export default function EditChildPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const yearLocked = useChildYearLock();
  const navigate = useNavigate();
  const { detail, loading, error, reload } = useChildDetail(id, { live: false });
  const [form, setForm] = useState(null);
  const [phoneGuardian, setPhoneGuardian] = useState(null);
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  // Thêm phụ huynh có CCCD trùng tài khoản có sẵn ⇒ tự điền theo tài khoản, khóa; lưu thì liên kết (user chốt 2026-10-23).
  const accountOf = useCitizenIdAccounts((form?.guardians || []).map((g) => g.idNumber));

  useEffect(() => {
    if (detail?.child) {
      const c = detail.child;
      setForm({
        photoUrl: c.photoUrl,
        fullName: c.fullName,
        dateOfBirth: c.dateOfBirth,
        gender: c.gender,
        guardians: c.guardians.map((g) => ({
          id: g.id,
          photoUrl: g.photoUrl,
          fullName: g.fullName,
          relation: g.relation,
          phone: g.phone,
          // G94-180/AUTH-21: SĐT đã lưu không sửa ở Sửa hồ sơ (đổi qua yêu cầu đổi SĐT); adapter bỏ trường này khi gửi
          savedPhone: g.phone,
          idNumber: g.idNumber || '',
          email: g.email || '',
        })),
        profile: { ...emptyChildProfile(), ...c.profile, gestationWeeks: c.profile?.gestationWeeks ?? '' },
      });
    }
  }, [detail]);

  const child = detail?.child;
  // BE:CHD-11 — GV được cấp quyền: lưu là gửi yêu cầu, hồ sơ đổi khi HT/PHT duyệt
  const proposing = !!child && !canEditChild(child, user) && canProposeChildEdit(child, user);
  // Bật lại trên BE sau khi hai API đổi ảnh trong PR 154 của BE được triển khai.
  const photoEditingEnabled = !proposing && isDemoModule('children');
  const { changes } = useLatestProfileChanges(id, { enabled: proposing });
  const crumbs = childrenCrumbs(childCrumb(child), 'Sửa hồ sơ');

  if (loading || (!error && !form))
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <LoadingState />
      </div>
    );
  if (error)
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <ChildAccessState error={error} onRetry={reload} />
      </div>
    );
  // Năm đã kết thúc hoặc năm sắp diễn ra chưa tới ngày mở chuẩn bị (CFG-YR-01, CHD-12): không sửa hồ sơ
  if (yearLocked)
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <h1 className="page__title">Sửa hồ sơ trẻ</h1>
        <YearLockedNotice action="Sửa hồ sơ" subject="hồ sơ trẻ" />
      </div>
    );
  if (!canEditChild(child, user) && !proposing)
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <h1 className="page__title">Sửa hồ sơ trẻ</h1>
        <StatusPage
          kind="403"
          title="Bạn không có quyền sửa hồ sơ này"
          description="Chỉ Hiệu trưởng, Phó hiệu trưởng của điểm trường, hoặc giáo viên lớp được Hiệu trưởng cấp quyền mới sửa được hồ sơ trẻ."
        />
      </div>
    );

  const withAccount = child.guardians.filter((g) => g.accountStatus && g.accountStatus !== PARENT_ACCOUNT_STATUS.NOT_ACTIVATED);
  // Phụ huynh đã có tài khoản: sửa được thông tin (tài khoản đổi theo, user chốt 2026-10-28) nhưng không xóa ở form.
  const accountPhones = withAccount.map((g) => g.phone);
  const accountIds = withAccount.filter((g) => g.idNumber).map((g) => normalizeCitizenId(g.idNumber));

  const effective = { ...form, guardians: withGuardianAccounts(form.guardians, accountOf) };

  const save = async () => {
    const errs = validateChildInfo(effective, { requireRecipient: false });
    if (photoEditingEnabled) {
      if (form.photoFile && portraitFileError(form.photoFile)) errs.photo = portraitFileError(form.photoFile);
      form.guardians.forEach((g, i) => {
        if (g.photoFile && portraitFileError(g.photoFile)) errs[`guardians.${i}.photo`] = portraitFileError(g.photoFile);
      });
    }
    if (!reason.trim()) errs.reason = 'Nhập lý do chỉnh sửa hồ sơ';
    setErrors(errs);
    if (hasErrors(errs)) return;
    setBusy(true);
    try {
      // savedPhone chỉ để khóa ô SĐT trên form, không gửi đi
      const { photoFile: _photoFile, photoUrl: _photoUrl, ...profile } = effective;
      const child = {
        ...profile,
        guardians: effective.guardians.map(({ savedPhone: _savedPhone, photoFile: _file, photoUrl: _url, ...g }) => g),
      };
      if (proposing) {
        await submitProfileChange(id, { kind: PROFILE_CHANGE_KIND.PROFILE, profile: { child, reason } }, user);
        toast.success('Đã gửi yêu cầu sửa hồ sơ. Hồ sơ đổi sau khi Hiệu trưởng hoặc Phó hiệu trưởng duyệt.');
        navigate(`/children/${id}`);
        return;
      }
      const saved = await updateChild(id, { child, reason }, user);
      if (photoEditingEnabled) await saveProfilePhotos(id, form, saved, reason, user, { replaceChildPhoto, replaceGuardianPhoto });
      // Đổi SĐT phụ huynh đã có tài khoản ⇒ BE đổi tên đăng nhập, gửi mật khẩu mới qua SMS (user chốt 2026-10-28).
      (saved.accountChanges || [])
        .filter((c) => c.phoneChanged)
        .forEach((c) =>
          c.smsStatus === 'FAILED'
            ? toast.warning(
                `Tên đăng nhập của ${c.fullName} đã đổi sang ${c.phone} nhưng chưa gửi được SMS mật khẩu; gửi lại ở màn Tài khoản phụ huynh.`,
              )
            : toast.success(`Tên đăng nhập của ${c.fullName} đổi sang ${c.phone}; mật khẩu tạm mới đã gửi qua SMS tới số này.`),
        );
      toast.success('Đã lưu thay đổi hồ sơ.');
      navigate(`/children/${id}`);
    } catch (err) {
      if (err.details) setErrors(err.details);
      if (err.photoField)
        setForm((value) => ({ ...value, photoFile: null, guardians: value.guardians.map((g) => ({ ...g, photoFile: null })) }));
      toast.error(err, 'Không lưu được hồ sơ');
    } finally {
      setBusy(false);
    }
  };

  const change = (v) => {
    setForm(v);
    const now = validateChildInfo({ ...v, guardians: withGuardianAccounts(v.guardians, accountOf) }, { requireRecipient: false });
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => k === 'reason' || now[k])));
  };

  // Màn dài: cùng một cặp nút ở đầu trang và cuối trang để điền tới đâu cũng lưu được, không cần thanh nổi
  const actions = (
    <>
      <button type="button" className="btn wizard-actions__back" onClick={() => navigate(`/children/${id}`)} disabled={busy}>
        <ArrowLeft size={16} /> Hủy
      </button>
      <button type="button" className="btn btn--primary" onClick={save} disabled={busy}>
        {busy ? <Spinner small /> : <Save size={16} />} {proposing ? 'Gửi yêu cầu duyệt' : 'Lưu thay đổi'}
      </button>
    </>
  );

  return (
    <div className="page">
      <Breadcrumb items={crumbs} />
      <div className="page__head">
        <div>
          <h1 className="page__title">Sửa hồ sơ: {child.fullName}</h1>
          <p className="muted text-sm">
            {child.fullName} · {child.code}
          </p>
        </div>
        <div className="page__actions">{actions}</div>
      </div>
      {proposing && <ProfileChangeNotice changes={changes} kind={PROFILE_CHANGE_KIND.PROFILE} />}
      {/* Cùng bố cục bảng của bước 1 Tiếp nhận trẻ (user yêu cầu 2026-11-11): trẻ + hành chính | phụ huynh, hẹp thì 1 cột;
          dạng ô nhập rời cũ dồn cả khối vào cột ảnh 192px khi màn sửa không có ảnh. */}
      <section className="card wizard-card">
        <div className="tr-step-head">
          <div className="stack gap-1">
            <h2 className="card__title">Thông tin hồ sơ</h2>
          </div>
        </div>
        <ChildInfoFields
          sheet
          photosEnabled={!proposing}
          photosReadOnly={!photoEditingEnabled}
          photoChangeLabel="Đổi ảnh"
          disabled={busy}
          value={form}
          onChange={change}
          errors={errors}
          accountGuardianPhones={accountPhones}
          accountGuardianIds={accountIds}
          accountOf={accountOf}
          childId={id}
          onPhoneChange={setPhoneGuardian}
        />
      </section>
      <section className="card wizard-card">
        <FormField label="Lý do chỉnh sửa" required error={errors.reason}>
          <textarea
            className="textarea"
            rows={2}
            maxLength={300}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (e.target.value.trim()) setErrors(({ reason: _r, ...rest }) => rest);
            }}
          />
        </FormField>
      </section>
      {phoneGuardian && <PhoneChangeModal childId={id} guardian={phoneGuardian} onClose={() => setPhoneGuardian(null)} />}
      <div className="page-actions">{actions}</div>
    </div>
  );
}
