import CatalogForm from '../../components/CatalogForm';
import tourTypeService from '../../../services/tour_types.service';

export default function TourTypeForm() {
  return <CatalogForm name="loại tour" path="/admin/manage-tour-types" get={tourTypeService.getTourTypeById}
    create={tourTypeService.createTourType} update={tourTypeService.updateTourType} />;
}
