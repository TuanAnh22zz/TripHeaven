import {Table,  Column, Model, DataType, PrimaryKey, AutoIncrement, ForeignKey, BelongsTo, BelongsToMany, HasMany, HasOne, BeforeValidate } from "sequelize-typescript";
import Helper from "src/utils/helpers";
import { Booking } from "../BookingModel/booking.model";
import { Destination } from "./destination.model";
import { Itinerary } from "./itinerary.model";
import { PriceOption } from "./price.model.";
import { TourDestination } from "./tour_destination.model";
import { TourImage } from "./tour_image.model";
import { TourType } from "./tour_types.model";
import { TourDiscount } from "./tour_discount.model";
export enum TourStatus {
    Active = "active",
    Inactive = "inactive",
  }
  @Table({
    tableName: "tours",
    timestamps: true,
    createdAt: "created_at",
    updatedAt: "updated_at",
  })
  export class Tour extends Model<Tour> {
    @PrimaryKey
    @AutoIncrement
    @Column({
      type: DataType.INTEGER,
    })
    declare tour_id: number;
  
    @Column({
      allowNull: false,
      type: DataType.STRING(255),
    })
    declare name: string;
  
    @Column({
      allowNull: false,
      unique: true,
      type: DataType.STRING(255),
    })
    declare slug: string;

    @Column({
      allowNull: false, 
      type: DataType.INTEGER,
    })
    declare duration_days: number;

    @Column({
        allowNull: true,
        type: DataType.STRING(255),
      })
      declare accommodation: string;

      @Column({
        allowNull: true,
        type: DataType.STRING(100),
      })
      declare best_season: string;
    
  
    @Column({
      allowNull: true,
      type: DataType.STRING(255),
    })
    declare journey: string;

    @Column({
      allowNull: true,
      type: DataType.STRING(255),
    })
    declare meal: string;

  
    @Column({
      allowNull: true,
      type: DataType.TEXT,
    })
    declare description: string;
  
    @Column({
      allowNull: true,
      type: DataType.STRING(255),
    })
    declare main_image_url: string;
   
    @Column({
      allowNull: false,
      type: DataType.ENUM(...Object.values(TourStatus)),
      defaultValue: TourStatus.Active,
    })
    declare status: TourStatus;
  
    @Column({
      allowNull: false,
      type: DataType.DATE,
      defaultValue: DataType.NOW,
    })
    declare created_at: Date;
  
    @Column({
      allowNull: true,
      type: DataType.DATE,
    })
    declare updated_at: Date;

    @ForeignKey(() => TourType)
    @Column({
        allowNull: false,
        type: DataType.INTEGER,
    })
    declare tour_type_id: number;

    @BelongsTo(() => TourType)
    declare tourType: TourType;


    @BelongsToMany(() => Destination, () => TourDestination)
    declare destinations: Destination[];


    @HasMany(() => TourImage)
    declare images: TourImage[];


    @HasMany(() => Itinerary) 
    declare itineraries: Itinerary[];

    @HasMany(() => PriceOption) 
    declare price_options: PriceOption[];

    @HasMany(() => Booking)
    declare bookings: Booking[];

    @HasOne(() => TourDiscount, { as: 'discount' })
    declare discount: TourDiscount;

    
    @BeforeValidate 
    static makeSlug(newTour: Destination){
      const name = newTour.dataValues.name
      if(name){
         const slug = Helper.makeSlugFromString(name);
         console.log({name})
         newTour.setDataValue('slug', slug)
      }
  
  }
  }
