import React from 'react';
import { CCard, CCardBody, CCardHeader, CButton } from '@coreui/react';
const CardHeader = CCardHeader as any;
const Button = CButton as any;
const PriceOptionManager = ({ tourId }: { tourId: string }) => {
  return (
    <CCard className="mb-4">
      <CardHeader>
        <strong>Pricing Options</strong>
        <Button size="sm" color="success" className="float-end">Add Price Option</Button>
      </CardHeader>
      <CCardBody>
        <p className="text-center text-medium-emphasis">
          Pricing management feature is under construction for Tour #{tourId}.
        </p>
      </CCardBody>
    </CCard>
  );
};
export default PriceOptionManager;