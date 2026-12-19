import { AdminGuard } from '../auth/guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt.guard';
import { Controller, UseGuards, Get, Post, Body, Patch, Param, Delete } from '@nestjs/common';
import { TourTypesService } from './tour-types.service';
import { CreateTourTypeDto } from './dto/create-tour-type.dto';
import { UpdateTourTypeDto } from './dto/update-tour-type.dto';

@Controller('tour-types')
export class TourTypesController {
  constructor(private readonly tourTypesService: TourTypesService) {}

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Post('create')
  create(@Body() createTourTypeDto: CreateTourTypeDto) {
    return this.tourTypesService.create(createTourTypeDto);
  }

  @Get('all')
  findAll() {
    return this.tourTypesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.tourTypesService.findOne(+id);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Patch('update/:id')
  update(@Param('id') id: string, @Body() updateTourTypeDto: UpdateTourTypeDto) {
    return this.tourTypesService.update(+id, updateTourTypeDto);
  }

  @UseGuards(JwtAuthGuard, AdminGuard)
  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.tourTypesService.remove(+id);
  }
}
