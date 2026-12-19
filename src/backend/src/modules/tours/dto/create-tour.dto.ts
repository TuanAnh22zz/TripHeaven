import { ArrayUnique, IsArray, IsInt, IsString, IsNotEmpty, IsNumber, IsOptional, IsEnum, IsPositive, Min, Max } from 'class-validator';
import { TourStatus } from 'src/models/TourModel/tour.model';

export class CreateTourDto {
    @IsNotEmpty()
    @IsString()
    name: string;

    @IsNotEmpty({ message: 'Số ngày không được để trống' })
    @IsNumber({}, { message: 'Số ngày phải là một con số' })
    @IsPositive({ message: 'Số ngày phải là số dương' })
    duration_days: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  discount_percent?: number;
  
  @IsOptional() 
  @IsString()
  accommodation?: string;
  
  @IsOptional() 
  @IsString()
  best_season?: string;
  
  @IsOptional() 
  @IsString()
  journey?: string;
  
  @IsOptional() 
  @IsString()
  meal?: string;

  @IsOptional() 
  @IsString()
  description?: string;
  
  @IsOptional() 
  @IsString()
  main_image_url?: string;
  
  @IsOptional() 
  @IsEnum(TourStatus)
  status?: TourStatus;
  
  @IsNotEmpty() 
  @IsNumber()
  tour_type_id: number;

  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  destination_ids?: number[];

}
