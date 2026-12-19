import { adminApi } from '../admin/services/admin-api';
import api from './api';
import { API_Response } from 'src/backend/src/common/interfaces';
import { Itinerary } from '../types/itinerary.types';

export type CreateItineraryPayload = Omit<Itinerary, 'itinerary_id'>;
export type UpdateItineraryPayload = Partial<CreateItineraryPayload>;

const getItinerariesByTour = async (tourId: number | string): Promise<Itinerary[]> => {
  try {
    const response = await api.get<API_Response<Itinerary[]>>(`/itineraries/tour/${tourId}`);
    return response.data.data || [];
  } catch (error) {
    console.error("Service Error: getItinerariesByTour failed for tourId", tourId, error);
    throw error;
  }
};

const createItinerary = async (data: CreateItineraryPayload): Promise<Itinerary> => {
  try {
    const response = await adminApi.post<API_Response<Itinerary>>('/itineraries/create', data);
    if (response.data?.data) {
      return response.data.data;
    }
    throw new Error('API did not return created itinerary data.');
  } catch (error) {
    console.error("Service Error: createItinerary failed.", error);
    throw error;
  }
};
const updateItinerary = async (id: number | string, data: UpdateItineraryPayload): Promise<void> => {
  await adminApi.patch(`/itineraries/update/${id}`, data);
};

const deleteItinerary = async (id: number | string): Promise<void> => {
  try {
    await adminApi.delete<API_Response<null>>(`/itineraries/${id}`);
  } catch (error) {
    console.error(`Service Error: deleteItinerary failed for id ${id}.`, error);
    throw error;
  }
};

const itineraryService = {
  getItinerariesByTour,
  createItinerary,
  deleteItinerary,
  updateItinerary
};

export default itineraryService;