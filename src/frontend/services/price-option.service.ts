import { adminApi } from '../admin/services/admin-api';
import api from './api';
import { API_Response } from 'src/backend/src/common/interfaces';
import { PriceOption } from '../types/price-option.types';

export type CreatePriceOptionPayload = Omit<PriceOption, 'price_option_id'>;
export type UpdatePriceOptionPayload = Partial<CreatePriceOptionPayload>;

const getPriceOptionsByTour = async (tourId: number | string): Promise<PriceOption[]> => {
  try {
    const response = await api.get<API_Response<PriceOption[]>>(`/price-options/tour/${tourId}`);
    return response.data.data || [];
  } catch (error) {
    console.error(`Service Error: getPriceOptionsByTour failed for tourId ${tourId}.`, error);
    throw error;
  }
};

const createPriceOption = async (data: CreatePriceOptionPayload): Promise<PriceOption> => {
  try {
    const response = await adminApi.post<API_Response<PriceOption>>('/price-options/create', data);
    if (response.data?.data) {
      return response.data.data;
    }
    throw new Error('API did not return created price option data.');
  } catch (error) {
    console.error("Service Error: createPriceOption failed.", error);
    throw error;
  }
};

const updatePriceOption = async (id: number | string, data: UpdatePriceOptionPayload): Promise<void> => {
  await adminApi.patch(`/price-options/update/${id}`, data);
};

const deletePriceOption = async (id: number | string): Promise<void> => {
  try {
    await adminApi.delete<API_Response<null>>(`/price-options/${id}`);
  } catch (error) {
    console.error(`Service Error: deletePriceOption failed for id ${id}.`, error);
    throw error;
  }
};

const priceOptionService = {
  getPriceOptionsByTour,
  createPriceOption,
  updatePriceOption,
  deletePriceOption,
};

export default priceOptionService;