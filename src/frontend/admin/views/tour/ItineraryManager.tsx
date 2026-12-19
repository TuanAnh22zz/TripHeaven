import React from 'react';
import { CCard, CCardBody, CCardHeader, CButton } from '@coreui/react';
const CardHeader = CCardHeader as any;
const Button = CButton as any;

const ItineraryManager = ({ tourId }: { tourId: string }) => {
  return (
    <CCard className="mb-4">
      <CardHeader>
        <strong>Itinerary (Daily Schedule)</strong>
        <Button size="sm" color="success" className="float-end">Add Day</Button>
      </CardHeader>
      <CCardBody>
        <p className="text-center text-medium-emphasis">
          Itinerary management feature is under construction for Tour #{tourId}.
        </p>
      </CCardBody>
    </CCard>
  );
};
export default ItineraryManager;