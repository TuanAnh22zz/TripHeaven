import { IsNotEmpty, IsOptional, IsString, MaxLength,IsUrl } from "class-validator";


export class CreateDestinationDto {
  @IsNotEmpty({ message: 'Name không được để trống' })
  @IsString()
  @MaxLength(100)
  name: string;


  @IsOptional() 
  @IsUrl({}, { message: 'Thumbnail URL không hợp lệ' })
  thumbnail_url?: string;

  @IsOptional()
  @IsString()
  description?: string;

}
