import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import type { Transaction } from 'sequelize';
import { Destination } from 'src/models/TourModel/destination.model';
import { Itinerary } from 'src/models/TourModel/itinerary.model';
import { PriceOption } from 'src/models/TourModel/price.model.';
import { Tour } from 'src/models/TourModel/tour.model';
import { TourImage } from 'src/models/TourModel/tour_image.model';
import { TourType } from 'src/models/TourModel/tour_types.model';
import { TourDiscount } from 'src/models/TourModel/tour_discount.model';
import Helper from 'src/utils/helpers';
import { CreateTourDto } from './dto/create-tour.dto';
import { UpdateTourDto } from './dto/update-tour.dto';

@Injectable()
export class ToursService {
  constructor(
  @InjectModel(Tour) private readonly tourModel: typeof Tour,
  @InjectModel(Destination) private readonly destinationModel: typeof Destination,
  @InjectModel(TourDiscount) private readonly tourDiscountModel: typeof TourDiscount,
  ) {}



  async create(createTourDto: CreateTourDto) {
    const alreadyExists = await this.tourModel.findOne({
      where: {
        slug: Helper.makeSlugFromString(createTourDto.name)
      }
    })
    if(alreadyExists){
      throw new BadRequestException("Tour đã tồn tại.")
    }

    const { discount_percent = 0, destination_ids, ...tourData } = createTourDto;
    const tourId = await this.tourModel.sequelize!.transaction(async (transaction) => {
      const tour = await this.tourModel.create(tourData as any, { transaction });
      await this.saveTourDiscount(tour.tour_id, discount_percent, transaction);
      if (destination_ids) await this.setTourDestinations(tour, destination_ids, transaction);
      return tour.tour_id;
    });
    return this.findOne(tourId);
  }

  async findAll(includePrices = false) {

    const tours = await this.tourModel.findAll({
      include: [
        Destination, TourType, { model: TourDiscount, as: 'discount', required: false },
        ...(includePrices ? [{ model: PriceOption, as: 'price_options', separate: true }] : []),
      ],
    });
    return tours.map((tour) => this.addDiscountPercent(tour));
   
  }

  async findOne(id: number) {
    const tour = await this.tourModel.findByPk(id, {
      include: [
        Destination,
        TourType,
        { model: TourImage, as: 'images' },
        { model: PriceOption, as: 'price_options' },
        Itinerary, 
        { model: TourDiscount, as: 'discount', required: false },
      ],
    });
  
    if (!tour) {
      throw new NotFoundException(`Tour with ID ${id} not found`);
    }
    return this.addDiscountPercent(tour);
  }

  async findByDestinationSlug(slug: string): Promise<Record<string, any>[]> {
    const destination = await this.destinationModel.findOne({
      where: { slug },
      attributes: ['destination_id'],
      include: [{
        model: Tour,
        attributes: ['tour_id'],
        where: { status: 'active' },
        required: false,
        through: { attributes: [] },
      }],
    });
    const tourIds = (destination?.getDataValue('tours') ?? [])
      .map((tour) => tour.tour_id);
    if (!tourIds.length) return [];

    return this.tourModel.findAll({
      where: { tour_id: tourIds, status: 'active' },
      include: [
        Destination,
        TourType,
        { model: PriceOption, as: 'price_options', separate: true },
        { model: TourImage, as: 'images', separate: true, order: [['display_order', 'ASC'], ['image_id', 'ASC']] },
        { model: TourDiscount, as: 'discount', required: false },
       
      ],
      order: [['created_at', 'DESC'], ['tour_id', 'DESC']],
    }).then((tours) => tours.map((tour) => this.addDiscountPercent(tour)));
  }

  async update(tour_id: number, updateTourDto: UpdateTourDto) {
    const { discount_percent, destination_ids, ...tourFields } = updateTourDto;
    return this.tourModel.sequelize!.transaction(async (transaction) => {
      const tour = await this.tourModel.findByPk(tour_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!tour) throw new BadRequestException('Không tìm thấy tour.');

      if (Object.keys(tourFields).length) {
        await this.tourModel.update(tourFields, { where: { tour_id }, transaction });
      }
      if (discount_percent !== undefined) await this.saveTourDiscount(tour_id, discount_percent, transaction);
      if (destination_ids) await this.setTourDestinations(tour, destination_ids, transaction);
      return Object.keys(updateTourDto).length ? 'Tour đã được cập nhật' : 'Tour chưa được cập nhật';
    });
  }

  private async saveTourDiscount(tour_id: number, discount_percent: number, transaction: Transaction) {
    const value = Number(discount_percent);
    const existing = await this.tourDiscountModel.findOne({ where: { tour_id }, transaction });
    if (existing) return existing.update({ discount_percent: value, is_active: value > 0 }, { transaction });
    return this.tourDiscountModel.create({ tour_id, discount_percent: value, is_active: value > 0 } as any, { transaction });
  }

  private addDiscountPercent(tour: Tour): Record<string, any> {
    const result = tour.toJSON() as Tour & { discount?: TourDiscount | null };
    return {
      ...result,
      discount_percent: result.discount?.is_active
        ? Number(result.discount.discount_percent)
        : 0,
    };
  }

  async remove(id: number) {
    const tour = await this.tourModel.findByPk(id);
    if (!tour) {
      throw new NotFoundException(`Tour with ID ${id} not found`);
    }
    await tour.destroy();
    return { message: `Tour with ID #${id} has been deleted successfully.` };  
  }


  async updateTourDestinations(tourId: number, destinationIds: number[]) {
    return this.tourModel.sequelize!.transaction(async (transaction) => {
      const tour = await this.tourModel.findByPk(tourId, { transaction, lock: transaction.LOCK.UPDATE });
      if (!tour) throw new NotFoundException(`Tour với ID ${tourId} không tồn tại`);
      const destinations = await this.setTourDestinations(tour, destinationIds || [], transaction);
      if (destinations.length === 0) return { success: true, message: 'Đã xóa tất cả điểm đến của tour' };

      return {
        success: true,
        message: 'Cập nhật điểm đến thành công',
        data: {
          tour_id: tourId,
          destination_count: destinations.length,
          destinations: destinations.map((destination) => ({ id: destination.destination_id, name: destination.name })),
        },
      };
    });
  }

  private async setTourDestinations(tour: Tour, destinationIds: number[], transaction: Transaction) {
    const destinations = destinationIds.length
      ? await this.destinationModel.findAll({ where: { destination_id: destinationIds }, transaction })
      : [];
    if (destinations.length !== destinationIds.length) throw new BadRequestException('Một số điểm đến không hợp lệ');
    await tour.$set('destinations', destinations, { transaction });
    return destinations;
  }
}
