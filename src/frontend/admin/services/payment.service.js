import axios from 'axios'

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000' })
const unwrapResponse = (response) => response?.data?.data ?? response?.data
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('admin_token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

export const adminPaymentService = {
  async list(params) { return unwrapResponse(await api.get('/admin/payments', { params })) },
  async statistics() { return unwrapResponse(await api.get('/admin/payments/statistics')) },
  async detail(id) { return unwrapResponse(await api.get(`/admin/payments/${id}`)) },
  async reconcile(id) { return unwrapResponse(await api.post(`/admin/payments/${id}/reconcile`)) },
}
