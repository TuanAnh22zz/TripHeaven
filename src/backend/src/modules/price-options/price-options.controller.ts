import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { Controller, UseGuards, Get, Post, Body, Patch, Param, Delete, Query, ParseIntPipe } from '@nestjs/common';
import { PriceOptionsService } from './price-options.service';
import { CreatePriceOptionDto } from './dto/create-price-option.dto';
import { UpdatePriceOptionDto } from './dto/update-price-option.dto';

@Controller('price-options')
export class PriceOptionsController {
  constructor(private readonly priceOptionsService: PriceOptionsService) {}

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('create')
  create(@Body() createPriceOptionDto: CreatePriceOptionDto) {
    return this.priceOptionsService.create(createPriceOptionDto);
  
  }

  @Get('all')
    findAll(@Query('tourId', ParseIntPipe) tourId: number) {
      if (tourId) {
        return this.priceOptionsService.findAllByTour(tourId);
      }
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.priceOptionsService.findOne(+id);
  }
  @Get('tour/:tourId')
  async findByTour(@Param('tourId', ParseIntPipe) tourId: number) {
    const options = await this.priceOptionsService.findAllByTour(tourId);
    return {
      success: true,
      data: options,
    };
  }
  

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('update/:id')
  update(@Param('id') id: string, @Body() updatePriceOptionDto: UpdatePriceOptionDto) {
    return this.priceOptionsService.update(+id, updatePriceOptionDto);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.priceOptionsService.remove(+id);
  }
}
