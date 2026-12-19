import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  AddLink, AdminTable, date, DeleteDialog, Filter, ListState, matches, Notice,
  PageHeading, Pagination, SearchField, Status, Thumbnail, useLocalPage,
} from '../../components/AdminUI';
import { useAdminResource } from '../../services/useAdminResource';
import blogService from '../../../services/blog.service';
import type { BlogPost } from '../../../types/blog.types';

const statuses = { Draft: 'Bản nháp', Pending: 'Chờ duyệt', Published: 'Đã xuất bản' };

export default function BlogList() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [selected, setSelected] = useState<BlogPost>();
  const location = useLocation();
  const [notice, setNotice] = useState<string>(location.state?.notice || '');
  const { data, loading, error, reload } = useAdminResource(blogService.getAllBlogs);
  const blogs = data || [];
  const categories = new Map(blogs.flatMap((blog) => (blog.categories || []).map((item): [string, string] => [String(item.categories_id), item.name])));
  const list = useLocalPage(blogs.filter((blog) =>
    (!status || blog.status === status) && (!category || blog.categories?.some((item) => String(item.categories_id) === category)) &&
    matches(search, blog.title, blog.slug, blog.post_id),
  ));
  const update = (setter: (value: string) => void) => (value: string) => { setter(value); list.reset(); };

  return <>
    <PageHeading title="Bài viết" description="Biên tập và theo dõi trạng thái xuất bản." actions={<AddLink to="/admin/blogs/add">Thêm bài viết</AddLink>} />
    {notice && <Notice>{notice}</Notice>}
    <section className="admin-panel">
      <div className="admin-toolbar">
        <SearchField value={search} onChange={update(setSearch)} placeholder="Tìm theo tiêu đề hoặc mã bài viết" />
        <Filter label="Danh mục" value={category} onChange={update(setCategory)} options={[...categories].sort((a, b) => a[1].localeCompare(b[1], 'vi'))} allLabel="Tất cả danh mục" />
        <Filter label="Xuất bản" value={status} onChange={update(setStatus)} options={Object.entries(statuses)} allLabel="Tất cả trạng thái" />
      </div>
      {list.items.length ? <>
        <AdminTable label="Danh sách bài viết" headings={['Bài viết', 'Danh mục', 'Xuất bản', 'Ngày tạo', 'Thao tác']}>
          {list.items.map((blog) => <tr key={blog.post_id}>
            <td><div className="admin-cell-main"><Thumbnail src={blog.thumbnail_url} /><div>
              <Link to={`/admin/blogs/update/${blog.post_id}`}>{blog.title}</Link>
              <span className="admin-cell-secondary">{blog.slug}</span>
            </div></div></td>
            <td>{blog.categories?.map((item) => item.name).join(', ') || '—'}</td>
            <td><Status value={blog.status} labels={statuses} />{blog.published_at && <span className="admin-cell-secondary">{date(blog.published_at)}</span>}</td>
            <td className="admin-nowrap">{date(blog.created_at)}</td>
            <td><div className="admin-row-actions">
              <Link className="admin-button" to={`/admin/blogs/update/${blog.post_id}`}>Sửa</Link>
              <button className="admin-button admin-button-danger" type="button" onClick={() => setSelected(blog)}>Xóa</button>
            </div></td>
          </tr>)}
        </AdminTable>
        <Pagination {...list.pagination} />
      </> : <ListState loading={loading} error={error} retry={reload} empty="Không có bài viết phù hợp." />}
    </section>
    {selected && <DeleteDialog name={selected.title} onClose={() => setSelected(undefined)} onDelete={async () => {
      await blogService.deleteBlog(selected.post_id);
      setNotice('Đã xóa bài viết.');
      reload();
    }} />}
  </>;
}
