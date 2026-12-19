import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { Controller, UseGuards, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { ItinerariesService } from './itineraries.service';
import { CreateItineraryDto } from './dto/create-itinerary.dto';
import { UpdateItineraryDto } from './dto/update-itinerary.dto';

@Controller('itineraries')
export class ItinerariesController {
  constructor(private readonly itinerariesService: ItinerariesService) {}

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('create')
  async create(@Body() createItineraryDto: CreateItineraryDto) {
    return await this.itinerariesService.create(createItineraryDto);
  }

  @Get('all')
  findAll() {
    return this.itinerariesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.itinerariesService.findOne(+id);
  }

  @Get('tour/:tourId')
  async findByTour(@Param('tourId') tourId: string) {
    const itineraries = await this.itinerariesService.findAllByTour(+tourId);
    return {
      success: true,
      data: itineraries,
    };
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('update/:id')
  update(@Param('id') id: string, @Body() updateItineraryDto: UpdateItineraryDto) {
    return this.itinerariesService.update(+id, updateItineraryDto);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.itinerariesService.remove(+id);
  }
}