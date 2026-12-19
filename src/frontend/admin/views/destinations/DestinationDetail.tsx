import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminTable, ListState, PageHeading, Pagination, Status, useLocalPage } from '../../components/AdminUI';
import { adminGet } from '../../services/admin-api';
import { useAdminResource } from '../../services/useAdminResource';
import type { DestinationType } from '../../../types/detination.types';
import type { Tour } from '../../../types/tour.types';

export default function DestinationDetail() {
  const { id } = useParams();
  const load = useCallback(async (signal: AbortSignal) => {
    if (!id || !/^\d+$/.test(id)) return null;
    const [destination, tours] = await Promise.all([
      adminGet<DestinationType>(`/destinations/${id}`, undefined, signal),
      adminGet<Tour[]>('/tours/all', undefined, signal),
    ]);
    return { destination, tours: tours.filter((tour) => tour.destinations?.some((item) => item.destination_id === destination.destination_id)) };
  }, [id]);
  const { data, loading, error, reload } = useAdminResource(load);
  const list = useLocalPage(data?.tours || []);
  const place = data?.destination;

  return <>
    <PageHeading title={place?.name || 'Chi tiết điểm đến'} description={place ? `Điểm đến #${place.destination_id}` : undefined} actions={<>
      <Link className="admin-button" to="/admin/manage-destinations">Về danh sách</Link>
      {place && <Link className="admin-button admin-button-primary" to={`/admin/destinations/update/${place.destination_id}`}>Chỉnh sửa</Link>}
    </>} />
    {!place ? <section className="admin-panel"><ListState loading={loading} error={error} retry={reload} empty="Không tìm thấy điểm đến." /></section> :
      <div className="admin-report-stack">
        <section className="admin-panel admin-booking-details">
          <h2 className="m-0 text-base font-semibold">Thông tin điểm đến</h2>
          {place.thumbnail_url && <img className="max-h-56 w-full rounded-lg object-cover sm:max-w-sm" src={place.thumbnail_url} alt={place.name} loading="lazy" />}
          <dl className="admin-booking-fields"><div><dt>Đường dẫn</dt><dd>{place.slug}</dd></div><div><dt>Mô tả</dt><dd>{place.description || '—'}</dd></div></dl>
        </section>
        <section className="admin-panel">
          <header className="admin-panel-title"><h2>Tour liên quan</h2></header>
          {list.items.length ? <>
            <AdminTable label="Tour liên quan" headings={['Tour', 'Thời lượng', 'Trạng thái']}>
              {list.items.map((tour) => <tr key={tour.tour_id}>
                <td><Link to={`/admin/tours/${tour.tour_id}`}>{tour.name}</Link></td><td>{tour.duration_days} ngày</td>
                <td><Status value={tour.status} labels={{ active: 'Đang mở bán', inactive: 'Tạm dừng' }} /></td>
              </tr>)}
            </AdminTable>
            <Pagination {...list.pagination} />
          </> : <ListState empty="Chưa có tour nào gắn với điểm đến này." />}
        </section>
      </div>}
  </>;
}
