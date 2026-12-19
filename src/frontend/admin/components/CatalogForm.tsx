import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ListState, Notice, PageHeading } from './AdminUI';
import { errorMessage, useAdminResource } from '../services/useAdminResource';

interface Fields { name: string; slug: string; thumbnail_url: string | null; description: string | null }

export default function CatalogForm({ name, path, get, create, update }: {
  name: string; path: string;
  get: (id: string) => Promise<Fields>;
  create: (fields: { name: string; slug: string; thumbnail_url: string | null; description: string }) => Promise<unknown>;
  update: (id: string, fields: { name: string; slug: string; thumbnail_url: string | null; description: string }) => Promise<unknown>;
}) {
  const { id } = useParams();
  const navigate = useNavigate();
  const load = useCallback(() => id ? get(id) : Promise.resolve(null), [id, get]);
  const { data, loading, error, reload } = useAdminResource(load);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const title = String(form.get('name')).trim();
    if (!title) { setSaveError('Vui lòng nhập tên.'); return; }
    const fields = {
      name: title, slug: data?.slug || '', thumbnail_url: String(form.get('thumbnail_url')).trim() || null,
      description: String(form.get('description')).trim(),
    };
    setBusy(true);
    setSaveError('');
    try {
      if (id) await update(id, fields);
      else await create(fields);
      navigate(path, { state: { notice: id ? `Đã cập nhật ${name}.` : `Đã thêm ${name}.` } });
    } catch (requestError) {
      setSaveError(errorMessage(requestError, `Không lưu được ${name}.`));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title={`${id ? 'Chỉnh sửa' : 'Thêm'} ${name}`} />
    <section className="admin-panel admin-form admin-form-narrow">
      {loading || error ? <ListState loading={loading} error={error} retry={reload} /> : <form key={id || 'create'} onSubmit={submit} className="admin-form-fields">
        {saveError && <Notice error>{saveError}</Notice>}
        <label>Tên {name}<input className="admin-field" name="name" defaultValue={data?.name} maxLength={100} required disabled={busy} /></label>
        <label>URL ảnh đại diện<input className="admin-field" type="url" name="thumbnail_url" defaultValue={data?.thumbnail_url || ''} disabled={busy} /></label>
        <label>Mô tả<textarea className="admin-field" rows={5} name="description" defaultValue={data?.description || ''} disabled={busy} /></label>
        <div className="admin-form-actions">
          <Link className="admin-button" to={path}>Hủy</Link>
          <button className="admin-button admin-button-primary" disabled={busy} type="submit">{busy ? 'Đang lưu…' : id ? 'Lưu thay đổi' : `Thêm ${name}`}</button>
        </div>
      </form>}
    </section>
  </>;
}
