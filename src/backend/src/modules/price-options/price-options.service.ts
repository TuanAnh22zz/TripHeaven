import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { PriceOption } from 'src/models/TourModel/price.model.';
import { CreatePriceOptionDto } from './dto/create-price-option.dto';
import { UpdatePriceOptionDto } from './dto/update-price-option.dto';

@Injectable()
export class PriceOptionsService {
  constructor(
    @InjectModel(PriceOption)
    private priceOptionModel: typeof PriceOption,
  ) {}

   async create(createPriceOptionDto: CreatePriceOptionDto): Promise<PriceOption> {
    const existingOption = await this.priceOptionModel.findOne({
      where: {
        tour_id: createPriceOptionDto.tour_id,
        option_name: createPriceOptionDto.option_name,
      },
    });

    if (existingOption) {
      throw new ConflictException(`Tùy chọn giá '${createPriceOptionDto.option_name}' đã tồn tại cho tour này.`);
    }

    return this.priceOptionModel.create(createPriceOptionDto as PriceOption);
  }

  findAllByTour(tourId: number): Promise<PriceOption[]> {
    return this.priceOptionModel.findAll({
      where: { tour_id: tourId },
      order: [['price', 'ASC']], 
    });
  }

 async findOne(id: number): Promise<PriceOption> {
    const priceOption = await this.priceOptionModel.findByPk(id);
    if (!priceOption) {
      throw new NotFoundException(`Không tìm thấy bảng giá với ID ${id}`);
    }
    return priceOption;
  }


 async update(price_option_id: number, updatePriceOptionDto: UpdatePriceOptionDto) {
    const alreadyExists = await this.priceOptionModel.findByPk(price_option_id);
    if (!alreadyExists) {
      throw new BadRequestException("Không tìm thấy bảng giá này.");
    }

    const update = await this.priceOptionModel.update(updatePriceOptionDto, {
      where: {
        price_option_id,
      },
    });

    const message = update[0] > 0 
      ? "Bảng giá đã được cập nhật" 
      : "Bảng giá chưa được cập nhật";
    return message;
  }

 async remove(id: number) {
  const priceOption = await this.findOne(id);
  await priceOption.destroy();
  return { message: `Bảng giá '${priceOption.option_name}' đã được xóa.` };
  }
}
