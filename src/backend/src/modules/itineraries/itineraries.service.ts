import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Itinerary } from 'src/models/TourModel/itinerary.model';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';

@Injectable()
export class ItinerariesService {

  constructor(
    @InjectModel(Itinerary)
    private readonly itineraryModel: typeof Itinerary
  ) {}
  async create(createItineraryDto: CreateItineraryDto) {
    const alreadyExists = await this.itineraryModel.findOne({
      where: {
        tour_id: createItineraryDto.tour_id,
        day_number: createItineraryDto.day_number,
      },
    });

    if (alreadyExists) {
      throw new BadRequestException(`Ngày thứ ${createItineraryDto.day_number} đã tồn tại trong lịch trình của tour này.`);
    }
    const newItinerary = await this.itineraryModel.create(createItineraryDto as any);
    return newItinerary;
  }

  async findAll() {
    return await this.itineraryModel.findAll();
  }

  async findAllByTour(tourId: number) {
    return await this.itineraryModel.findAll({
        where: { tour_id: tourId },
        order: [['day_number', 'ASC']], 
    });
  }

  async findOne(id: number) {
    const itinerary = await this.itineraryModel.findByPk(id);
    if (!itinerary) {
      throw new NotFoundException(`Không tìm thấy lịch trình với ID ${id}`);
    }
    return itinerary;
  }

  async update(itinerary_id: number, updateItineraryDto: UpdateItineraryDto) {
    const alreadyExists = await this.itineraryModel.findByPk(itinerary_id);
    if (!alreadyExists) {
      throw new BadRequestException("Không tìm thấy lịch trình này.");
    }

    const update = await this.itineraryModel.update(updateItineraryDto, {
      where: {
        itinerary_id,
      },
    });

    const message = update[0] > 0 
      ? "Lịch trình đã được cập nhật" 
      : "Lịch trình chưa được cập nhật";
    return message;
        
  }

  async remove(id: number) {
    const itinerary = await this.findOne(id); 
    await itinerary.destroy();
    return { message: `Lịch trình với ID #${id} đã được xóa thành công.` };
  
  }

}
