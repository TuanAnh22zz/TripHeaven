import { IsString, IsNotEmpty, IsUrl, IsOptional, IsNumber } from 'class-validator';

export class CreateTourImageDto {
  @IsNotEmpty()
  @IsNumber()
  tour_id: number;

  @IsNotEmpty()
  @IsUrl()
  image_url: string;

  @IsOptional()
  @IsString()
  caption?: string;

  @IsOptional()
  @IsString()
  alt_text?: string;
  
  @IsOptional()
  @IsNumber()
  display_order?: number;
}