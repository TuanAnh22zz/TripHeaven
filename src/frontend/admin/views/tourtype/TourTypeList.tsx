import CatalogList from '../../components/CatalogList';
import tourTypeService from '../../../services/tour_types.service';

async function loadTourTypes() {
  return (await tourTypeService.getAllTourTypes()).map((item) => ({ ...item, id: item.tour_type_id }));
}

export default function TourTypeList() {
  return <CatalogList title="Loại tour" description="Quản lý các loại hình dùng để phân nhóm tour."
    path="/admin/tour-types" load={loadTourTypes} remove={tourTypeService.deleteTourType} />;
}
