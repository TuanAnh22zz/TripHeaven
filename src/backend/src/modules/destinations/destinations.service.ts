import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Destination } from 'src/models/TourModel/destination.model';
import Helper from 'src/utils/helpers';
import { CreateDestinationDto } from './dto/create-destination.dto';
import { UpdateDestinationDto } from './dto/update-destination.dto';

@Injectable()
export class DestinationsService {
  constructor(
    @InjectModel(Destination)
    private readonly destinationModel: typeof Destination
  ) {}

  async create(createDestinationDto: CreateDestinationDto){
    const alreadyExists = await this.destinationModel.findOne({
      where: {
        slug: Helper.makeSlugFromString(createDestinationDto.name)
      }
    })
    if(alreadyExists){
      throw new BadRequestException("Địa điểm đã tồn tại")
    }
    const newDestination = await this.destinationModel.create(createDestinationDto as any)
    return newDestination;
  }

  async findAll(){
    return await this.destinationModel.findAll();
  }

  async findOne(id: number){
    const destination = await this.destinationModel.findByPk(id);
    if (!destination) {
      throw new NotFoundException(`Destination with ID ${id} not found`);
    }
    return destination;
  }

  async update(destination_id: number, updateDestinationDto: UpdateDestinationDto){
    const alreadyExists = await this.destinationModel.findByPk(destination_id)
    if(!alreadyExists){
      throw new BadRequestException("Không tìm thấy danh mục.")
    }

    const update = await this.destinationModel.update(updateDestinationDto,{
      where: {
        destination_id
      }
    })

    const message = update[0] > 0 
      ? "Địa điểm đã được cập nhật" 
      : "Địa điểm chưa được cập nhật"
    return message
  }

 async remove(id: number) {
    const destination = await this.findOne(id);
    await destination.destroy();
    return { message: `Tour type with ID #${id} has been deleted successfully.` }; 
  }
  

 
}