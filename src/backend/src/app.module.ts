import { AdminModule } from './modules/admin/admin.module';
import { Module } from '@nestjs/common';
import {SequelizeModule, SequelizeModuleOptions} from '@nestjs/sequelize'
import {ConfigModule, ConfigService} from '@nestjs/config'
import {sequelizeConfig} from './config/sequelize.config'
import { BlogModule } from './modules/blog/blog.module';
import { CategoriesModule } from './modules/categories/categories.module';
import { UserModule } from './modules/user/user.module';
import { AuthModule } from './modules/auth/auth.module';
import {JwtModule, JwtModuleOptions} from '@nestjs/jwt'
import { config } from 'process';
import { DestinationsModule } from './modules/destinations/destinations.module';
import { ToursModule } from './modules/tours/tours.module';
import { TourTypesModule } from './modules/tour-types/tour-types.module';
import { ItinerariesModule } from './modules/itineraries/itineraries.module';
import { PriceOptionsModule } from './modules/price-options/price-options.module';
import { TourImagesModule } from './modules/tour-images/tour-images.module';
import { BookingModule } from './modules/booking/booking.module';
import { TagsModule } from './modules/tags/tags.module';
import { AiModule } from './modules/ai/ai.module';
import { KnowledgeModule } from './modules/knowledge/knowledge.module';
import { ChatModule } from './modules/chat/chat.module';
import { AiTourModule } from './modules/ai-tours/ai-tour.module';


@Module({
  imports: [

    ConfigModule.forRoot({isGlobal: true,   envFilePath: 'src/.env', }),
    SequelizeModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configServices: ConfigService): SequelizeModuleOptions => {
        return sequelizeConfig(configServices);
      }
    }),
    JwtModule.registerAsync({global: true,
      inject: [ConfigService], 
      useFactory: (configService: ConfigService): JwtModuleOptions => {
        return {
          secret: configService.getOrThrow<string>('JWT_SECRET'),
          signOptions: {
            expiresIn: configService.getOrThrow<string>('JWT_EXPIRES_IN') as unknown as number,
          },
        }
      }
    }),

    BlogModule,
    CategoriesModule,
    TagsModule,
    AiModule,
    KnowledgeModule,
    ChatModule,
    AiTourModule,
    UserModule,
    AuthModule,
    DestinationsModule,
    ToursModule,
    TourTypesModule,
    ItinerariesModule,
    PriceOptionsModule,
    TourImagesModule,
    BookingModule,
    AdminModule,
    
    

   
  ]
})
export class AppModule {}
