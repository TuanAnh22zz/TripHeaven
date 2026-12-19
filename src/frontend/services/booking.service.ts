// src/frontend/services/booking.service.ts

import api from './api'; // DÙNG ĐÚNG FILE CỦA BẠN
export type PaymentMethod = 'later' | 'bank' | 'payos' | 'vnpay' | 'momo';
export interface CreateBookingPayload {
  tour_id: number;
  departure_date: string;
  adults: number;
  children: number;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  note?: string;
  payment_method: PaymentMethod;
}

export interface BookingResponse {
  success: boolean;
  message: string;
  data?: any;
}

export interface BookingFromAPI {
  booking_id: number;
  booking_type?: 'SYSTEM_TOUR' | 'AI_TOUR';
  ai_tour_quote?: { id: string; tourId: string; tourTitle: string; expiresAt: string | null } | null;
  tour: {
    tour_id?: number;
    name: string;
    main_image_url?: string;
    duration_days?: number;
    destination?: string;
  };
  departure_date: string;
  total_price: number;
  payment_method: PaymentMethod
  status: string;
  booking_date?: string | Date;
  adults?: number;
  children?: number;
  payment_status?: 'not_started' | 'initiated' | 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'expired' | 'review_required';
}

export interface PayOSPaymentSession {
  orderCode: number;
  checkoutUrl: string;
  qrCode?: string | null;
  amount?: number;
  currency?: string;
  description?: string;
}

class BookingService {
  async createBooking(payload: CreateBookingPayload): Promise<BookingResponse> {
    try {
      const response = await api.post('/booking', payload);
      return response.data;
    } catch (error: any) {
      const responseData = error.response?.data;
      const validationErrors = Array.isArray(responseData?.error)
        ? responseData.error.join(' ')
        : undefined;
      throw new Error(validationErrors || responseData?.message || 'Đặt tour thất bại!');
    }
  }

  async createPayOSPayment(bookingId: number): Promise<PayOSPaymentSession> {
    try {
      const response = await api.post(`/booking/${bookingId}/payos-payment`);
      return response.data?.data || response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Không thể tạo link thanh toán PayOS.');
    }
  }

  async getPayOSPaymentStatus(orderCode: string): Promise<{ status: string; message?: string; amount?: number; currency?: string; checkoutUrl?: string | null; qrCode?: string | null; paidAt?: string | null; bookingId?: number; bookingType?: 'SYSTEM_TOUR' | 'AI_TOUR' }> {
    const response = await api.get(`/booking/payos-payment/${encodeURIComponent(orderCode)}`);
    return response.data?.data || response.data;
  }

  async getMyActiveBookings(): Promise<BookingFromAPI[]> {
    try {
      const response = await api.get('/booking/my-bookings');
      
      if (response?.data) {
        if (Array.isArray(response.data)) { 
          return response.data;
        }
        if (Array.isArray(response.data.data)) {
          return response.data.data;
        }
      }
      return [];
    } catch (error) {
      console.error('Lỗi gọi API booking:', error);
      return [];
    }
  }


  async getMyBookings(): Promise<BookingFromAPI[]> {
    try {
      const response = await api.get('/booking/my-bookings');
      if (Array.isArray(response.data)) return response.data;
      if (Array.isArray(response.data?.data)) return response.data.data;
      return [];
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Lỗi tải đơn hàng');
    }
  }

  async cancelBooking(booking_id: number): Promise<BookingResponse> {
    try {
      const response = await api.delete(`/booking/${booking_id}`);
      return response.data;
    } catch (error: any) {
      throw new Error(error.response?.data?.message || 'Hủy đơn thất bại!');
    }
  }
}

export const bookingService = new BookingService();
