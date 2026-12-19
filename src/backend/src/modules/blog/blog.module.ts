import { Module } from '@nestjs/common';
import { BlogService } from './blog.service';
import { BlogController } from './blog.controller';
import { SequelizeModule } from '@nestjs/sequelize';
import { Blog } from 'src/models/BlogModel/blog.model';
import { AuthModule } from '../auth/auth.module';


@Module({
    imports: [SequelizeModule.forFeature([Blog]), AuthModule],
    controllers: [BlogController],
    providers: [BlogService],
})
export class BlogModule {}
