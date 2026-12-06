import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, FileText, IdCard, MapPin, Pencil, Phone, RefreshCw, Trash2, Truck, UserRound } from '@/components/ui/icons';
import { useAuth } from '@/contexts/AuthContext';
import { useToast } from '@/contexts/ToastContext';
import { useSupplier } from '@/hooks/kitchen/useKitchen';
import { useSupplierReceipts } from '@/hooks/kitchen/useDryStock';
import { Breadcrumb, Button, ConfirmationModal, EmptyState, ErrorState, LoadingState } from '@/components';
import { ContractStatusBadge, ReceiptStatusBadge, SupplierStatusBadge } from '@/components/kitchen/KitchenBadges';
import { SupplierContractModal } from '@/components/kitchen/SupplierContractModal';
import { SupplierEditModal } from '@/components/kitchen/SupplierEditModal';
import { canEditSuppliers, deleteSupplier, saveSupplier, suppliersUseApi } from '@/services/kitchen/kitchenService';
import { canManageStock } from '@/utils/kitchen/kitchenPermissions';
import { supplierCrumbs } from '@/utils/kitchen/breadcrumbs';
import { clickableRowProps } from '@/utils/clickableRow';
import { formatDate } from '@/utils/format';
import { formatMoney } from '@/models/menu-planning/menuPlanningConstants';
import { SUPPLIER_STATUS } from '@/models/kitchen/kitchenConstants';
import '@/styles/modules/kitchen.css';

/** Chi tiết nhà cung cấp (BA 01 Detail): thông tin cơ bản và các phiếu nhập kho liên kết (chỉ xem). */
export default function SupplierDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const toast = useToast();
  const { data: s, loading, error, reload } = useSupplier(id);
  // Nối BE: phiếu lấy từ kho khô theo từng điểm trường; bản demo đi kèm dữ liệu NCC
  const apiMode = suppliersUseApi();
  const apiReceipts = useSupplierReceipts(id, apiMode);
  const [ask, setAsk] = useState(null);
  const [editing, setEditing] = useState(false);
  const [contracting, setContracting] = useState(false);
  const [actionError, setActionError] = useState('');
  const canManage = canEditSuppliers(user);
  // Phiếu nhập chỉ PHT mở được (route nhập kho dành cho PHT)
  const canOpenReceipt = canManageStock(user);

  const receipts = apiMode
    ? (apiReceipts.data || []).map((r) => ({
        id: r.id,
        date: r.receivedDate,
        campusName: r.campusName,
        itemCount: r.lines.length,
        total: r.totalValue,
        status: r.status,
        to: `/kitchen/stock-receipts/${r.id}`,
      }))
    : (s?.receipts || []).map((r) => ({
        id: r.id,
        code: r.code,
        date: r.date,
        campusName: r.campusName,
        itemCount: r.items.length,
        total: r.totalAmount,
        status: r.status,
        to: `/kitchen/stock-receipts/${r.id}/edit`,
      }));
  const receiptsPending = apiMode && (apiReceipts.loading || !apiReceipts.data) && !apiReceipts.error;
  const showCode = receipts.some((r) => r.code);

  const crumbs = supplierCrumbs(s?.name || 'Chi tiết');
  if (loading && !s) return <LoadingState />;
  if (error || !s)
    return (
      <div className="page">
        <Breadcrumb items={crumbs} />
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const active = s.status === SUPPLIER_STATUS.ACTIVE;
  // Ngừng dùng không bị chặn; còn hợp đồng hiệu lực thì hộp xác nhận nói rõ để PHT cân nhắc
  const contractInUse = ['ACTIVE', 'EXPIRING'].includes(s.contractStatus) && !!s.contractEnd;
  const toggle = async () => {
    try {
      await saveSupplier({ ...s, status: active ? SUPPLIER_STATUS.INACTIVE : SUPPLIER_STATUS.ACTIVE }, user);
      toast.success(active ? `Đã ngừng dùng ${s.name}.` : `Đã dùng lại ${s.name}.`);
      setActionError('');
    } catch (err) {
      setActionError(err.message);
    } finally {
      setAsk(null);
    }
  };
  const remove = async () => {
    try {
      await deleteSupplier({ id }, user);
      toast.success(`Đã xóa nhà cung cấp ${s.name}.`);
      navigate('/menu/suppliers');
    } catch (err) {
      setAsk(null);
      setActionError(err.message);
    }
  };

  // Trường nguồn dữ liệu không có (BE: mã số thuế; người chỉ xem không nhận CCCD) thì ẩn ô
  const facts = [
    { icon: UserRound, label: 'Người liên hệ', value: s.contactName },
    { icon: Phone, label: 'Số điện thoại', value: s.phone, href: s.phone ? `tel:${s.phone.replace(/\s/g, '')}` : undefined },
    { icon: IdCard, label: 'Mã số thuế', value: s.taxCode },
    { icon: IdCard, label: 'CCCD nhà cung cấp', value: s.idCard },
    { icon: MapPin, label: 'Địa chỉ', value: s.address, wide: true },
    ...(suppliersUseApi()
      ? [
          {
            icon: FileText,
            label: 'Hợp đồng',
            value:
              s.contractStart && s.contractEnd
                ? `${s.contractNo ? `${s.contractNo} · ` : ''}${formatDate(s.contractStart)} – ${formatDate(s.contractEnd)}`
                : '',
            wide: true,
          },
        ]
      : []),
  ].filter((f) => f.value !== undefined);

  return (
    <div className="page">
      <Breadcrumb items={crumbs} />
      <section className="card kb-sup-hero">
        <span className="kb-sup-hero__avatar" aria-hidden="true">
          <Truck size={26} />
        </span>
        <div className="kb-sup-hero__main">
          <div className="kb-sup-hero__title">
            <h1 className="page__title">{s.name}</h1>
            <SupplierStatusBadge status={s.status} size="lg" />
            {suppliersUseApi() && <ContractStatusBadge status={s.contractStatus} size="lg" />}
          </div>
          <div className="kb-sup-hero__meta">
            {s.code && <span className="td-tag td-tag--blue">{s.code}</span>}
            {!receiptsPending && !apiReceipts.error && (
              <span className="text-sm muted">{receipts.length} phiếu nhập kho từ nhà cung cấp này</span>
            )}
          </div>
        </div>
        {canManage && (
          <div className="kb-sup-hero__actions">
            {s.receiptCount === 0 && (
              <Button variant="outline-danger" icon={Trash2} onClick={() => setAsk('delete')}>
                Xóa
              </Button>
            )}
            <Button onClick={() => setAsk('toggle')}>{active ? 'Ngừng dùng' : 'Dùng lại'}</Button>
            {suppliersUseApi() && active && (
              <Button icon={RefreshCw} onClick={() => setContracting(true)}>
                Áp dụng hợp đồng mới
              </Button>
            )}
            <Button variant="primary" icon={Pencil} onClick={() => setEditing(true)}>
              Sửa nhà cung cấp
            </Button>
          </div>
        )}
      </section>
      {actionError && (
        <div className="alert alert--danger mb-16">
          <AlertTriangle size={18} />
          <div>{actionError}</div>
        </div>
      )}
      <ul className="kb-sup-facts" aria-label="Thông tin nhà cung cấp">
        {facts.map(({ icon: Icon, label, value, href, wide }) => (
          <li key={label} className={`kb-sup-fact ${wide ? 'kb-sup-fact--wide' : ''}`}>
            <span className="kb-sup-fact__icon" aria-hidden="true">
              <Icon size={18} />
            </span>
            <div className="kb-sup-fact__body">
              <span className="kb-sup-fact__label">{label}</span>
              <span className="kb-sup-fact__value">
                {!value ? <span className="muted">—</span> : href ? <a href={href}>{value}</a> : value}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <section className="card">
        <div className="card__header">
          <h2 className="card__title">Phiếu nhập kho từ nhà cung cấp này</h2>
          {!receiptsPending && !apiReceipts.error && <span className="text-sm muted">{receipts.length} phiếu · chỉ xem</span>}
        </div>
        {apiReceipts.error ? (
          <ErrorState error={apiReceipts.error} onRetry={apiReceipts.reload} />
        ) : receiptsPending ? (
          <LoadingState />
        ) : receipts.length === 0 ? (
          <EmptyState title="Chưa có phiếu nhập kho" description="Phiếu nhập chọn nhà cung cấp này sẽ hiện ở đây." />
        ) : (
          <div className="table-wrap">
            <table className="table table--grid">
              <thead>
                <tr>
                  {showCode && <th>Mã phiếu</th>}
                  <th>Ngày nhập</th>
                  <th>Điểm trường</th>
                  <th className="num">Số mặt hàng</th>
                  <th className="money">Tổng tiền</th>
                  <th className="center">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((r) => (
                  <tr key={r.id} {...(canOpenReceipt ? { className: 'row-click', ...clickableRowProps(() => navigate(r.to)) } : {})}>
                    {showCode && <td className="fw-600 text-primary">{r.code}</td>}
                    <td className={showCode ? undefined : 'fw-600 text-primary'}>{formatDate(r.date)}</td>
                    <td>{r.campusName}</td>
                    <td className="num">{r.itemCount}</td>
                    <td className="money nowrap">{formatMoney(r.total)}</td>
                    <td className="center">
                      <ReceiptStatusBadge status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
      <ConfirmationModal
        open={ask === 'toggle'}
        title={active ? 'Ngừng dùng nhà cung cấp' : 'Dùng lại nhà cung cấp'}
        message={
          active
            ? `Ngừng dùng "${s.name}"? Phiếu nhập mới không chọn được nhà cung cấp này; phiếu đã có vẫn giữ tên.${
                contractInUse
                  ? ` Nhà cung cấp còn hợp đồng ${s.contractNo ? `${s.contractNo} ` : ''}đến ${formatDate(s.contractEnd)}: thực phẩm đang lấy giá từ nhà cung cấp này cần đổi sang nhà cung cấp khác trước khi điều chỉnh giá mới.`
                  : ''
              }`
            : `Dùng lại "${s.name}" cho phiếu nhập mới?`
        }
        confirmLabel={active ? 'Ngừng dùng' : 'Dùng lại'}
        onConfirm={toggle}
        onClose={() => setAsk(null)}
      />
      <ConfirmationModal
        open={ask === 'delete'}
        danger
        title="Xóa nhà cung cấp"
        message={`Xóa "${s.name}" khỏi danh mục? Nhà cung cấp chưa có phiếu nhập nào.`}
        confirmLabel="Xóa nhà cung cấp"
        onConfirm={remove}
        onClose={() => setAsk(null)}
      />
      {contracting && <SupplierContractModal supplier={s} onClose={() => setContracting(false)} onSaved={() => reload({ silent: true })} />}
      {editing && <SupplierEditModal supplierId={id} onClose={() => setEditing(false)} onSaved={() => reload({ silent: true })} />}
    </div>
  );
}
