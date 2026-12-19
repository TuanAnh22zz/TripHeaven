// src/frontend/admin-coreui/views/tours/ImageGalleryManager.tsx (TẠO FILE MỚI)

import React, { useState, useEffect } from 'react';
import {
  CButton, CCard, CCardBody, CCardHeader, CCol, CRow, CSpinner, CImage,
  CModal, CModalHeader, CModalTitle, CModalBody, CModalFooter, CFormLabel, CFormInput
} from '@coreui/react';
import CIcon from '@coreui/icons-react';
import { cilPlus, cilTrash } from '@coreui/icons';

// Import service và type
import tourImageService from '../../../services/tour-image.service'
import { TourImage } from '../../../types/tour-image.types';

interface ImageGalleryManagerProps {
  tourId: string | number;
}

// ==========================================================
const CardHeader = CCardHeader as any;
const Button = CButton as any;
const Spinner = CSpinner as any;
const ModalTitle = CModalTitle as any


const ImageGalleryManager: React.FC<ImageGalleryManagerProps> = ({ tourId }) => {
  const [images, setImages] = useState<TourImage[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [newImageUrl, setNewImageUrl] = useState('');
  const [newAltText, setNewAltText] = useState('');

  const fetchImages = async () => {
    setIsLoading(true);
    try {
      const imageData = await tourImageService.getTourImagesByTour(tourId);
      setImages(imageData);
    } catch (err) {
      setError('Could not load images.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (tourId) fetchImages();
  }, [tourId]);

  const handleAddImage = async () => {
    if (!newImageUrl) return alert('Please enter an image URL.');
    try {
      await tourImageService.createTourImage({
        image_url: newImageUrl,
        alt_text: newAltText,
        tour_id: Number(tourId),
      });
      alert('Image added successfully!');
      setNewImageUrl('');
      setNewAltText('');
      setIsModalVisible(false);
      fetchImages(); 
    } catch (err) {
      alert('Failed to add image.');
    }
  };

  const handleDeleteImage = async (imageId: number) => {
    if (window.confirm('Are you sure?')) {
      try {
        await tourImageService.deleteTourImage(imageId);
        alert('Image deleted!');
        fetchImages();
      } catch (err) {
        alert('Failed to delete image.');
      }
    }
  };

  return (
    <>
      <CCard className="mb-4">
        <CardHeader>
          <strong>Image Gallery</strong>
          <Button size="sm" color="success" className="float-end" onClick={() => setIsModalVisible(true)}>
            <CIcon icon={cilPlus} className="me-2" />
            Add Image
          </Button>
        </CardHeader>
        <CCardBody>
          {isLoading && <Spinner />}
          {error && <p className="text-danger">{error}</p>}
          {!isLoading && !error && (
            <CRow>
              {images.length > 0 ? (
                images.map(image => (
                  <CCol key={image.image_id} xs={6} md={4} lg={3} className="mb-4">
                    <div className="position-relative">
                      <CImage rounded thumbnail src={image.image_url} width="100%" height={150} style={{ objectFit: 'cover' }} />
                      <Button color="danger" size="sm" className="position-absolute top-0 end-0 m-1" onClick={() => handleDeleteImage(image.image_id)}>
                        <CIcon icon={cilTrash} />
                      </Button>
                    </div>
                  </CCol>
                ))
              ) : (
                <p className="text-center text-medium-emphasis">No images yet. Add one!</p>
              )}
            </CRow>
          )}
        </CCardBody>
      </CCard>

      <CModal visible={isModalVisible} onClose={() => setIsModalVisible(false)}>
        <CModalHeader><ModalTitle>Add New Image</ModalTitle></CModalHeader>
        <CModalBody>
          <div className="mb-3">
            <CFormLabel htmlFor="newImageUrl">Image URL</CFormLabel>
            <CFormInput type="url" id="newImageUrl" placeholder="https://..." value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} />
          </div>
          <div>
            <CFormLabel htmlFor="newAltText">Alt Text (for SEO)</CFormLabel>
            <CFormInput type="text" id="newAltText" placeholder="e.g., A cruise in Ha Long Bay" value={newAltText} onChange={(e) => setNewAltText(e.target.value)} />
          </div>
        </CModalBody>
        <CModalFooter>
          <Button color="secondary" onClick={() => setIsModalVisible(false)}>Cancel</Button>
          <Button color="primary" onClick={handleAddImage}>Save Image</Button>
        </CModalFooter>
      </CModal>
    </>
  );
};

export default ImageGalleryManager;