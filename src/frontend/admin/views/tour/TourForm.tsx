import { useCallback, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ListState, Notice, PageHeading } from '../../components/AdminUI';
import { errorMessage, useAdminResource } from '../../services/useAdminResource';
import destinationService from '../../../services/destination.service';
import tourTypeService from '../../../services/tour_types.service';
import tourService, { type CreateTourPayload } from '../../../services/tour.service';
import type { Tour } from '../../../types/tour.types';
import type { DestinationType } from '../../../types/detination.types';
import type { TourType } from '../../../types/tour_types.types';
import TourResources from './TourResources';

const tabs = ['Thông tin', 'Hình ảnh', 'Lịch trình', 'Tùy chọn giá'];

export default function TourForm() {
  const { id } = useParams();
  const load = useCallback(async () => {
    const [types, destinations, tour] = await Promise.all([
      tourTypeService.getAllTourTypes(), destinationService.getAllDestinations(), id ? tourService.getTourById(id) : null,
    ]);
    return { types, destinations, tour };
  }, [id]);
  const { data, loading, error, reload } = useAdminResource(load);

  return <>
    <PageHeading title={id ? 'Chỉnh sửa tour' : 'Thêm tour'} description={data?.tour?.name} actions={<>
      <Link className="admin-button" to="/admin/manage-tours">Về danh sách</Link>
      {data?.tour && <Link className="admin-button" to={`/admin/tours/${id}`}>Xem chi tiết</Link>}
    </>} />
    {data ? <TourEditor key={id || 'create'} {...data} /> :
      <div className="admin-panel"><ListState loading={loading} error={error} retry={reload} /></div>}
  </>;
}

function TourEditor({ tour, destinations, types }: { tour: Tour | null; destinations: DestinationType[]; types: TourType[] }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [tab, setTab] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState<string>(location.state?.notice || '');
  const [destinationMissing, setDestinationMissing] = useState(false);
  const [selected, setSelected] = useState(tour?.destinations?.map((item) => item.destination_id) || []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setError('');
    setNotice('');
    if (!selected.length) { setDestinationMissing(true); return; }

    const form = new FormData(event.currentTarget);
    const string = (key: string) => String(form.get(key) || '').trim();
    const payload: CreateTourPayload = {
      name: string('name'), duration_days: Number(form.get('duration_days')), tour_type_id: Number(form.get('tour_type_id')),
      status: string('status') === 'inactive' ? 'inactive' : 'active', discount_percent: Number(form.get('discount_percent')),
      destination_ids: selected, description: string('description'), accommodation: string('accommodation'),
      meal: string('meal'), journey: string('journey'), best_season: string('best_season'), main_image_url: string('main_image_url'),
    };
    if (!payload.name) { setError('Vui lòng nhập tên tour.'); return; }
    setSaving(true);
    try {
      if (tour) {
        await tourService.updateTour(tour.tour_id, payload);
        setNotice('Đã lưu thông tin tour.');
      } else {
        const created = await tourService.createTour(payload);
        navigate(`/admin/tours/update/${created.tour_id}`, { replace: true, state: { notice: 'Đã tạo tour. Bạn có thể bổ sung hình ảnh, lịch trình và giá.' } });
      }
    } catch (requestError) {
      setError(errorMessage(requestError, 'Không lưu được tour.'));
    } finally {
      setSaving(false);
    }
  }

  return <section className="admin-panel admin-form">
    {tour && <div className="admin-segment" role="group" aria-label="Nội dung tour">
      {tabs.map((label, index) => <button key={label} type="button" aria-pressed={tab === index} onClick={() => setTab(index)}>{label}</button>)}
    </div>}
    <form className="admin-form-fields" onSubmit={submit} hidden={tab !== 0}>
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <fieldset disabled={saving} className="admin-tour-fields">
        <label className="admin-span-two">Tên tour<input className="admin-field" name="name" defaultValue={tour?.name} required /></label>
        <label>Loại tour<select className="admin-field" name="tour_type_id" defaultValue={tour?.tour_type_id || ''} required>
          <option value="">Chọn loại tour</option>{types.map((type) => <option key={type.tour_type_id} value={type.tour_type_id}>{type.name}</option>)}
        </select></label>
        <label>Số ngày<input type="number" className="admin-field" name="duration_days" min={1} step={1} defaultValue={tour?.duration_days} required /></label>
        <label>Trạng thái<select className="admin-field" name="status" defaultValue={tour?.status || 'active'}><option value="active">Đang mở bán</option><option value="inactive">Tạm dừng</option></select></label>
        <label>Chiết khấu (%)<input type="number" className="admin-field" name="discount_percent" min={0} max={100} step={0.01} defaultValue={tour?.discount_percent ?? 0} /></label>
      </fieldset>
      <fieldset disabled={saving} className="admin-destination-field" aria-describedby={destinationMissing ? 'tour-destination-error' : undefined}>
        <legend>Điểm đến <span className="admin-muted">({selected.length} đã chọn)</span></legend>
        {destinations.length ? <div className="admin-checkbox-options">
          {destinations.map((place) => <label key={place.destination_id}>
            <input type="checkbox" checked={selected.includes(place.destination_id)} onChange={(event) => {
              const checked = event.target.checked;
              setSelected((current) => checked ? [...current, place.destination_id] : current.filter((key) => key !== place.destination_id));
              if (checked) setDestinationMissing(false);
            }} />{place.name}
          </label>)}
        </div> : <p className="admin-muted">Chưa có điểm đến. <Link to="/admin/destinations/add">Thêm điểm đến</Link></p>}
        {destinationMissing && <p className="admin-field-error" id="tour-destination-error" role="alert">Vui lòng chọn ít nhất một điểm đến.</p>}
      </fieldset>
      <fieldset disabled={saving} className="admin-tour-fields">
        <label>Hành trình<input className="admin-field" name="journey" defaultValue={tour?.journey || ''} /></label>
        <label>Mùa đẹp nhất<input className="admin-field" name="best_season" defaultValue={tour?.best_season || ''} /></label>
        <label>Chỗ ở<input className="admin-field" name="accommodation" defaultValue={tour?.accommodation || ''} /></label>
        <label>Bữa ăn<input className="admin-field" name="meal" defaultValue={tour?.meal || ''} /></label>
        <label className="admin-span-two">URL ảnh bìa<input className="admin-field" type="url" name="main_image_url" defaultValue={tour?.main_image_url || ''} /></label>
        <label className="admin-span-two">Mô tả tour<textarea className="admin-field" name="description" rows={5} defaultValue={tour?.description || ''} /></label>
      </fieldset>
      <div className="admin-form-actions">
        <Link className="admin-button" to="/admin/manage-tours">Hủy</Link>
        <button type="submit" className="admin-button admin-button-primary" disabled={saving}>{saving ? 'Đang lưu…' : tour ? 'Lưu thay đổi' : 'Tạo tour và tiếp tục'}</button>
      </div>
    </form>
    {tour && <TourResources tour={tour} tab={tab} />}
  </section>;
}
