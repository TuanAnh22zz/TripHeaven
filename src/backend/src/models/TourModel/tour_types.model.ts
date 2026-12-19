
import { Table, Column, Model, DataType, PrimaryKey, AutoIncrement, HasMany, BeforeValidate } from "sequelize-typescript";
import Helper from "src/utils/helpers";
import { Tour } from "./tour.model";

@Table({
  tableName: "tour_types",
  timestamps: false,
})
export class TourType extends Model<TourType> {
  @PrimaryKey
  @AutoIncrement
  @Column({ 
   allowNull: false,
    type: DataType.INTEGER 
  })
  tour_type_id: number;

  @Column({
    allowNull: false,
    unique: true,
    type: DataType.STRING(100),
  })
  name: string;

  @Column({
    allowNull: false,
    unique: true,
    type: DataType.STRING,
  })
  slug: string;
  
  @Column({
    allowNull: true,
    type: DataType.STRING,
  })
  thumbnail_url: string | null; 
  @Column({
    allowNull: true,
    type: DataType.TEXT
  })
  description: string | null;

  @HasMany(() => Tour)
  tours: Tour[];

  @BeforeValidate
  static makeSlug(newTourType: TourType){
    const name = newTourType.dataValues.name
    if(name){
       const slug = Helper.makeSlugFromString(name);
       console.log({name})
       newTourType.setDataValue('slug', slug)
    }

}
}