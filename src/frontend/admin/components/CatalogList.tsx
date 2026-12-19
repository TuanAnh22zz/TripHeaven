import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AddLink, AdminTable, DeleteDialog, ListState, matches, Notice, PageHeading, Pagination, SearchField, Thumbnail, useLocalPage } from './AdminUI';
import { useAdminResource } from '../services/useAdminResource';

interface CatalogItem {
  id: number; name: string; slug: string; thumbnail_url: string | null; description: string | null;
}

export default function CatalogList({ title, description, path, load, remove, detail = false }: {
  title: string; description: string; path: string; detail?: boolean; load: () => Promise<CatalogItem[]>; remove: (id: number) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<CatalogItem>();
  const location = useLocation();
  const [notice, setNotice] = useState<string>(location.state?.notice || '');
  const { data, loading, error, reload } = useAdminResource(load);
  const list = useLocalPage((data || []).filter((item) => matches(search, item.name, item.slug, item.id)));
  const name = title.toLocaleLowerCase('vi');
  return <>
    <PageHeading title={title} description={description} actions={<AddLink to={`${path}/add`}>Thêm {name}</AddLink>} />
    {notice && <Notice>{notice}</Notice>}
    <section className="admin-panel">
      <div className="admin-toolbar"><SearchField value={search} onChange={(value) => { setSearch(value); list.reset(); }} placeholder={`Tìm tên hoặc mã ${name}`} /></div>
      {list.items.length ? <>
        <AdminTable label={`Danh sách ${name}`} headings={[title, 'Mô tả', 'Thao tác']}>
          {list.items.map((item) => <tr key={item.id}>
            <td><div className="admin-cell-main"><Thumbnail src={item.thumbnail_url} /><div>
              {detail ? <Link to={`${path}/${item.id}`}>{item.name}</Link> : <strong>{item.name}</strong>}<span className="admin-cell-secondary">#{item.id} · {item.slug}</span>
            </div></div></td>
            <td><span className="admin-truncate" title={item.description || undefined}>{item.description || '—'}</span></td>
            <td><div className="admin-row-actions">
              <Link className="admin-button" to={`${path}/update/${item.id}`}>Sửa</Link>
              <button className="admin-button admin-button-danger" type="button" onClick={() => setSelected(item)}>Xóa</button>
            </div></td>
          </tr>)}
        </AdminTable>
        <Pagination {...list.pagination} />
      </> : <ListState loading={loading} error={error} retry={reload} empty={`Không có ${name} phù hợp.`} />}
    </section>
    {selected && <DeleteDialog name={selected.name} onClose={() => setSelected(undefined)} onDelete={async () => {
      await remove(selected.id);
      setNotice(`Đã xóa ${name}.`);
      reload();
    }} />}
  </>;
}
