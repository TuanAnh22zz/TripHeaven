import { IsString, IsNotEmpty, IsNumber } from 'class-validator';

export class CreatePriceOptionDto {

    @IsNotEmpty()
    @IsNumber()
    tour_id: number;
  
    @IsNotEmpty()
    @IsString()
    option_name: string;
  
    @IsNotEmpty()
    @IsNumber()
    price: number;

}
