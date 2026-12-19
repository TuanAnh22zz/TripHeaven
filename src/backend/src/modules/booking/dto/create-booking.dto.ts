

import { IsNotEmpty, IsNumber, IsString, IsDateString, Min, IsEnum, IsEmail, IsOptional, Matches } from 'class-validator';
export enum PaymentMethod {
  Later = 'later',
  Bank = 'bank',
  PayOS = 'payos',
}
export class CreateBookingDto {
  @IsNotEmpty()
  @IsNumber()
  tour_id: number;

  


  @IsNotEmpty()
  @IsDateString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  departure_date: string; // '2025-12-20'

  @IsNotEmpty()
  @IsNumber()
  @Min(1)
  adults: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  children: number = 0;

  @IsNotEmpty()
  @IsString()
  customer_name: string;

  @IsNotEmpty()
  @IsEmail()
  customer_email: string;

  @IsNotEmpty()
  @IsString()
  customer_phone: string;

  @IsOptional()
  @IsString()
  note?: string;

  @IsNotEmpty() // <<< THÊM TRƯỜNG MỚI
  @IsEnum(PaymentMethod, { message: 'Phương thức thanh toán không hợp lệ' })
  payment_method: PaymentMethod;
}
