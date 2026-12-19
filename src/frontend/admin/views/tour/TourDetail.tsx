import { useCallback } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AdminTable, DetailGroup, ListState, money, PageHeading, Status } from '../../components/AdminUI';
import { useAdminResource } from '../../services/useAdminResource';
import tourService from '../../../services/tour.service';
import { getDiscountedPrice } from '../../../utils/price';

export default function TourDetail() {
  const { id } = useParams();
  const load = useCallback(() => tourService.getTourById(id || ''), [id]);
  const { data: tour, loading, error, reload } = useAdminResource(load);

  return <>
    <PageHeading title={tour?.name || 'Chi tiết tour'} description={tour ? `Tour #${tour.tour_id}` : undefined} actions={<>
      <Link className="admin-button" to="/admin/manage-tours">Về danh sách</Link>
      {tour && <Link className="admin-button admin-button-primary" to={`/admin/tours/update/${tour.tour_id}`}>Chỉnh sửa tour</Link>}
    </>} />
    {!tour ? <div className="admin-panel"><ListState loading={loading} error={error} retry={reload} /></div> : <>
      <div className="admin-detail-grid">
        <DetailGroup title="Thông tin mở bán" fields={[
          ['Trạng thái', <Status value={tour.status} labels={{ active: 'Đang mở bán', inactive: 'Tạm dừng' }} />],
          ['Loại tour', tour.tourType?.name], ['Điểm đến', tour.destinations?.map((place) => place.name).join(', ')],
          ['Thời lượng', `${tour.duration_days} ngày`], ['Chiết khấu', `${Number(tour.discount_percent || 0)}%`],
        ]} />
        <DetailGroup title="Thông tin chuyến đi" fields={[
          ['Hành trình', tour.journey], ['Chỗ ở', tour.accommodation], ['Bữa ăn', tour.meal], ['Mùa đẹp nhất', tour.best_season],
        ]} />
      </div>
      {tour.description && <section className="admin-panel admin-tour-section"><header className="admin-panel-title"><h2>Mô tả</h2></header><p className="admin-tour-copy">{tour.description}</p></section>}
      <section className="admin-panel admin-tour-section">
        <header className="admin-panel-title"><h2>Tùy chọn giá</h2></header>
        {tour.price_options?.length ? <AdminTable label="Tùy chọn giá" headings={['Hạng giá', { label: 'Giá gốc', numeric: true }, { label: 'Giá áp dụng', numeric: true }]}>
          {tour.price_options.map((option) => <tr key={option.price_option_id}>
            <td>{option.option_name}</td><td className="admin-number">{money(option.price)}</td><td className="admin-number">{money(getDiscountedPrice(option.price, tour.discount_percent))}</td>
          </tr>)}
        </AdminTable> : <ListState empty="Chưa có tùy chọn giá." />}
      </section>
      <section className="admin-panel admin-tour-section">
        <header className="admin-panel-title"><h2>Lịch trình</h2></header>
        {tour.itineraries?.length ? <div className="admin-tour-copy">
          {[...tour.itineraries].sort((a, b) => a.day_number - b.day_number).map((day) => <details key={day.itinerary_id}>
            <summary>Ngày {day.day_number} · {day.title}</summary><p>{day.description || 'Chưa có mô tả.'}</p>
          </details>)}
        </div> : <ListState empty="Chưa có lịch trình." />}
      </section>
      <section className="admin-panel">
        <header className="admin-panel-title"><h2>Hình ảnh</h2></header>
        {tour.main_image_url || tour.images?.length ? <div className="admin-tour-gallery">
          {tour.main_image_url && <figure><img src={tour.main_image_url} alt={tour.name} loading="lazy" /><figcaption>Ảnh bìa</figcaption></figure>}
          {[...(tour.images || [])].sort((a, b) => a.display_order - b.display_order).map((image) =>
            <figure key={image.image_id}><img src={image.image_url} alt={image.alt_text || ''} loading="lazy" />{image.caption && <figcaption>{image.caption}</figcaption>}</figure>,
          )}
        </div> : <ListState empty="Chưa có hình ảnh." />}
      </section>
    </>}
  </>;
}
