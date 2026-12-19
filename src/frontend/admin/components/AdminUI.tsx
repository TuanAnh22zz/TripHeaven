import { Fragment, ReactNode, useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import CIcon from '@coreui/icons-react';
import { cilImage, cilSearch, cilX } from '@coreui/icons';
import { errorMessage } from '../services/useAdminResource';

export function PageHeading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return <header className="admin-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {actions && <div className="admin-heading-actions">{actions}</div>}
  </header>;
}

export function SearchField({ value, onChange, placeholder, autoFocus = false }: { value: string; onChange: (value: string) => void; placeholder: string; autoFocus?: boolean }) {
  return <label className="admin-search"><CIcon icon={cilSearch} aria-hidden="true" />
    <input type="search" data-dialog-focus={autoFocus || undefined} className="admin-field" aria-label={placeholder} placeholder={placeholder} value={value} onChange={(event) => onChange(event.target.value)} />
  </label>;
}

export function Filter({ label, value, onChange, options, allLabel }: {
  label: string; value: string; onChange: (value: string) => void; options: readonly (readonly [string, string])[]; allLabel?: string;
}) {
  return <label>{label}<select className="admin-field" value={value} onChange={(event) => onChange(event.target.value)}>
    {allLabel && <option value="">{allLabel}</option>}
    {options.map(([id, name]) => <option value={id} key={id}>{name}</option>)}
  </select></label>;
}

export function ListState({ loading, error, empty, retry }: { loading?: boolean; error?: string; empty?: string; retry?: () => void }) {
  if (loading) return <div className="admin-state" role="status">Đang tải dữ liệu…</div>;
  if (error) return <div className="admin-state" role="alert"><p>{error}</p>{retry && <button className="admin-button" type="button" onClick={retry}>Thử lại</button>}</div>;
  return empty ? <div className="admin-state">{empty}</div> : null;
}

export function Notice({ children, error = false }: { children: ReactNode; error?: boolean }) {
  return <div className={`admin-notice ${error ? 'is-error' : ''}`} role={error ? 'alert' : 'status'}>{children}</div>;
}

export function Pagination({ page, total, limit, onChange }: { page: number; total: number; limit: number; onChange: (page: number) => void }) {
  if (!total) return null;
  const totalPages = Math.ceil(total / limit);
  return <nav className="admin-pagination" aria-label="Phân trang">
    <span>{(page - 1) * limit + 1}–{Math.min(page * limit, total)} / {count(total)} kết quả</span>
    <div>
      <button type="button" className="admin-button" disabled={page === 1} onClick={() => onChange(page - 1)}>Trước</button>
      <span>{page} / {totalPages}</span>
      <button type="button" className="admin-button" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Sau</button>
    </div>
  </nav>;
}

export function AdminTable({ headings, label, children }: { headings: (string | { label: string; numeric?: boolean })[]; label: string; children: ReactNode }) {
  return <div className="admin-table-wrap" role="region" aria-label={label} tabIndex={0}>
    <table className="admin-table" aria-label={label}><thead><tr>{headings.map((heading, index) =>
      <th key={index} scope="col" className={typeof heading !== 'string' && heading.numeric ? 'admin-number' : undefined}>{typeof heading === 'string' ? heading : heading.label}</th>,
    )}</tr></thead><tbody>{children}</tbody></table>
  </div>;
}

export function Thumbnail({ src }: { src?: string | null }) {
  const [failedSource, setFailedSource] = useState<string>();
  return src && src !== failedSource ? <img src={src} loading="lazy" alt="" onError={() => setFailedSource(src)} />
    : <span className="admin-thumb-placeholder" aria-hidden="true"><CIcon icon={cilImage} /></span>;
}

export function DetailGroup({ title, fields }: { title: string; fields: [string, ReactNode][] }) {
  return <section className="admin-panel admin-detail-group"><h2>{title}</h2>
    <dl>{fields.map(([label, value]) => <Fragment key={label}><dt>{label}</dt><dd>{value === null || value === undefined || value === '' ? '—' : value}</dd></Fragment>)}</dl>
  </section>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    element?.querySelector<HTMLElement>('[data-dialog-focus]')?.focus();
    return () => element?.close();
  }, []);
  return <dialog className="admin-dialog" ref={dialog} aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <header className="admin-panel-title"><h2 id={titleId}>{title}</h2><button type="button" className="admin-icon-button" aria-label="Đóng" onClick={onClose}><CIcon icon={cilX} /></button></header>
    <div className="admin-dialog-body">{children}</div>
  </dialog>;
}

export function AddLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="admin-button admin-button-primary" to={to}><span aria-hidden="true">+</span>{children}</Link>;
}

export const bookingLabels = { pending: 'Chờ xử lý', confirmed: 'Đã xác nhận', completed: 'Hoàn thành', cancelled: 'Đã hủy' };
export const paymentLabels = {
  initiated: 'Đã khởi tạo', pending: 'Chờ thanh toán', succeeded: 'Đã thanh toán', failed: 'Thất bại',
  cancelled: 'Đã hủy', expired: 'Hết hạn', review_required: 'Cần kiểm tra',
  refunded: 'Đã hoàn tiền', partially_refunded: 'Hoàn tiền một phần', unverified: 'Chưa có giao dịch',
};
const tones: Record<string, string> = {
  pending: 'warning', confirmed: 'success', cancelled: 'admin-cancelled', completed: 'info', succeeded: 'success', failed: 'danger', review_required: 'danger',
  expired: 'warning', refunded: 'info', partially_refunded: 'info', active: 'success', Published: 'success', Pending: 'warning', Admin: 'info',
};

export function Status({ value, labels }: { value?: string | null; labels: Record<string, string> }) {
  return <span className={`admin-status ${tones[value || ''] || ''}`}>{value ? labels[value] || value : 'Chưa rõ'}</span>;
}

export function Metrics({ items }: { items: { label: string; value: ReactNode; note?: ReactNode }[] }) {
  return <div className="admin-panel admin-metrics">{items.map(({ label, value, note }) => <div className="admin-metric" key={label}>
    <span className="admin-metric-label">{label}</span><strong className="admin-metric-value">{value}</strong>{note && <small>{note}</small>}
  </div>)}</div>;
}

const countFormat = new Intl.NumberFormat('vi-VN');
const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });
const timeFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' });

export function count(value: number) { return countFormat.format(value); }
export function money(value?: string | number | null, currency = 'VND') {
  if (value === undefined || value === null || value === '') return '—';
  const amount = typeof value === 'string' && /^-?\d+$/.test(value) ? BigInt(value) : Number(value);
  return new Intl.NumberFormat('vi-VN', { style: 'currency', currency }).format(amount);
}
export function date(value?: string | null, time = false) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.valueOf()) ? '—' : (time ? timeFormat : dateFormat).format(parsed);
}
export function matches(search: string, ...values: (string | number | null | undefined)[]) {
  const normalize = (value: string) => value.toLocaleLowerCase('vi').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/đ/g, 'd');
  const query = normalize(search.trim());
  return !query || values.some((value) => normalize(String(value ?? '')).includes(query));
}

export function DeleteDialog({ name, onDelete, onClose, description }: { name: string; onDelete: () => Promise<void>; onClose: () => void; description?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onDelete();
      onClose();
    } catch (requestError) {
      setError(errorMessage(requestError, 'Không thể xóa mục này.'));
      setBusy(false);
    }
  }
  return <Dialog title="Xác nhận xóa" onClose={() => { if (!busy) onClose(); }}>
    {error && <Notice error>{error}</Notice>}
    <p>Bạn muốn xóa “{name}”?</p>
    {description && <p className="admin-muted">{description}</p>}
    <div className="admin-form-actions">
      <button type="button" className="admin-button" disabled={busy} onClick={onClose}>Hủy</button>
      <button type="button" className="admin-button admin-button-danger" disabled={busy} onClick={() => void remove()}>{busy ? 'Đang xóa…' : 'Xóa'}</button>
    </div>
  </Dialog>;
}

export function useLocalPage<T>(items: T[], limit = 12) {
  const [page, setPage] = useState(1);
  const currentPage = Math.min(page, Math.max(1, Math.ceil(items.length / limit)));
  return {
    items: items.slice((currentPage - 1) * limit, currentPage * limit),
    pagination: { page: currentPage, limit, total: items.length, onChange: setPage },
    reset: () => setPage(1),
  };
}
