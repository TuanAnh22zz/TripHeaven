import { IsInt, IsNotEmpty, IsOptional, IsString, Min } from 'class-validator';

export class CreateCategoryDto {
    @IsString({message: "Name phải là chuỗi"}) 
    @IsNotEmpty({message: "Name không được bỏ trống"})
    name: string

    @IsOptional()
    @IsInt()
    @Min(1)
    sortOrder?: number;

}
