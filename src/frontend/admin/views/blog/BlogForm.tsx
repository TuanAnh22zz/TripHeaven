import { useCallback, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ListState, Notice, PageHeading } from '../../components/AdminUI';
import { errorMessage, useAdminResource } from '../../services/useAdminResource';
import blogService from '../../../services/blog.service';
import type { BlogCategory, BlogPost, BlogStatus, BlogTag } from '../../../types/blog.types';

export default function BlogForm() {
  const { id } = useParams();
  const load = useCallback(async () => {
    const [categories, tags, post] = await Promise.all([
      blogService.getCategories(), blogService.getTags(), id ? blogService.getBlogById(id) : null,
    ]);
    return { categories, tags, post };
  }, [id]);
  const { data, loading, error, reload } = useAdminResource(load);

  return <>
    <PageHeading title={id ? 'Chỉnh sửa bài viết' : 'Thêm bài viết'} description={data?.post?.title} actions={
      <Link className="admin-button" to="/admin/manage-blogs">Về danh sách</Link>
    } />
    {data ? <BlogEditor key={id || 'create'} {...data} /> : <section className="admin-panel"><ListState loading={loading} error={error} retry={reload} /></section>}
  </>;
}

function BlogEditor({ post, categories, tags }: { post: BlogPost | null; categories: BlogCategory[]; tags: BlogTag[] }) {
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [invalidField, setInvalidField] = useState('');

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const text = (key: string) => String(form.get(key) || '').trim();
    for (const [key, label] of [['title', 'tiêu đề'], ['slug', 'đường dẫn'], ['content', 'nội dung']]) {
      if (!text(key)) {
        setInvalidField(key);
        setError(`Vui lòng nhập ${label}.`);
        return;
      }
    }

    setSaving(true);
    setInvalidField('');
    setError('');
    const payload = {
      title: text('title'), slug: text('slug'), content: String(form.get('content') || ''), excerpt: text('excerpt'),
      thumbnail_url: text('thumbnail_url'), status: text('status') as BlogStatus,
      category_ids: form.getAll('category_ids').map(Number), tag_ids: form.getAll('tag_ids').map(Number),
    };
    try {
      if (post) await blogService.updateBlog(post.post_id, payload);
      else await blogService.createBlog(payload);
      navigate('/admin/manage-blogs', { state: { notice: post ? 'Đã cập nhật bài viết.' : 'Đã tạo bài viết.' } });
    } catch (requestError) {
      setError(errorMessage(requestError, 'Không lưu được bài viết.'));
    } finally {
      setSaving(false);
    }
  }

  return <form className="admin-form" onSubmit={save}>
    {error && !invalidField && <Notice error>{error}</Notice>}
    <div className="admin-blog-editor">
      <fieldset disabled={saving} className="admin-panel admin-form-fields">
        <label>Tiêu đề<input className="admin-field" name="title" defaultValue={post?.title} required aria-invalid={invalidField === 'title'} />
          {invalidField === 'title' && <span className="admin-field-error" role="alert">{error}</span>}
        </label>
        <label>Đường dẫn<input className="admin-field" name="slug" defaultValue={post?.slug} required aria-invalid={invalidField === 'slug'} />
          {invalidField === 'slug' && <span className="admin-field-error" role="alert">{error}</span>}
        </label>
        <label>Mô tả ngắn<textarea className="admin-field" name="excerpt" rows={3} defaultValue={post?.excerpt || ''} /></label>
        <label>Nội dung bài viết<textarea className="admin-field" name="content" rows={14} defaultValue={post?.content || ''} required aria-invalid={invalidField === 'content'} />
          {invalidField === 'content' && <span className="admin-field-error" role="alert">{error}</span>}
        </label>
      </fieldset>
      <fieldset disabled={saving} className="admin-panel admin-form-fields">
        <label>Trạng thái<select className="admin-field" name="status" defaultValue={post?.status || 'Draft'}>
          <option value="Draft">Bản nháp</option><option value="Pending">Chờ duyệt</option><option value="Published">Xuất bản</option>
        </select></label>
        <label>URL ảnh bìa<input className="admin-field" inputMode="url" name="thumbnail_url" defaultValue={post?.thumbnail_url || ''} /></label>
        <fieldset className="admin-destination-field">
          <legend>Danh mục</legend>
          {categories.length ? <div className="admin-checkbox-options">
            {categories.map((category) => <label key={category.categories_id}><input type="checkbox" name="category_ids" value={category.categories_id}
              defaultChecked={post?.categories?.some((item) => item.categories_id === category.categories_id)} />{category.name}</label>)}
          </div> : <p className="admin-muted">Chưa có danh mục.</p>}
        </fieldset>
        <fieldset className="admin-destination-field">
          <legend>Thẻ</legend>
          {tags.length ? <div className="admin-checkbox-options">
            {tags.map((tag) => <label key={tag.tag_id}><input type="checkbox" name="tag_ids" value={tag.tag_id}
              defaultChecked={post?.tags?.some((item) => item.tag_id === tag.tag_id)} />{tag.name}</label>)}
          </div> : <p className="admin-muted">Chưa có thẻ.</p>}
        </fieldset>
      </fieldset>
    </div>
    <div className="admin-form-actions">
      <Link className="admin-button" to="/admin/manage-blogs">Hủy</Link>
      <button className="admin-button admin-button-primary" type="submit" disabled={saving}>{saving ? 'Đang lưu…' : post ? 'Lưu thay đổi' : 'Tạo bài viết'}</button>
    </div>
  </form>;
}
