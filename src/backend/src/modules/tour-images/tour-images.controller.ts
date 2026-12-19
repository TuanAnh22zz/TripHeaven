import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { Controller, UseGuards, Get, Post, Body, Patch, Param, Delete, Query, ParseIntPipe } from '@nestjs/common';
import { TourImagesService } from './tour-images.service';
import { CreateTourImageDto } from './dto/create-tour-image.dto';
import { UpdateTourImageDto } from './dto/update-tour-image.dto';

@Controller('tour-images')
export class TourImagesController {
  constructor(private readonly tourImagesService: TourImagesService) {}

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('create')
  create(@Body() createTourImageDto: CreateTourImageDto) {
    return this.tourImagesService.create(createTourImageDto);
  }

  @Get('all')
  findAll(@Query('tourId', ParseIntPipe) tourId: number) {
    return this.tourImagesService.findAllByTour(tourId);
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.tourImagesService.findOne(id);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('update/:id')
  update(@Param('id', ParseIntPipe) id: number, @Body() updateTourImageDto: UpdateTourImageDto) {
    return this.tourImagesService.update(id, updateTourImageDto);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id', ParseIntPipe) id: number) {
    return this.tourImagesService.remove(id);
  }
}