import CatalogList from '../../components/CatalogList';
import destinationService from '../../../services/destination.service';

async function loadDestinations() {
  return (await destinationService.getAllDestinations()).map((item) => ({ ...item, id: item.destination_id }));
}

export default function DestinationList() {
  return <CatalogList title="Điểm đến" description="Quản lý các địa điểm được sử dụng trong danh mục tour."
    path="/admin/destinations" detail load={loadDestinations} remove={destinationService.deleteDestination} />;
}
