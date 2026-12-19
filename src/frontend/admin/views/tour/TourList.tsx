import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AddLink, AdminTable, DeleteDialog, Filter, ListState, matches, money, Notice,
  PageHeading, Pagination, SearchField, Status, Thumbnail, useLocalPage,
} from '../../components/AdminUI';
import { useAdminResource } from '../../services/useAdminResource';
import tourService from '../../../services/tour.service';
import destinationService from '../../../services/destination.service';
import tourTypeService from '../../../services/tour_types.service';
import type { Tour } from '../../../types/tour.types';
import { getDiscountedPrice } from '../../../utils/price';

export const tourStatuses = { active: 'Đang mở bán', inactive: 'Tạm dừng' };

async function loadCatalog() {
  const [tours, destinations, types] = await Promise.all([
    tourService.getAllTours(true), destinationService.getAllDestinations(), tourTypeService.getAllTourTypes(),
  ]);
  return { tours: [...tours].sort((a, b) => b.tour_id - a.tour_id), destinations, types };
}

export default function TourList() {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [destination, setDestination] = useState('');
  const [status, setStatus] = useState('');
  const [selected, setSelected] = useState<Tour>();
  const [notice, setNotice] = useState('');
  const { data, loading, error, reload } = useAdminResource(loadCatalog);
  const tours = (data?.tours || []).filter((tour) =>
    (!type || String(tour.tour_type_id) === type) && (!status || tour.status === status) &&
    (!destination || tour.destinations?.some((place) => String(place.destination_id) === destination)) &&
    matches(search, tour.tour_id, tour.name, tour.slug, tour.tourType?.name, ...tour.destinations?.map((place) => place.name) || []),
  );
  const list = useLocalPage(tours);
  const update = (setter: (value: string) => void) => (value: string) => { setter(value); list.reset(); };

  return <>
    <PageHeading title="Tour" description="Quản lý danh mục tour, giá và tình trạng mở bán." actions={<AddLink to="/admin/tours/add">Thêm tour</AddLink>} />
    {notice && <Notice>{notice}</Notice>}
    <section className="admin-panel">
      <div className="admin-toolbar">
        <SearchField value={search} onChange={update(setSearch)} placeholder="Tìm theo tên hoặc mã tour" />
        <Filter label="Loại tour" value={type} onChange={update(setType)} options={(data?.types || []).map((item) => [String(item.tour_type_id), item.name])} allLabel="Tất cả loại tour" />
        <Filter label="Điểm đến" value={destination} onChange={update(setDestination)} options={(data?.destinations || []).map((item) => [String(item.destination_id), item.name])} allLabel="Tất cả điểm đến" />
        <Filter label="Trạng thái" value={status} onChange={update(setStatus)} options={Object.entries(tourStatuses)} allLabel="Tất cả trạng thái" />
      </div>
      {list.items.length ? <>
        <AdminTable label="Danh sách tour" headings={['Tour', 'Điểm đến', 'Loại tour', { label: 'Giá người lớn', numeric: true }, 'Trạng thái', 'Thao tác']}>
          {list.items.map((tour) => {
            const price = tour.price_options?.find((option) => /người lớn|adult/i.test(option.option_name))?.price;
            return <tr key={tour.tour_id}>
              <td><div className="admin-cell-main"><Thumbnail src={tour.main_image_url} /><div>
                <Link to={`/admin/tours/${tour.tour_id}`}>{tour.name}</Link><span className="admin-cell-secondary">#{tour.tour_id} · {tour.duration_days} ngày</span>
              </div></div></td>
              <td>{tour.destinations?.map((place) => place.name).join(', ') || '—'}</td>
              <td>{tour.tourType?.name || '—'}</td>
              <td className="admin-number">
                {price !== undefined ? money(getDiscountedPrice(price, tour.discount_percent)) : '—'}
                {price !== undefined && Number(tour.discount_percent) > 0 && <del className="admin-cell-secondary">{money(price)}</del>}
              </td>
              <td><Status value={tour.status} labels={tourStatuses} /></td>
              <td><div className="admin-row-actions">
                <Link className="admin-button" to={`/admin/tours/update/${tour.tour_id}`}>Sửa</Link>
                <button className="admin-button admin-button-danger" type="button" onClick={() => setSelected(tour)}>Xóa</button>
              </div></td>
            </tr>;
          })}
        </AdminTable>
        <Pagination {...list.pagination} />
      </> : <ListState loading={loading} error={error} retry={reload} empty="Không có tour phù hợp." />}
    </section>
    {selected && <DeleteDialog name={selected.name} onClose={() => setSelected(undefined)} onDelete={async () => {
      await tourService.deleteTour(selected.tour_id);
      setNotice('Đã xóa tour.');
      reload();
    }} />}
  </>;
}
