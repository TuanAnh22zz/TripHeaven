import {Table,  Column, Model, DataType, PrimaryKey, AutoIncrement, BeforeValidate, BelongsToMany} from "sequelize-typescript";
import Helper from "src/utils/helpers";
import { Tour } from "./tour.model";
import { TourDestination } from "./tour_destination.model";
  
  @Table({
    tableName: "destinations",
    timestamps: false, 
  })
  export class Destination extends Model<Destination> {
    @PrimaryKey
    @AutoIncrement
    @Column({
      type: DataType.INTEGER,
    })
    destination_id: number;
  
    @Column({
      allowNull: false,
      unique: true,
      type: DataType.STRING(100),
    })
    name: string;
  
    @Column({
      allowNull: false,
      unique: true,
      type: DataType.STRING(100),
    })
    slug: string;

    @Column({
        allowNull: true,
        type: DataType.STRING
    })
    thumbnail_url: string | null;

      @Column({
        allowNull: true,
        type: DataType.TEXT
    })
    description: string | null;

    @BelongsToMany(() => Tour, () => TourDestination)
    tours: Tour[];

    @BeforeValidate 
    static makeSlug(newDestination: Destination){
      const name = newDestination.dataValues.name
      if(name){
         const slug = Helper.makeSlugFromString(name);
         console.log({name})
         newDestination.setDataValue('slug', slug)
      }
  
  }
}