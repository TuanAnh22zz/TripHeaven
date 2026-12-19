import { IsString, IsNotEmpty, IsOptional, IsUrl } from 'class-validator';

export class CreateTourTypeDto {
    @IsNotEmpty()
    @IsString()
    name: string;

    @IsOptional() 
    @IsUrl({}, { message: 'Thumbnail URL phải là một đường dẫn hợp lệ' })
    thumbnail_url?: string;

    @IsOptional()
    @IsString()
    description?: string;
}
