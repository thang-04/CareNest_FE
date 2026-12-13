import { useState } from 'react';
import {
  Plus,
  Save,
  Send,
  Trash2,
  Printer,
  Info,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  XCircle,
  Inbox,
} from '@/components/ui/icons';
import * as AppIcons from '@/components/ui/icons';
import { NotificationItem, NotificationSkeleton } from '@/components/ui/NotificationItem';
import { useToast } from '@/contexts/ToastContext';
import { useAiRun } from '@/hooks/useAiRun';
import { LottiePlayer } from '@/components/ui/LottiePlayer';
import {
  Breadcrumb,
  LockNote,
  PageHeader,
  Modal,
  ConfirmationModal,
  LoadingState,
  EmptyState,
  ErrorState,
  SubmitOverlay,
  AiWorkingOverlay,
  Spinner,
  SearchSelect,
  StatusBadge,
  STATUS_TONES,
  ProgressBar,
  Logo,
  LogoFull,
  FileUploader,
  ImageUploader,
  Avatar,
  ProgressSteps,
  Stepper,
  Pagination,
  RowActions,
  StatusPage,
  Button,
  PageToolbar,
  Checkbox,
  DataTable,
  RichBody,
  DecimalField,
  TextField,
  SelectField,
  LABELS,
  PrintHeader,
  PrintSignRow,
  PrintPaperFit,
} from '@/components';
import './ui-kit.css';
import { NutritionPrimitivesDemo } from '@/components/ui/NutritionPrimitivesDemo';
import { Tabs } from '@/components/ui/Tabs';
import { StatCard } from '@/components/ui/StatCard';
import { CampusFilter } from '@/components/ui/CampusFilter';
const COLOR_GROUPS = [
  {
    title: 'Primitive — xanh thương hiệu (700 = logo)',
    tokens: [
      '--blue-50',
      '--blue-100',
      '--blue-200',
      '--blue-300',
      '--blue-400',
      '--blue-500',
      '--blue-600',
      '--blue-700',
      '--blue-800',
      '--blue-900',
    ],
  },
  {
    title: 'Primitive — mint (accent) & sky',
    tokens: ['--mint-50', '--mint-100', '--mint-300', '--mint-500', '--mint-700', '--sky-300', '--sky-400'],
  },
  {
    title: 'Primitive — neutral',
    tokens: [
      '--neutral-0',
      '--neutral-25',
      '--neutral-50',
      '--neutral-100',
      '--neutral-200',
      '--neutral-300',
      '--neutral-400',
      '--neutral-500',
      '--neutral-600',
      '--neutral-700',
      '--neutral-800',
      '--neutral-900',
    ],
  },
  {
    title: 'Semantic — hành động',
    tokens: [
      '--color-primary',
      '--color-primary-hover',
      '--color-primary-soft',
      '--color-primary-border',
      '--color-accent',
      '--color-accent-strong',
      '--color-accent-soft',
    ],
  },
  {
    title: 'Semantic — trạng thái',
    tokens: [
      '--color-success',
      '--color-success-bg',
      '--color-warning',
      '--color-warning-bg',
      '--color-danger',
      '--color-danger-bg',
      '--color-info',
      '--color-info-bg',
      '--purple',
      '--teal',
    ],
  },
  {
    title: 'Semantic — chữ, viền, nền',
    tokens: [
      '--color-text',
      '--color-text-secondary',
      '--color-text-muted',
      '--color-border',
      '--color-border-strong',
      '--color-bg',
      '--color-surface',
      '--color-surface-muted',
      '--color-secondary',
    ],
  },
];
const RADIUS_TOKENS = ['--radius-xs', '--radius-sm', '--radius-md', '--radius-lg', '--radius-xl', '--radius-full'];
const SHADOW_TOKENS = ['--shadow-xs', '--shadow-sm', '--shadow-md', '--shadow-lg', '--shadow-xl'];
const SPACE_TOKENS = [
  '--space-1',
  '--space-2',
  '--space-2-5',
  '--space-3',
  '--space-3-5',
  '--space-4',
  '--space-5',
  '--space-6',
  '--space-8',
  '--space-10',
  '--space-12',
  '--space-16',
];
// Câu có đủ dấu tiếng Việt để kiểm tra font hiển thị đúng
const VI_SAMPLE = 'Hiệu trưởng, Phó hiệu trưởng, Tổ trưởng — ỹ ữ ặ ộ ở ợ ẫ ễ ờ ự Ằ Ẵ Ổ Ữ';
const TONE_MEANING = {
  gray: 'Nháp, đã hủy, không hoạt động',
  orange: 'Đang chờ người khác (chờ bàn giao, chờ kiểm kê)',
  blue: 'Đang thực hiện',
  purple: 'Chờ duyệt / phê duyệt / chênh lệch',
  red: 'Cần xử lý, bị từ chối, yêu cầu làm lại',
  green: 'Hoàn thành, đã duyệt',
  teal: 'Nhãn thông tin (vai trò)',
};
const tokenValue = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
function Section({ id, title, children, code }) {
  return (
    <section className="card uikit-section" id={id}>
      <div className="card__header">
        <div className="card__title">{title}</div>
        <a href={`#${id}`} className="muted text-sm">
          #{id}
        </a>
      </div>
      <div className="card__body">
        {children}
        {code && (
          <pre className="uikit-code">
            <code>{code.trim()}</code>
          </pre>
        )}
      </div>
    </section>
  );
}
const DEMO_ROWS = [
  { id: 1, code: 'NCC-01', name: 'Rau sạch Thượng Hồng', status: 'Đang dùng' },
  { id: 2, code: 'NCC-02', name: 'Thực phẩm An Lành', status: 'Tạm ngưng' },
];
const DEMO_COLUMNS = [
  { key: 'code', header: 'Mã', className: 'center' },
  { key: 'name', header: 'Tên nhà cung cấp' },
  { key: 'status', header: 'Trạng thái', className: 'center' },
];
const NAV = [
  ['primitives', 'Component nền (dùng cho màn mới)'],
  ['colors', 'Màu sắc'],
  ['typography', 'Chữ'],
  ['scales', 'Khoảng cách, bo góc, đổ bóng'],
  ['icons', 'Icon'],
  ['buttons', 'Nút'],
  ['locks', 'Chỉ xem & nút khóa có lý do'],
  ['forms', 'Form'],
  ['status', 'Trạng thái'],
  ['alerts', 'Thông báo'],
  ['table', 'Bảng & thẻ'],
  ['states', 'Loading / Empty / Error'],
  ['notifications', 'Dòng thông báo'],
  ['tabs', 'Tab & chọn điểm trường'],
  ['flow', 'Tiến trình & phân trang'],
  ['overlays', 'Modal & Toast'],
  ['domain', 'Chữ ký, upload, mục minh họa'],
  ['brand', 'Logo'],
];

/** Living style guide: every shared token / component with a copy-paste snippet. */
const loadDocumentScan = () => import('@/assets/lottie/document-scan.json');
const minutesAgo = (m) => new Date(Date.now() - m * 60000).toISOString();
const KIT_NOTIFICATIONS = [
  {
    id: 'k1',
    type: 'LEADER_REMINDER',
    title: 'Sổ báo ăn chưa xác nhận',
    message: 'Đã quá giờ chốt, sổ báo ăn hôm nay chưa xác nhận.',
    read: false,
    createdAt: minutesAgo(5),
  },
  {
    id: 'k2',
    type: 'MENU_PUBLISHED',
    title: 'Thực đơn tuần đã công bố',
    message: 'Thực đơn tuần tới đã được công bố.',
    read: false,
    createdAt: minutesAgo(90),
  },
  {
    id: 'k3',
    type: 'MEAL_COUNT',
    title: 'Sĩ số suất ăn đã xác nhận',
    message: 'Hai điểm trường đã xác nhận sĩ số.',
    read: true,
    createdAt: minutesAgo(180),
  },
];
export default function UiKitPage() {
  const toast = useToast();
  const ai = useAiRun();
  const [aiKind, setAiKind] = useState('writing');
  const demoAi = (kind) => {
    setAiKind(kind);
    ai.run(() => new Promise((resolve) => setTimeout(resolve, 2400)));
  };
  const [modal, setModal] = useState(false);
  const [decimal, setDecimal] = useState('3.5');
  const [demoTab, setDemoTab] = useState('week');
  const [demoCampus, setDemoCampus] = useState('');
  const [confirm, setConfirm] = useState(false);
  const [select, setSelect] = useState(null);
  const [files, setFiles] = useState([]);
  const [images, setImages] = useState([]);
  const [step, setStep] = useState(1);
  const [page, setPage] = useState(1);
  return (
    <div className="page">
      <Breadcrumb
        items={[
          {
            label: 'Trang chủ',
            to: '/',
          },
          {
            label: 'Thư viện giao diện (UI Kit)',
          },
        ]}
      />
      <h1 className="page__title">Thư viện giao diện CareNest</h1>
      <div className="alert alert--info mb-16">
        <Info size={18} />
        <div>
          Trang dành cho developer. Mọi màn hình mới phải dùng lại các token và component dưới đây. Quy ước chi tiết: <code>DESIGN.md</code>{' '}
          ở thư mục gốc.
        </div>
      </div>

      <nav className="uikit-nav">
        {NAV.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="btn btn--sm">
            {label}
          </a>
        ))}
      </nav>

      <div
        className="stack"
        style={{
          gap: 16,
        }}
      >
        <Section
          id="primitives"
          title="Component nền — màn mới và màn đang sửa bắt buộc dùng"
          code={`import { ListPage, DataTable, Button, TextField, SelectField, LABELS } from '@/components';

<ListPage crumbs={crumbs} title="Nhà cung cấp" filters={<div className="filter-bar">…</div>}>
  <DataTable columns={columns} rows={data} loading={loading} error={error} onRetry={reload}
    empty={{ title: 'Chưa có nhà cung cấp nào' }} onRowClick={open}
    page={page} onPageChange={setPage} pageSize={10} unit="nhà cung cấp" />
</ListPage>

<Button variant="primary" type="submit" loading={saving} icon={Save}>{LABELS.save}</Button>
<TextField label="Tên" required value={name} onChange={…} error={errors.name} />
<DecimalField label="Số lượng (kg)" value={qty} onChange={(v) => setQty(v)} />`}
        >
          <div className="row gap-2 mb-16">
            <Button variant="primary" icon={Plus}>
              {LABELS.add}
            </Button>
            <Button icon={Save} loading>
              {LABELS.saving}
            </Button>
            <Button variant="danger" size="sm" icon={Trash2}>
              {LABELS.delete}
            </Button>
            <Button disabled>{LABELS.cancel}</Button>
            <Button variant="icon" aria-label={LABELS.delete}>
              <Trash2 size={16} aria-hidden />
            </Button>
            <Button variant="link">Hiện phiên bản cũ</Button>
            <label className="row gap-2">
              <Checkbox defaultChecked />
              <span>Ô tích (Checkbox)</span>
            </label>
          </div>
          <div className="row gap-2 mb-16">
            <TextField label="Tên nhà cung cấp" required defaultValue="" error="Nhập tên nhà cung cấp" />
            <DecimalField label="Số lượng (kg)" hint="Gõ 3,5 hoặc 3.5" value={decimal} onChange={setDecimal} />
            <SelectField
              label="Trạng thái"
              defaultValue=""
              placeholder="Tất cả trạng thái"
              options={[{ value: 'ACTIVE', label: 'Đang dùng' }]}
            />
          </div>
          <DataTable columns={DEMO_COLUMNS} rows={DEMO_ROWS} empty={{ title: LABELS.noResults }} />
          <div className="mt-16">
            <div className="subsection-title">Nội dung có định dạng (RichBody)</div>
            <RichBody html="<p>Thông báo <strong>quan trọng</strong></p><ul><li>Họp phụ huynh</li></ul>" text="Thông báo quan trọng" />
          </div>
        </Section>
        <Section
          id="colors"
          title="Màu sắc (design tokens)"
          code={`/* Chỉ dùng biến, không viết mã màu trực tiếp */\n.my-box { color: var(--text-2); background: var(--primary-25); border: 1px solid var(--border); }`}
        >
          {COLOR_GROUPS.map((g) => (
            <div key={g.title} className="mb-16">
              <div className="subsection-title">{g.title}</div>
              <div className="uikit-swatches">
                {g.tokens.map((t) => (
                  <div key={t} className="uikit-swatch">
                    <div
                      className="uikit-swatch__color"
                      style={{
                        background: `var(${t})`,
                      }}
                    />
                    <code>{t}</code>
                    <span className="muted">{tokenValue(t)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Section>

        <Section
          id="typography"
          title="Chữ"
          code={`<h1 className="page__title">Tiêu đề trang</h1>\n<h2 className="section-title">Tiêu đề khối</h2>\n<div className="subsection-title">Tiêu đề nhỏ</div>\n<span className="muted">Chữ phụ</span>`}
        >
          <div
            className="page__title"
            style={{
              margin: 0,
            }}
          >
            Tiêu đề trang – 28px / 700
          </div>
          <div className="section-title">Tiêu đề khối – 18px / 600</div>
          <div className="subsection-title">Tiêu đề nhỏ – 15px / 600</div>
          <p
            style={{
              margin: '4px 0',
            }}
          >
            Nội dung – 14px / 400, font Be Vietnam Pro
          </p>
          <p
            className="text-2"
            style={{
              margin: '4px 0',
            }}
          >
            Chữ phụ .text-2
          </p>
          <p
            className="muted"
            style={{
              margin: '4px 0',
            }}
          >
            Chữ mờ .muted
          </p>
          <div className="subsection-title mt-16">Kiểm tra dấu tiếng Việt</div>
          <div className="uikit-vi-sample">
            {[400, 500, 600, 700].map((w) => (
              <p
                key={w}
                style={{
                  fontWeight: w,
                }}
              >
                {w} · {VI_SAMPLE}
              </p>
            ))}
            <p className="uikit-vi-sample__lg">{VI_SAMPLE}</p>
          </div>
        </Section>

        <Section
          id="scales"
          title="Khoảng cách, bo góc, đổ bóng"
          code={`.my-card { padding: var(--space-6); border-radius: var(--card-radius); box-shadow: var(--card-shadow); }\n.my-row { display: flex; gap: var(--space-3); }`}
        >
          <div className="subsection-title">Khoảng cách</div>
          <div className="uikit-scale">
            {SPACE_TOKENS.map((t) => (
              <div key={t} className="uikit-scale__row">
                <code>{t}</code>
                <span
                  className="uikit-scale__bar"
                  style={{
                    width: `var(${t})`,
                  }}
                />
                <span className="muted">{tokenValue(t)}</span>
              </div>
            ))}
          </div>
          <div className="subsection-title mt-16">Bo góc</div>
          <div className="uikit-swatches">
            {RADIUS_TOKENS.map((t) => (
              <div key={t} className="uikit-swatch">
                <div
                  className="uikit-tile"
                  style={{
                    borderRadius: `var(${t})`,
                  }}
                />
                <code>{t}</code>
                <span className="muted">{tokenValue(t)}</span>
              </div>
            ))}
          </div>
          <div className="subsection-title mt-16">Đổ bóng</div>
          <div className="uikit-swatches">
            {SHADOW_TOKENS.map((t) => (
              <div key={t} className="uikit-swatch">
                <div
                  className="uikit-tile uikit-tile--surface"
                  style={{
                    boxShadow: `var(${t})`,
                  }}
                />
                <code>{t}</code>
              </div>
            ))}
          </div>
        </Section>

        <Section
          id="icons"
          title={`Icon (Tabler, ${Object.keys(AppIcons).length} icon)`}
          code={`import { Save, Trash2 } from '@/components/ui/icons';
<Save size={16} />   // icon mới: thêm một dòng ở src/components/ui/icons.js`}
        >
          <div className="uikit-icons">
            {Object.entries(AppIcons).map(([name, Icon]) => (
              <div key={name} className="uikit-icons__item" title={name}>
                <Icon size={22} />
                <span>{name}</span>
              </div>
            ))}
          </div>
        </Section>

        <Section
          id="buttons"
          title="Nút"
          code={`<button className="btn btn--primary"><Send size={16} /> Gửi phiếu</button>\n<button className="btn">Quay lại</button>\n<button className="btn btn--outline-danger"><Trash2 size={16} /> Xóa</button>\n<button className="btn btn--primary btn--sm">Nhỏ</button>  <button className="btn btn--primary btn--lg">Lớn</button>`}
        >
          <div className="row row--wrap">
            <button className="btn btn--primary">
              <Send size={16} /> Gửi phiếu (primary)
            </button>
            <button className="btn">Quay lại (default)</button>
            <button className="btn btn--outline-primary">
              <Printer size={16} /> In phiếu
            </button>
            <button className="btn btn--warning">Yêu cầu điều chỉnh</button>
            <button className="btn btn--danger">Hủy phiếu</button>
            <button className="btn btn--outline-danger">
              <Trash2 size={16} /> Xóa
            </button>
            <button className="btn btn--success">Hoàn thành</button>
            <button className="btn btn--ghost">Ghost</button>
            <button className="btn btn--primary" disabled>
              Disabled
            </button>
            <button className="btn btn--primary">
              <Spinner small /> Đang gửi...
            </button>
          </div>
          <div className="row row--wrap mt-12">
            <button className="btn btn--primary btn--sm">
              <Plus size={15} /> Nhỏ (sm)
            </button>
            <button className="btn btn--primary">
              <Save size={16} /> Thường
            </button>
            <button className="btn btn--primary btn--lg">Lớn (lg)</button>
          </div>
          <div className="alert alert--warning mt-12 text-sm">
            <AlertTriangle size={16} />
            <div>
              Nhãn nút bắt đầu bằng <b>động từ</b> (Gửi phiếu, Xác nhận nhận, Lưu nháp). Không dùng “OK”, “Submit”. Mỗi vùng hành động (đầu
              trang, chân trang, modal) chỉ 1 nút primary; In / Xuất luôn là nút thường.
            </div>
          </div>
        </Section>

        <Section
          id="locks"
          title="Chỉ xem & nút khóa có lý do"
          code={`<PageHeader title="Phiếu nhập kho" readOnly actions={<Button variant="primary" disabledReason="Bạn chỉ có quyền xem phiếu của Cơ sở 2. Cần lập: nhờ Hiệu trưởng cấp quyền.">Lập phiếu nhập</Button>} />

<div>
  <strong>Điểm danh · Chồi 1</strong>
  <LockNote kind="overdue">Quá hạn 08:30 — chờ Hiệu trưởng mở lại điểm danh</LockNote>
</div>
<Button variant="primary" disabledReason="Quá giờ khóa 08:30">Lưu điểm danh</Button>

<LockNote kind="notYet">…</LockNote>  <LockNote kind="locked">…</LockNote>`}
        >
          <div className="uikit-lock-demo">
            <PageHeader
              title="Phiếu nhập kho"
              subtitle="Thiếu quyền ghi cả màn: nhãn tĩnh, nút chính khóa, lý do ở bóng chữ (rê chuột, Tab tới hoặc chạm). Nút trên từng dòng ẩn."
              readOnly
              actions={
                <Button
                  variant="primary"
                  icon={Plus}
                  disabledReason="Bạn chỉ có quyền xem phiếu của Cơ sở 2. Cần lập: nhờ Hiệu trưởng cấp quyền ở màn Phân quyền."
                >
                  Lập phiếu nhập
                </Button>
              }
            />
          </div>
          <div className="uikit-lock-list mt-12">
            <div className="uikit-lock-item">
              <div>
                <strong>Xác nhận suất ăn · Chồi 1</strong>
                <LockNote kind="notYet">Mở lúc 07:00 ngày 20/11/2026</LockNote>
              </div>
              <Button variant="primary" disabledReason="Chưa đến giờ xác nhận suất (07:00).">
                Xác nhận
              </Button>
            </div>
            <div className="uikit-lock-item">
              <div>
                <strong>Điểm danh · Chồi 1</strong>
                <LockNote kind="overdue">Quá hạn 08:30 — chờ Hiệu trưởng hoặc Phó hiệu trưởng mở lại điểm danh</LockNote>
              </div>
              <Button variant="primary" disabledReason="Quá giờ khóa 08:30.">
                Lưu điểm danh
              </Button>
            </div>
            <div className="uikit-lock-item">
              <div>
                <strong>Phiếu nhập 16/10/2026</strong>
                <LockNote kind="locked">Không hủy được: thực phẩm của phiếu đã được xuất dùng</LockNote>
              </div>
              <Button variant="danger" disabledReason="Thực phẩm của phiếu đã được xuất dùng.">
                Hủy phiếu
              </Button>
            </div>
          </div>
          <div className="alert alert--info mt-12 text-sm">
            <Info size={16} />
            <div>
              Thiếu quyền cả màn ⇒ <b>PageHeader readOnly</b> + nút chính <b>disabledReason</b>; nút trên dòng ẩn. Có quyền nhưng chưa đến
              hạn / quá hạn / đã khóa ⇒ <b>LockNote</b> dưới tên mục + nút giữ tên, <b>disabledReason</b> ngắn. Giờ, hạn, lý do lấy từ BE.
            </div>
          </div>
        </Section>

        <Section
          id="forms"
          title="Form"
          code={`<div className="field">\n  <label className="field__label" htmlFor="x">Lý do<span className="req">*</span></label>\n  <input id="x" className={\`input \${error ? 'input--error' : ''}\`} />\n  {error && <span className="field__error">{error}</span>}\n</div>\n\n<div className="form-row">  /* nhãn bên trái, ô bên phải */\n  <label className="form-row__label">Ngày lập</label>\n  <div className="form-row__control"><input className="input" type="date" /></div>\n</div>`}
        >
          <div className="grid-3">
            <div className="field">
              <label className="field__label" htmlFor="uk-input">
                Ô nhập<span className="req">*</span>
              </label>
              <input id="uk-input" className="input" placeholder="Nhập nội dung..." />
              <span className="field__hint">Gợi ý định dạng đặt ở đây</span>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="uk-err">
                Ô báo lỗi
              </label>
              <input id="uk-err" className="input input--error" defaultValue="0" />
              <span className="field__error">Số lượng phải lớn hơn 0</span>
            </div>
            <div className="field">
              <label className="field__label" htmlFor="uk-select">
                Select
              </label>
              <select id="uk-select" className="select">
                <option>Campus 1</option>
                <option>Campus 2</option>
              </select>
            </div>
            <div className="field">
              <span className="field__label">SearchSelect (có tìm kiếm)</span>
              <SearchSelect
                value={select}
                onChange={setSelect}
                placeholder="Chọn giáo viên..."
                options={[
                  {
                    value: 'a',
                    label: 'Nguyễn Văn An',
                  },
                  {
                    value: 'b',
                    label: 'Trần Thị Mai',
                  },
                ]}
              />
            </div>
            <div className="field">
              <span className="field__label">SearchSelect variant=&quot;icon&quot; (Thay món)</span>
              <SearchSelect
                variant="icon"
                icon={ArrowLeftRight}
                ariaLabel="Thay Cơm tẻ"
                heading="Thay Cơm tẻ · Cơm"
                onChange={() => toast.info('Đã chọn món thay')}
                options={[
                  { value: 'x', label: 'Cơm gạo lứt' },
                  { value: 'y', label: 'Cơm nếp' },
                ]}
              />
            </div>
            <div className="field">
              <label className="field__label" htmlFor="uk-text">
                Textarea
              </label>
              <textarea id="uk-text" className="textarea" rows={2} />
            </div>
          </div>
          <div
            className="row row--wrap mt-12"
            style={{
              gap: 20,
            }}
          >
            <label className="checkbox">
              <input type="checkbox" defaultChecked /> Checkbox
            </label>
          </div>
        </Section>

        <Section
          id="status"
          title="Trạng thái (StatusBadge)"
          code={`// 1 status = 1 tông màu theo quy ước bên dưới\nexport const MyStatusBadge = createStatusBadge(\n  { DRAFT: ['gray', FileEdit], PENDING: ['orange', Clock], DONE: ['green', CheckCircle2] },\n  MY_STATUS_LABELS,\n);\n<MyStatusBadge status={item.status} />`}
        >
          <div className="table-wrap mb-16">
            <table className="table table--compact table--grid">
              <thead>
                <tr>
                  <th>Tông</th>
                  <th>Ý nghĩa (dùng thống nhất cho mọi module)</th>
                </tr>
              </thead>
              <tbody>
                {STATUS_TONES.map((t) => (
                  <tr key={t}>
                    <td className="center">
                      <StatusBadge tone={t} label={t} />
                    </td>
                    <td>{TONE_MEANING[t]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="subsection-title">Ví dụ đang dùng</div>
          <div className="row row--wrap mb-8"></div>
          <div className="row row--wrap mb-8"></div>
          <div className="row row--wrap mb-8"></div>
          <div className="row row--wrap"></div>
          <div
            className="mt-12"
            style={{
              maxWidth: 320,
            }}
          >
            <ProgressBar value={7} total={10} />
            <ProgressBar value={7} total={10} ended />
            <ProgressBar value={10} total={10} />
            <ProgressBar value={0} total={0} />
          </div>
        </Section>

        <Section
          id="alerts"
          title="Thông báo trong trang"
          code={`<div className="alert alert--warning"><AlertTriangle size={18} /><div>Nội dung</div></div>`}
        >
          <div
            className="stack"
            style={{
              gap: 8,
            }}
          >
            <div className="alert alert--info">
              <Info size={18} />
              <div>
                <b>info</b> – hướng dẫn, giải thích quy trình
              </div>
            </div>
            <div className="alert alert--success">
              <CheckCircle2 size={18} />
              <div>
                <b>success</b> – kết quả tốt, đã hoàn tất
              </div>
            </div>
            <div className="alert alert--warning">
              <AlertTriangle size={18} />
              <div>
                <b>warning</b> – cần chú ý, có hệ quả (khóa dữ liệu…)
              </div>
            </div>
            <div className="alert alert--danger">
              <XCircle size={18} />
              <div>
                <b>danger</b> – lỗi, bị chặn, cần xử lý ngay
              </div>
            </div>
            <div className="alert alert--purple">
              <Info size={18} />
              <div>
                <b>purple</b> – việc chờ duyệt / chênh lệch
              </div>
            </div>
          </div>
        </Section>

        <Section
          id="table"
          title="Bảng & thẻ"
          code={`<div className="card card--soft-header">\n  <div className="card__header"><div className="card__title">Tiêu đề</div></div>\n  <div className="card__body">\n    <div className="table-wrap"><table className="table table--grid">...</table></div>\n  </div>\n</div>\n\n/* Cột Thao tác: ≤2 icon + menu "…" (Xóa luôn vào menu, có hỏi lại) */\n<td className="cell--actions">\n  <RowActions view={{ to }} edit={{ to }} name={row.name}\n    menu={[{ label: 'Xóa', icon: Trash2, danger: true, onClick: remove,\n             confirm: { title: 'Xóa mục minh họa?', message: '...' } }]} />\n</td>`}
        >
          <div className="card card--soft-header">
            <div className="card__header">
              <div className="card__title">Danh sách mục minh họa</div>
            </div>
            <div className="card__body">
              <div className="table-wrap">
                <table className="table table--grid">
                  <thead>
                    <tr>
                      <th className="num">STT</th>
                      <th>Mã</th>
                      <th>Tên mục minh họa</th>
                      <th className="center">Số lượng</th>
                      <th className="center">Tình trạng</th>
                      <th className="cell--actions">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="center">1</td>
                      <td>DEMO001</td>
                      <td>Bàn học mầm non</td>
                      <td className="center">5</td>
                      <td className="center">
                        <StatusBadge tone="green" label="Đang hoạt động" />
                      </td>
                      <td className="cell--actions">
                        <RowActions
                          view={{
                            onClick: () => toast.info('Xem Bàn học mầm non'),
                          }}
                          edit={{
                            onClick: () => toast.info('Sửa Bàn học mầm non'),
                          }}
                          name="Bàn học mầm non"
                          menu={[
                            {
                              label: 'In nhãn',
                              icon: Printer,
                              onClick: () => toast.info('In nhãn'),
                            },
                            {
                              label: 'Xóa',
                              icon: Trash2,
                              danger: true,
                              onClick: () => toast.success('Đã xóa (minh họa)'),
                              confirm: {
                                title: 'Xóa mục minh họa?',
                                message: 'Dữ liệu minh họa, không lưu.',
                              },
                            },
                          ]}
                        />
                      </td>
                    </tr>
                    <tr>
                      <td className="center">2</td>
                      <td>DEMO002</td>
                      <td>Ghế nhựa</td>
                      <td className="center">10</td>
                      <td className="center">
                        <StatusBadge tone="gray" label="Ngừng hoạt động" />
                      </td>
                      <td className="cell--actions">
                        <RowActions
                          view={{
                            onClick: () => toast.info('Xem Ghế nhựa'),
                          }}
                          edit={{
                            onClick: () => toast.info('Sửa Ghế nhựa'),
                          }}
                          name="Ghế nhựa"
                          menu={[
                            {
                              label: 'In nhãn',
                              icon: Printer,
                              onClick: () => toast.info('In nhãn'),
                            },
                            {
                              label: 'Xóa',
                              icon: Trash2,
                              danger: true,
                              onClick: () => toast.success('Đã xóa (minh họa)'),
                              confirm: {
                                title: 'Xóa mục minh họa?',
                                message: 'Dữ liệu minh họa, không lưu.',
                              },
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          <div className="stat-grid mt-16" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
            <StatCard tone="primary" icon={false} label="tone primary (thẻ nổi bật)" value={24} />
            <StatCard tone="blue" label="onClick + active (nút lọc)" value={12} active onClick={() => {}} />
            <StatCard tone="orange" label="loading (chưa có số)" value={0} loading />
            <StatCard tone="green" label="tone green" value={8} />
          </div>
          <div className="card mt-16">
            <div className="card__header">
              <div className="card__title">card + card__section</div>
            </div>
            <div className="card__body">Phần thân card</div>
            <div className="card__section muted">Khối con ngăn bằng đường kẻ trên (thay inline borderTop)</div>
          </div>
        </Section>

        <Section
          id="states"
          title="Loading / Empty / Error"
          code={`{loading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={reload} /> : !items.length ? <EmptyState title="Chưa có dữ liệu" /> : ...}\n\n/* Trạng thái chặn (403/404/500/chunk/coming-soon): */\n<StatusPage kind="403" title="..." description="..." action={back} />  /* bare: đã ở trong card */`}
        >
          <div className="grid-3">
            <div className="card">
              <LoadingState />
            </div>
            <div className="card">
              <EmptyState
                icon={Inbox}
                title="Chưa có phiếu"
                description="Tạo phiếu đầu tiên."
                action={<button className="btn btn--primary btn--sm">Tạo phiếu</button>}
              />
            </div>
            <div className="card">
              <ErrorState
                error={{
                  message: 'Không kết nối được máy chủ',
                }}
                onRetry={() => toast.info('Thử lại')}
              />
            </div>
          </div>
          {/* Trạng thái chặn: icon, không tranh; 403/404 không có "Thử lại" */}
          <div className="grid-3 mt-12">
            <div className="card">
              <ErrorState
                error={{
                  status: 403,
                  message: 'Dữ liệu nằm ngoài lớp bạn phụ trách.',
                }}
                onRetry={() => toast.info('Thử lại')}
              />
            </div>
            <StatusPage kind="404" />
            <StatusPage kind="500" action={null} />
          </div>
          <div className="grid-3 mt-12">
            {['sending', 'done', 'error'].map((state) => (
              <div
                key={state}
                className="card card__body"
                style={{
                  position: 'relative',
                  minHeight: 180,
                }}
              >
                <div className="field__label">Lý do từ chối</div>
                <SubmitOverlay
                  state={state}
                  sub={state === 'done' ? 'Người đề xuất đã nhận thông báo' : state === 'error' ? 'Mất kết nối mạng' : undefined}
                  onRetry={state === 'error' ? () => toast.info('Thử lại') : undefined}
                />
              </div>
            ))}
          </div>
          {/* Lớp phủ AI: cả màn khi bấm nút AI; `scoped` khi AI tự chạy trong một card */}
          <div className="grid-3 mt-12">
            {['cooking', 'writing'].map((kind) => (
              <div
                key={kind}
                className="card card__body"
                style={{
                  position: 'relative',
                  minHeight: 200,
                }}
              >
                <AiWorkingOverlay scoped kind={kind} text={kind === 'cooking' ? 'Đang nấu thực đơn…' : 'Đang phân tích xu hướng…'} />
              </div>
            ))}
            <div className="card card__body row row--center">
              <button className="btn btn--sm" onClick={() => demoAi('cooking')} disabled={ai.running}>
                Phủ cả màn: nấu
              </button>
              <button className="btn btn--sm" onClick={() => demoAi('writing')} disabled={ai.running}>
                Phủ cả màn: viết
              </button>
            </div>
          </div>
          {/* Đang đọc file Excel (nhập danh sách trẻ, thực phẩm) */}
          <div className="card card__body row row--center mt-12">
            <LottiePlayer load={loadDocumentScan} speed={0.6} className="import-reading" />
            <span className="text-sm muted">Đang đọc file…</span>
          </div>
          {ai.running && <AiWorkingOverlay kind={aiKind} text={aiKind === 'cooking' ? 'Đang nấu thực đơn…' : 'Đang soạn bản nháp…'} />}
        </Section>

        <Section
          id="notifications"
          title="Dòng thông báo"
          code={`<NotificationItem notification={n} onClick={open} />            /* chuông: button */\n<NotificationItem notification={n} to={notificationTarget(n)} onClick={open} />  /* trang: Link */\n<NotificationSkeleton rows={3} />\n<EmptyState size="sm" title="Chưa có thông báo" />  /* chỗ hẹp: dropdown, panel */`}
        >
          <div className="grid-2">
            <div className="card notif-list">
              <div className="notif-day">Hôm nay</div>
              {KIT_NOTIFICATIONS.map((n) => (
                <NotificationItem key={n.id} notification={n} onClick={() => toast.info(n.title)} />
              ))}
            </div>
            <div className="card notif-list">
              <NotificationSkeleton rows={2} />
              <EmptyState size="sm" title="Bạn đã đọc hết thông báo" description="Thông báo mới sẽ hiện ở đây." />
            </div>
          </div>
        </Section>

        <Section
          id="tabs"
          title="Tab & chọn điểm trường"
          code={`<Tabs items={[{ key: 'week', label: 'Phiếu tuần', count: 3 }]} value={tab} onChange={setTab} />\n<CampusFilter campuses={[{ id, name }]} value={campusId} onChange={setCampusId} />`}
        >
          <Tabs
            ariaLabel="Mẫu tab"
            items={[
              {
                key: 'week',
                label: 'Phiếu tuần',
                count: 3,
              },
              {
                key: 'month',
                label: 'Phiếu tháng',
              },
              {
                key: 'sum',
                label: 'Tổng hợp',
              },
            ]}
            value={demoTab}
            onChange={setDemoTab}
          />
          <div className="mt-12">
            <CampusFilter
              campuses={[
                {
                  id: 'c1',
                  name: 'Campus 1',
                },
                {
                  id: 'c2',
                  name: 'Campus 2',
                },
              ]}
              value={demoCampus}
              onChange={setDemoCampus}
            />
          </div>
        </Section>

        <Section
          id="flow"
          title="Tiến trình, wizard, phân trang"
          code={`<ProgressSteps steps={[{ label: 'Tạo phiếu', sub: '06/10/2026', done: true }, { label: 'Bàn giao', warn: true }, { label: 'Hoàn thành' }]} />
<Stepper steps={WIZARD_STEPS} current={step} maxReached={2} onStepClick={setStep} />
<Pagination page={page} total={items.length} onChange={setPage} unit="phiếu" />   // rows = paginate(items, page)`}
        >
          <div className="subsection-title">ProgressSteps (đầu trang chi tiết)</div>
          <div className="card card__body mb-16">
            <ProgressSteps
              steps={[
                {
                  label: 'Tạo phiếu',
                  sub: 'Nguyễn Thị Lan · 06/10/2026',
                  done: true,
                },
                {
                  label: 'Bàn giao',
                  sub: 'Nguyễn Văn An · 07/10/2026',
                  done: true,
                },
                {
                  label: 'Xác nhận nhận',
                  sub: 'Có chênh lệch',
                  warn: true,
                },
                {
                  label: 'Hoàn thành',
                },
              ]}
            />
          </div>
          <div className="subsection-title">Stepper (wizard)</div>
          <div className="card stepper-card mb-16">
            <Stepper
              steps={['Thông tin chung', 'Chọn mục minh họa', 'Chọn người thực hiện', 'Xác nhận và gửi']}
              current={step}
              maxReached={2}
              onStepClick={setStep}
            />
          </div>
          <div className="subsection-title">Pagination (chân bảng)</div>
          <div className="card">
            <Pagination page={page} total={21} onChange={setPage} unit="phiếu" />
          </div>
        </Section>

        <Section
          id="overlays"
          title="Modal, xác nhận, toast"
          code={`const toast = useToast();\ntoast.success('Đã lưu');  toast.error(err, 'Không lưu được');\n\n<ConfirmationModal open={open} title="Hủy phiếu?" message="..." confirmLabel="Hủy phiếu" danger\n  onConfirm={doCancel} onClose={() => setOpen(false)}>\n  {/* Ô nhập trong hộp xác nhận: bọc .confirm__form để căn trái */}\n  <div className="confirm__form mt-12"><FormField label="Lý do" required>…</FormField></div>\n</ConfirmationModal>`}
        >
          <div className="row row--wrap">
            <button className="btn" onClick={() => setModal(true)}>
              Mở Modal
            </button>
            <button className="btn" onClick={() => setModal('full')}>
              Mở Modal size=&quot;full&quot;
            </button>
            <Button onClick={() => setModal('table')}>Mở Modal size=&quot;table&quot;</Button>
            <Button onClick={() => setModal('print')}>Mở Modal size=&quot;print&quot;</Button>
            <button className="btn btn--outline-danger" onClick={() => setConfirm(true)}>
              Mở ConfirmationModal (danger)
            </button>
            <button className="btn" onClick={() => toast.success('Phiếu LC009', 'Đã lưu nháp')}>
              Toast success
            </button>
            <button
              className="btn"
              onClick={() =>
                toast.error(
                  Object.assign(new Error('Số lượng vượt tồn kho'), {
                    status: 409,
                  }),
                  'Không gửi được',
                )
              }
            >
              Toast error
            </button>
            <button className="btn" onClick={() => toast.warning('Phòng đang kiểm kê')}>
              Toast warning
            </button>
            <button className="btn" onClick={() => toast.info('Đã đổi tài khoản')}>
              Toast info
            </button>
          </div>
          <Modal
            open={modal === 'table'}
            size="table"
            title='Hộp có bảng (size="table", rộng theo bảng 860–1280px)'
            onClose={() => setModal(false)}
            footer={<Button onClick={() => setModal(false)}>Đóng</Button>}
          >
            <DataTable columns={DEMO_COLUMNS} rows={DEMO_ROWS} empty={{ title: LABELS.noResults }} />
          </Modal>
          <Modal
            open={modal === 'print'}
            size="print"
            title='Xem trước bản in (size="print", mở 100%, có thu phóng)'
            onClose={() => setModal(false)}
            footer={<Button onClick={() => setModal(false)}>Đóng</Button>}
          >
            <PrintPaperFit>
              <div className="print-sheet">
                <PrintHeader />
                <div className="ps-title">
                  <h1>TIÊU ĐỀ VĂN BẢN</h1>
                </div>
                <p>Nội dung văn bản…</p>
              </div>
            </PrintPaperFit>
          </Modal>
          <Modal
            open={modal === true || modal === 'full'}
            size={modal === 'full' ? 'full' : 'md'}
            title={modal === 'full' ? 'Sửa nhiều một lần (size="full")' : 'Tiêu đề modal'}
            onClose={() => setModal(false)}
            footer={
              <>
                <button className="btn" onClick={() => setModal(false)}>
                  Quay lại
                </button>
                <button className="btn btn--primary" onClick={() => setModal(false)}>
                  Xác nhận
                </button>
              </>
            }
          >
            Nội dung modal. Esc hoặc bấm nền để đóng.
          </Modal>
          <ConfirmationModal
            open={confirm}
            title="Hủy phiếu luân chuyển?"
            message="Hành động nguy hiểm luôn cần xác nhận và nêu rõ hệ quả."
            confirmLabel="Hủy phiếu"
            danger
            onConfirm={() => setConfirm(false)}
            onClose={() => setConfirm(false)}
          >
            <div className="confirm__form mt-12">
              <label className="field">
                <span className="field__label">Lý do hủy</span>
                <textarea className="textarea" rows={2} placeholder="Ví dụ: nhập trùng phiếu" />
              </label>
            </div>
          </ConfirmationModal>
        </Section>

        <Section
          id="domain"
          title="Upload, mục minh họa"
          code={`<FileUploader files={files} onChange={setFiles} />
<ImageUploader images={images} onChange={setImages} max={3} />`}
        >
          <div className="stack">
            <div className="subsection-title">FileUploader</div>
            <FileUploader files={files} onChange={setFiles} />
            <div className="subsection-title">ImageUploader (ảnh bằng chứng)</div>
            <ImageUploader images={images} onChange={setImages} />
          </div>
        </Section>

        <Section
          id="nutrition-primitives"
          title="Thao tác gọn và panel xem nhanh"
          code={
            '<Switch checked={checked} onChange={setChecked} label="Bật tùy chọn" />\n<FilterMore count={0}>...</FilterMore>\n<RowMenu label="Thao tác" items={items} />\n<EditHead backTo="/menu" title="Sửa" />\n<SidePanel wide open={open} onClose={close} title="Chi tiết">...</SidePanel>'
          }
        >
          <NutritionPrimitivesDemo />
        </Section>

        <Section
          id="responsive-toolbar"
          title="Header một hàng, menu ba gạch khi thiếu chỗ"
          code={
            '<PageToolbar summary="Thông tin trang">…các nút…</PageToolbar> // ghim dưới header; ResponsiveToolbar dùng cho vùng không ghim'
          }
        >
          <PageToolbar aria-label="Thao tác kế hoạch" summary="Header dùng chung">
            <Button variant="outline-primary" size="sm" icon={Save}>
              Lưu kế hoạch
            </Button>
            <Button variant="outline-primary" size="sm" icon={Send}>
              Gửi kế hoạch để duyệt
            </Button>
            <Button variant="outline-primary" size="sm" icon={Printer}>
              Xuất file kế hoạch
            </Button>
            <Button variant="outline-danger" size="sm" icon={Trash2} disabled>
              Xóa kế hoạch
            </Button>
          </PageToolbar>
        </Section>

        <Section
          id="brand"
          title="Logo"
          code={`<Logo />            // sidebar\n<Logo collapsed />  // chỉ biểu tượng\n<LogoFull width={160} />  // logo gốc (đăng nhập, splash)`}
        >
          <div
            className="row row--wrap"
            style={{
              gap: 40,
              alignItems: 'center',
            }}
          >
            <Logo />
            <Logo collapsed />
            <LogoFull width={140} />
            <div className="row">
              <Avatar
                user={{
                  fullName: 'Nguyễn Thị Lan',
                  avatarColor: '#7c5cff',
                }}
                size="lg"
              />
              <Avatar
                user={{
                  fullName: 'Nguyễn Văn An',
                  avatarColor: '#1f6feb',
                }}
              />
            </div>
          </div>
        </Section>

        <Section
          id="print"
          title="Mẫu in · Văn bản trường"
          code={`<div className="print-sheet">\n  <PrintHeader />  // quốc hiệu 2 cột\n  …tiêu đề, nội dung…\n  <PrintSignRow signers={[{ title: 'Người lập' }, { title: 'Hiệu trưởng', name }]} date={ngayKy} />  // luôn ở cuối\n</div>\n<PrintToolbar sheetRef={ref} fileBase="..." onClose={close} />  // Đóng · Xuất Excel · Xuất PDF · In\n// Bản Word: docHeaderHtml(), signRowHtml(), DOC_TEMPLATE_CSS (components/print/docTemplate.js)`}
        >
          <PrintPaperFit>
            <div className="print-sheet">
              <PrintHeader />
              <div className="ps-title">
                <h1>TIÊU ĐỀ VĂN BẢN</h1>
                <div className="ps-version">Dòng phụ: kỳ, ngày, điểm trường</div>
              </div>
              <p>Nội dung văn bản…</p>
              <PrintSignRow signers={[{ title: 'Người lập' }, { title: 'Hiệu trưởng', name: 'Họ tên người ký' }]} />
            </div>
          </PrintPaperFit>
        </Section>
      </div>
    </div>
  );
}
