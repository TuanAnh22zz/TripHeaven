import { Module } from '@nestjs/common';
import { SequelizeModule } from '@nestjs/sequelize';
import { Tags } from 'src/models/BlogModel/tags.model';
import { PostTags } from 'src/models/BlogModel/blog_tags.model';
import { TagsController } from './tags.controller';
import { TagsService } from './tags.service';

@Module({
  imports: [SequelizeModule.forFeature([Tags, PostTags])],
  controllers: [TagsController],
  providers: [TagsService],
})
export class TagsModule {}
