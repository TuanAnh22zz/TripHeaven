import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { TourType } from 'src/models/TourModel/tour_types.model';
import Helper from 'src/utils/helpers';
import { CreateTourTypeDto } from './dto/create-tour-type.dto';
import { UpdateTourTypeDto } from './dto/update-tour-type.dto';

@Injectable()
export class TourTypesService {

  constructor(@InjectModel (TourType) private readonly tourTypeModel: typeof TourType
  ) {}
  async create(createTourTypeDto: CreateTourTypeDto) {
    const alreadyExists = await this.tourTypeModel.findOne({
      where: {
        slug: Helper.makeSlugFromString(createTourTypeDto.name)
      }
    })
    if(alreadyExists){
      throw new BadRequestException("Loại tour đã tồn tại")
    }  

    const newTourType = await this.tourTypeModel.create(createTourTypeDto as any)
    return newTourType;
  }

  async findAll() {
    return await this.tourTypeModel.findAll();
  }

  async findOne(id: number) {
    const tourType = await this.tourTypeModel.findByPk(id);
    if (!tourType) {
      throw new NotFoundException(`Tour type with ID ${id} not found`);
    }
    return tourType;
  }

  async update(tour_type_id: number, updateTourTypeDto: UpdateTourTypeDto) {
    const alreadyExists = await this.tourTypeModel.findByPk(tour_type_id)
    if(!alreadyExists){
      throw new BadRequestException("Không tìm thấy loại tour.")
    }

    const update = await this.tourTypeModel.update(updateTourTypeDto,{
      where: {
        tour_type_id
      }
    })

    const message = update[0] > 0 
      ? "Loại tour đã được cập nhật" 
      : "Loại tour chưa được cập nhật"
    return message
  }

 async remove(id: number) {
    const tour_type = await this.findOne(id);
    await tour_type.destroy();
    return { message: `Tour type with ID #${id} has been deleted successfully.` }; 
   }
  
}
