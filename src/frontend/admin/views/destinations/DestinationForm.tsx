import CatalogForm from '../../components/CatalogForm';
import destinationService from '../../../services/destination.service';

export default function DestinationForm() {
  return <CatalogForm name="điểm đến" path="/admin/manage-destinations" get={destinationService.getDestinationById}
    create={destinationService.createDestination} update={destinationService.updateDestination} />;
}
