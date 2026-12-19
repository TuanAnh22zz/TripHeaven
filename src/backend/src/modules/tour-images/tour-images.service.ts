import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { TourImage } from 'src/models/TourModel/tour_image.model';
import { CreateTourImageDto } from './dto/create-tour-image.dto';
import { UpdateTourImageDto } from './dto/update-tour-image.dto';

@Injectable()
export class TourImagesService {
  constructor(
    @InjectModel(TourImage)
    private tourImageModel: typeof TourImage,
  ) {}

  create(createTourImageDto: CreateTourImageDto): Promise<TourImage> {
    return this.tourImageModel.create(createTourImageDto as any);
  }

  findAllByTour(tourId: number): Promise<TourImage[]> {
    return this.tourImageModel.findAll({
      where: { tour_id: tourId },
      order: [['display_order', 'ASC']], 
    });
  }

  async findOne(id: number): Promise<TourImage> {
    const tourImage = await this.tourImageModel.findByPk(id);
    if (!tourImage) {
      throw new NotFoundException(`TourImage with ID ${id} not found`);
    }
    return tourImage;
  }

  async update(id: number, updateTourImageDto: UpdateTourImageDto): Promise<TourImage> {
    const tourImage = await this.findOne(id);
    await tourImage.update(updateTourImageDto);
    return tourImage;
  }

  async remove(id: number): Promise<void> {
    const tourImage = await this.findOne(id);
    await tourImage.destroy();
  }
}