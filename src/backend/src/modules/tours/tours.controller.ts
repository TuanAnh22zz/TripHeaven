import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { Controller, UseGuards, Get, Post, Body, Patch, Param, Query, Delete, ParseIntPipe } from '@nestjs/common';
import { ToursService } from './tours.service';
import { CreateTourDto } from './dto/create-tour.dto';
import { UpdateTourDto } from './dto/update-tour.dto';

@Controller('tours')
export class ToursController {
  constructor(private readonly toursService: ToursService) {}

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('create')
  create(@Body() createTourDto: CreateTourDto) {
    return this.toursService.create(createTourDto);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post(':id/destinations')
    async updateTourDestinations( @Param('id', ParseIntPipe) tourId: number, @Body('destination_ids') destinationIds: number[] = [],) {
      return this.toursService.updateTourDestinations(tourId, destinationIds);
    }

  @Get('all')
  findAll(@Query('includePrices') includePrices?: string) {
    return this.toursService.findAll(includePrices === 'true');
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.toursService.findOne(+id);
  }

  
  @Get('destination/slug/:slug')
  async getByDestinationSlug(@Param('slug') slug: string) {
    return this.toursService.findByDestinationSlug(slug);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('update/:id')
  update(@Param('id') id: string, @Body() updateTourDto: UpdateTourDto) {
    return this.toursService.update(+id, updateTourDto);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.toursService.remove(+id);
  }
}
