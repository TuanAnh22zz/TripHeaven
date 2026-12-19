// Import các kiểu dữ liệu liên quan
import { Itinerary } from './itinerary.types';
import { PriceOption } from './price-option.types';
import { TourImage } from './tour-image.types';
import { DestinationType } from './detination.types';
import { TourType } from './tour_types.types';

export interface Tour {
  tour_id: number;
  name: string;
  slug: string;
  accommodation: string | null;
  best_season: string | null;
  journey: string | null;
  meal: string | null;
  duration_days: string | number;
  discount_percent?: number | string;
  discount?: {
    discount_id: number;
    discount_percent: number | string;
    is_active: boolean;
  } | null;
  description: string;
  main_image_url: string | null;
  status: 'active' | 'inactive';
  tour_type_id: number;
  price: number; //
  tourType?: TourType;       
  destinations?: DestinationType[]; 
  itineraries?: Itinerary[];   
  price_options?: PriceOption[]; 
  images?: TourImage[];        
}

export interface TourFormData {
  name: string;
  accommodation: string | null;
  best_season: string | null;
  journey: string | null;
  meal: string | null;
  description: string | null;
  main_image_url: string | null;
  tour_type_id: string | number; 
  status: 'active' | 'inactive';
  destination_id?: string | number; 
  price: string | number; 
  discount_percent?: string | number;
  duration_days: string | number;

}
