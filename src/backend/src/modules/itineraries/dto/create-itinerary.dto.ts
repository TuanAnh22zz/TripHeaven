import { IsNotEmpty, IsString, IsNumber, Min } from 'class-validator';

export class CreateItineraryDto {
  
  @IsNotEmpty({ message: 'Day Number không được để trống.' })
  @IsNumber({}, { message: 'Day Number  phải là một con số.' })
  @Min(1, { message: 'Day Number phải lớn hơn hoặc bằng 1.' })
  day_number: number;

  /**
   * Tiêu đề cho ngày đó.
   * Ví dụ: "Ngày 1: Hà Nội - Khám phá 36 phố phường"
   * @example "Ngày 1: Hà Nội - Khám phá 36 phố phường"
   */
  @IsNotEmpty({ message: 'Title không được để trống.' })
  @IsString()
  title: string;

  /**
   * Mô tả chi tiết các hoạt động trong ngày.
   * @example "Sáng: Xe và HDV đón quý khách tại điểm hẹn, bắt đầu hành trình khám phá phố cổ. Chiều: Tham quan Hồ Gươm, Đền Ngọc Sơn. Tối: Thưởng thức đặc sản chả cá Lã Vọng."
   */
  @IsNotEmpty({ message: 'Mô tả (description) không được để trống.' })
  @IsString()
  description: string;

  /**
   * ID của tour mà lịch trình này thuộc về.
   * @example 15
   */
  @IsNotEmpty({ message: 'ID của tour (tour_id) không được để trống.' })
  @IsNumber({}, { message: 'ID của tour phải là một con số.' })
  tour_id: number;
}
