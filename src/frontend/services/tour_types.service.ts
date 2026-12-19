import { adminApi } from '../admin/services/admin-api';
import api from './api'; 
import { API_Response } from 'src/backend/src/common/interfaces';
import {TourType} from '../types/tour_types.types'

export type CreateTourTypePayload = Omit<TourType, 'tour_type_id'>
export type UpdateTourTypePayload = Partial<CreateTourTypePayload>

const getAllTourTypes = async (): Promise<TourType[]> => {
  try {
    const response = await api.get<API_Response<TourType[]>>('/tour-types/all');
    return response.data.data || []; 
  } catch (error) {
    console.error("Service Error: getAllDestinations failed.", error);
    throw error;
  }
};

const getTourTypeById = async (id: number | string): Promise<TourType> => {
  try {
      const response = await api.get<API_Response<TourType>>(`/tour-types/${id}`);
      if(response.data && response.data.data)
      {
          return response.data.data;
      }
      else
      {
          throw new Error('API did not return expected data structure.');
      }
  } catch (error) {
      console.error(`Service Error: getDestinationById failed for id ${id}.`, error);
      throw error;
  }
}


const createTourType = async (data: CreateTourTypePayload): Promise<TourType> => {
  try {
    const response = await adminApi.post<API_Response<TourType>>('/tour-types/create', data);
    if(response.data && response.data.data)
    {
        return response.data.data;

    }
    else
    {
        throw new Error('API did not return expected data structure.');
    }
  } catch (error) {
    console.error("Service Error: createDestination failed.", error);
    throw error;
  }
};

const updateTourType = async (id: number | string, data: UpdateTourTypePayload): Promise<void> => {
  await adminApi.patch(`/tour-types/update/${id}`, data);
};

const deleteTourType = async (id: number | string): Promise<void> => {
  try {
      await adminApi.delete<API_Response<null>>(`/tour-types/${id}`);
  } catch (error) {
      console.error(`Service Error: deleteDestination failed for id ${id}.`, error);
      throw error;
  }
}

const tourTypeService = {
  getAllTourTypes,
  getTourTypeById,
  createTourType,
  updateTourType,
  deleteTourType,
};

export default tourTypeService;