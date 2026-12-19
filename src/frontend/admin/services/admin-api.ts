import axios from 'axios';
import type { API_Response } from '../../../backend/src/common/interfaces';

export const adminApi = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000',
});

adminApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export async function adminGet<T>(path: string, params?: object, signal?: AbortSignal): Promise<T> {
  const { data } = await adminApi.get<API_Response<T>>(path, { params, signal });
  if (data.data === undefined || data.data === null) throw new Error(data.message);
  return data.data;
}
