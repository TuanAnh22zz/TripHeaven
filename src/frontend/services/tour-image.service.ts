import { adminApi } from '../admin/services/admin-api';
import api from './api';
import { API_Response } from 'src/backend/src/common/interfaces';
import { TourImage } from '../types/tour-image.types';
export interface CreateTourImagePayload {
  image_url: string;
  alt_text?: string;
  tour_id: number;
}
export type UpdateTourImagePayload = Partial<CreateTourImagePayload>;

const getTourImagesByTour = async (tourId: number | string): Promise<TourImage[]> => {
  try {
    const response = await api.get<API_Response<TourImage[]>>(`/tour-images/all?tourId=${tourId}`);
    return response.data.data || [];
  } catch (error) {
    console.error(`Service Error: getTourImagesByTour failed for tourId ${tourId}.`, error);
    throw error;
  }
};

const createTourImage = async (data: CreateTourImagePayload): Promise<TourImage> => {
  try {
    const response = await adminApi.post<API_Response<TourImage>>('/tour-images/create', data);
    if (response.data.data && response.data) {
      return response.data.data;
    }
    throw new Error('API did not return created tour image data.');
  } catch (error) {
    console.error("Service Error: createTourImage failed.", error);
    throw error;
  }
};

const updateTourImage = async (id: number | string, data: UpdateTourImagePayload): Promise<TourImage> => {
    try {
      const response = await adminApi.patch<API_Response<TourImage>>(`/tour-images/update/${id}`, data);
      if (response.data?.data) {
        return response.data.data;
      }
      throw new Error('API did not return updated tour image data.');
    } catch (error) {
      console.error(`Service Error: updateTourImage failed for id ${id}.`, error);
      throw error;
    }
  };

const deleteTourImage = async (id: number | string): Promise<void> => {
  try {
    await adminApi.delete<API_Response<null>>(`/tour-images/${id}`);
  } catch (error) {
    console.error(`Service Error: deleteTourImage failed for id ${id}.`, error);
    throw error;
  }
};

const tourImageService = {
  getTourImagesByTour,
  createTourImage,
  deleteTourImage,
  updateTourImage
};

export default tourImageService;