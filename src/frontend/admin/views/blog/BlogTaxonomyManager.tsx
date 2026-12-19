import { useCallback, useState, type FormEvent } from 'react';
import {
  AdminTable, DeleteDialog, Dialog, ListState, matches, Notice, PageHeading,
  Pagination, SearchField, useLocalPage,
} from '../../components/AdminUI';
import { errorMessage, useAdminResource } from '../../services/useAdminResource';
import blogService from '../../../services/blog.service';

type Item = { id: number; name: string; slug: string; sortOrder?: number };

export default function BlogTaxonomyManager() {
  const [collection, setCollection] = useState<'categories' | 'tags'>('categories');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<Item | null>();
  const [deleting, setDeleting] = useState<Item>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState('');
  const category = collection === 'categories';
  const label = category ? 'danh mục' : 'thẻ';
  const load = useCallback(async (): Promise<Item[]> => category
    ? (await blogService.getCategories()).map((item) => ({ ...item, id: item.categories_id }))
    : (await blogService.getTags()).map((item) => ({ ...item, id: item.tag_id })), [category]);
  const { data, loading, error, reload } = useAdminResource(load);
  const list = useLocalPage((data || []).filter((item) => matches(search, item.name, item.slug, item.id)));

  function selectCollection(next: typeof collection) {
    setCollection(next);
    setSearch('');
    setNotice('');
    list.reset();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const name = String(form.get('name')).trim();
    if (!name) { setSaveError('Vui lòng nhập tên.'); return; }
    setBusy(true);
    setSaveError('');
    try {
      if (category) {
        const values = { name, sortOrder: Number(form.get('sortOrder')) };
        if (editing) await blogService.updateCategory(editing.id, values);
        else await blogService.createCategory(values);
      } else if (editing) await blogService.updateTag(editing.id, { name });
      else await blogService.createTag({ name });
      setNotice(editing ? `Đã cập nhật ${label}.` : `Đã thêm ${label}.`);
      setEditing(undefined);
      reload();
    } catch (requestError) {
      setSaveError(errorMessage(requestError, `Không lưu được ${label}.`));
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title="Danh mục và thẻ" description="Tổ chức nội dung và gắn thẻ cho bài viết." actions={
      <button type="button" className="admin-button admin-button-primary" onClick={() => { setSaveError(''); setEditing(null); }}>+ Thêm {label}</button>
    } />
    {notice && <Notice>{notice}</Notice>}
    <section className="admin-panel">
      <div className="admin-segment" role="group" aria-label="Loại nội dung">
        <button type="button" aria-pressed={category} onClick={() => selectCollection('categories')}>Danh mục</button>
        <button type="button" aria-pressed={!category} onClick={() => selectCollection('tags')}>Thẻ</button>
      </div>
      <div className="admin-toolbar">
        <SearchField value={search} onChange={(value) => { setSearch(value); list.reset(); }} placeholder={`Tìm tên hoặc đường dẫn ${label}`} />
      </div>
      {list.items.length ? <>
        <AdminTable label={category ? 'Danh mục bài viết' : 'Thẻ bài viết'} headings={category ? ['Tên', 'Đường dẫn', 'Thứ tự', 'Thao tác'] : ['Tên', 'Đường dẫn', 'Thao tác']}>
          {list.items.map((item) => <tr key={item.id}>
            <td><strong>{item.name}</strong></td><td>{item.slug}</td>{category && <td>{item.sortOrder}</td>}
            <td><div className="admin-row-actions">
              <button type="button" className="admin-button" onClick={() => { setSaveError(''); setEditing(item); }}>Sửa</button>
              <button type="button" className="admin-button admin-button-danger" onClick={() => setDeleting(item)}>Xóa</button>
            </div></td>
          </tr>)}
        </AdminTable>
        <Pagination {...list.pagination} />
      </> : <ListState loading={loading} error={error} retry={reload} empty={`Không có ${label} phù hợp.`} />}
    </section>
    {editing !== undefined && <Dialog title={`${editing ? 'Chỉnh sửa' : 'Thêm'} ${label}`} onClose={() => { if (!busy) setEditing(undefined); }}>
      <form className="admin-form-fields p-0" onSubmit={submit}>
        {saveError && <Notice error>{saveError}</Notice>}
        <label>Tên {label}<input className="admin-field" required name="name" maxLength={100} defaultValue={editing?.name} disabled={busy} /></label>
        {category && <label>Thứ tự hiển thị<input className="admin-field" type="number" min={1} required defaultValue={editing?.sortOrder ?? 1} name="sortOrder" disabled={busy} /></label>}
        <div className="admin-form-actions">
          <button type="button" className="admin-button" onClick={() => setEditing(undefined)} disabled={busy}>Hủy</button>
          <button type="submit" className="admin-button admin-button-primary" disabled={busy}>{busy ? 'Đang lưu…' : 'Lưu'}</button>
        </div>
      </form>
    </Dialog>}
    {deleting && <DeleteDialog name={deleting.name} description={`Mục này sẽ được gỡ khỏi các bài viết đã gắn ${label}.`}
      onClose={() => setDeleting(undefined)} onDelete={async () => {
        if (category) await blogService.deleteCategory(deleting.id);
        else await blogService.deleteTag(deleting.id);
        setNotice(`Đã xóa ${label}.`);
        reload();
      }} />}
  </>;
}
