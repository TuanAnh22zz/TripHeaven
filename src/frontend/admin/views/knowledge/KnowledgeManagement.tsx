import { useCallback, useState } from 'react';
import { AdminTable, count, date, Dialog, Filter, ListState, matches, Notice, PageHeading, Pagination, SearchField } from '../../components/AdminUI';
import { adminApi, adminGet } from '../../services/admin-api';
import { errorMessage, useAdminResource } from '../../services/useAdminResource';

interface KnowledgeDocument {
  document_id: number; document_type: string; source_id: number; title: string;
  source_updated_at: string | null; synced_at: string; chunk_count: number;
}
const sources: Record<string, string> = { tour: 'Tour', destination: 'Điểm đến', blog: 'Bài viết' };
const limit = 12;

export default function KnowledgeManagement() {
  const [search, setSearch] = useState('');
  const [source, setSource] = useState('');
  const [page, setPage] = useState(1);
  const [action, setAction] = useState<'sync' | KnowledgeDocument>();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; error?: boolean }>();
  const load = useCallback((signal: AbortSignal) => adminGet<KnowledgeDocument[]>('/knowledge', undefined, signal), []);
  const { data, loading, error, reload } = useAdminResource(load);
  const filtered = (data || []).filter((document) => (!source || source === document.document_type) && matches(search, document.title, document.source_id));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / limit)));

  async function applyAction() {
    if (!action || busy) return;
    setBusy(true);
    setFeedback(undefined);
    try {
      if (action === 'sync') {
        const { data: response } = await adminApi.post<{ data: { total: number; indexed: number; unchanged: number } }>('/knowledge/sync', undefined, { timeout: 0 });
        setFeedback({ text: `Đã đồng bộ ${response.data.total} tài liệu. Cập nhật ${response.data.indexed}, giữ nguyên ${response.data.unchanged}.` });
      } else {
        await adminApi.delete(`/knowledge/${action.document_id}`);
        setFeedback({ text: 'Đã gỡ tài liệu khỏi kho tri thức.' });
      }
      setAction(undefined);
      reload();
    } catch (requestError) {
      setFeedback({ error: true, text: errorMessage(requestError, 'Không hoàn tất được thao tác.') });
    } finally {
      setBusy(false);
    }
  }

  return <>
    <PageHeading title="Dữ liệu tri thức" description="Quản lý tài liệu từ tour, điểm đến và bài viết dùng cho trợ lý du lịch." actions={
      <button className="admin-button admin-button-primary" type="button" onClick={() => { setFeedback(undefined); setAction('sync'); }}>Đồng bộ dữ liệu</button>
    } />
    {feedback && !action && <Notice error={feedback.error}>{feedback.text}</Notice>}
    <section className="admin-panel">
      <div className="admin-toolbar">
        <SearchField value={search} onChange={(value) => { setSearch(value); setPage(1); }} placeholder="Tìm tài liệu hoặc mã nguồn" />
        <Filter label="Nguồn" value={source} onChange={(value) => { setSource(value); setPage(1); }} options={Object.entries(sources)} allLabel="Tất cả nguồn" />
      </div>
      {filtered.length ? <>
        <AdminTable label="Tài liệu tri thức" headings={['Tài liệu', 'Nguồn', 'Cập nhật nguồn', 'Đồng bộ gần nhất', { label: 'Số đoạn', numeric: true }, 'Thao tác']}>
          {filtered.slice((currentPage - 1) * limit, currentPage * limit).map((document) => <tr key={document.document_id}>
            <td><strong>{document.title}</strong></td><td>{sources[document.document_type] || document.document_type} #{document.source_id}</td>
            <td className="admin-nowrap">{date(document.source_updated_at)}</td><td className="admin-nowrap">{date(document.synced_at, true)}</td>
            <td className="admin-number">{count(document.chunk_count)}</td>
            <td><button className="admin-button admin-button-danger" type="button" onClick={() => { setFeedback(undefined); setAction(document); }}>Gỡ</button></td>
          </tr>)}
        </AdminTable>
        <Pagination page={currentPage} limit={limit} total={filtered.length} onChange={setPage} />
      </> : <ListState loading={loading} error={error} retry={reload} empty="Không có tài liệu phù hợp." />}
    </section>
    {action && <Dialog title={action === 'sync' ? 'Đồng bộ dữ liệu tri thức' : 'Gỡ tài liệu tri thức'} onClose={() => { if (!busy) setAction(undefined); }}>
      {feedback?.error && <Notice error>{feedback.text}</Notice>}
      <p>{action === 'sync' ? 'Cập nhật kho tri thức từ tour đang hoạt động, điểm đến và bài viết đã xuất bản.' : `Gỡ “${action.title}” và các đoạn của tài liệu này khỏi kho tri thức. Tài liệu có thể được đưa lại vào lần đồng bộ tiếp theo.`}</p>
      <div className="admin-form-actions">
        <button type="button" className="admin-button" disabled={busy} onClick={() => setAction(undefined)}>Hủy</button>
        <button type="button" className="admin-button admin-button-primary" disabled={busy} onClick={() => void applyAction()}>
          {busy ? 'Đang xử lý…' : action === 'sync' ? 'Đồng bộ' : 'Gỡ tài liệu'}
        </button>
      </div>
    </Dialog>}
  </>;
}
