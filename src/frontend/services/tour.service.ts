import { adminApi } from '../admin/services/admin-api';
import api from './api';
import { API_Response } from 'src/backend/src/common/interfaces';
import type { Tour } from '../types/tour.types';

export interface CreateTourPayload {
  name: string;
  duration_days: number;
  tour_type_id: number;
  destination_ids?: number[];
  discount_percent?: number;

  accommodation?: string;
  best_season?: string;
  journey?: string;
  meal?: string;
  description: string;
  main_image_url?: string;
  status?: 'active' | 'inactive';
}
export type UpdateTourPayload = Partial<CreateTourPayload>;

const getAllTours = async (includePrices = false): Promise<Tour[]> => {
  try {
    const response = await api.get<API_Response<Tour[]>>('/tours/all', { params: includePrices ? { includePrices } : undefined });
    return response.data.data || [];
  } catch (error) {
    console.error("Service Error: getAllTours failed.", error);
    throw error;
  }
};

const getTourById = async (id: number | string): Promise<Tour> => {
  try {
    const response = await api.get<API_Response<Tour>>(`/tours/${id}`);
    if (response.data.data && response.data) {
      return response.data.data;
    }
    throw new Error('API did not return tour data.');
  } catch (error) {
    console.error(`Service Error: getTourById failed for id ${id}.`, error);
    throw error;
  }
};

const createTour = async (data: CreateTourPayload): Promise<Tour> => {
  try {
    const response = await adminApi.post<API_Response<Tour>>('/tours/create', data);
    if (response.data?.data) {
      return response.data.data;
    }
    throw new Error('API did not return created tour data.');
  } catch (error) {
    console.error("Service Error: createTour failed.", error);
    throw error;
  }
};

const updateTour = async (id: number | string, data: UpdateTourPayload): Promise<void> => {
  await adminApi.patch(`/tours/update/${id}`, data);
};

const deleteTour = async (id: number | string): Promise<void> => {
  try {
    await adminApi.delete<API_Response<null>>(`/tours/${id}`);
  } catch (error) {
    console.error(`Service Error: deleteTour failed for id ${id}.`, error);
    throw error;
  }
};

const getToursByDestinationSlug = async (slug: string): Promise<Tour[]> => {
  try {
    const response = await api.get<API_Response<Tour[]>>(`/tours/destination/slug/${encodeURIComponent(slug)}`);
    return response.data.data || [];
  } catch (error) {
    console.error("Lỗi lấy tour theo điểm đến:", error);
    throw error;
  }
};
const updateTourDestinations = async (tourId: number, destinationIds: number[]) => {
  try {
    await adminApi.post(`/tours/${tourId}/destinations`, {
      destination_ids: destinationIds,
    });
  } catch (error: any) {
    console.error('Lỗi lưu điểm đến:', error.response?.data || error.message);
    throw error;
  }
};

const tourService = {
  getAllTours,
  getTourById,
  createTour,
  updateTour,
  deleteTour,
  getToursByDestinationSlug,
  updateTourDestinations
};

export default tourService;
