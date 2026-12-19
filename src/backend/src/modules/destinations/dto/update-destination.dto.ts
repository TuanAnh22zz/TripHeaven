import { PartialType } from '@nestjs/mapped-types';
import { CreateDestinationDto } from './create-destination.dto';
import { IsNotEmpty, IsOptional, IsString, MaxLength,IsUrl } from "class-validator";

export class UpdateDestinationDto extends PartialType(CreateDestinationDto) {

}
