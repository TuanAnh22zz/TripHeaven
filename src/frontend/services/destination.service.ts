import { adminApi } from '../admin/services/admin-api';
import { API_Response } from 'src/backend/src/common/interfaces';
import { DestinationType } from '../types/detination.types';
import api from './api';
 




export type CreateDestinationPayload = Omit<DestinationType, 'destination_id' | 'thumbnail_url'> & { thumbnail_url: string | null };
export type UpdateDestinationPayload = Partial<CreateDestinationPayload>;



const getAllDestinations = async (): Promise<DestinationType[]> => {
  try {
    const response = await api.get<API_Response<DestinationType[]>>('/destinations/all');
    return response.data.data || []; 
  } catch (error) {
    console.error("Service Error: getAllDestinations failed.", error);
    throw error;
  }
};


const getDestinationById = async (id: number | string): Promise<DestinationType> => {
    try {
        const response = await api.get<API_Response<DestinationType>>(`/destinations/${id}`);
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


const createDestination = async (data: CreateDestinationPayload): Promise<DestinationType> => {
  try {
    const response = await adminApi.post<API_Response<DestinationType>>('/destinations/create', data);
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

const updateDestination = async (id: number | string, data: UpdateDestinationPayload): Promise<void> => {
  await adminApi.patch(`/destinations/update/${id}`, data);
};

const deleteDestination = async (id: number | string): Promise<void> => {
  try {
      await adminApi.delete<API_Response<null>>(`/destinations/${id}`);
  } catch (error) {
      console.error(`Service Error: deleteDestination failed for id ${id}.`, error);
      throw error;
  }
}



const destinationService = {
  getAllDestinations,
  getDestinationById,
  createDestination,
  updateDestination,
  deleteDestination,
};

export default destinationService;