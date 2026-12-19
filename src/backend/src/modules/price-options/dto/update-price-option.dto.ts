import { PartialType } from '@nestjs/mapped-types';
import { CreatePriceOptionDto } from './create-price-option.dto';

export class UpdatePriceOptionDto extends PartialType(CreatePriceOptionDto) {}
