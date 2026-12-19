

// src/models/PriceOptionModel/price-option.model.ts

import { Table, Column, Model, DataType, PrimaryKey, AutoIncrement, ForeignKey, BelongsTo } from "sequelize-typescript";
import { Tour } from "../TourModel/tour.model";

@Table({
  tableName: "price_options",
  timestamps: false,
})
export class PriceOption extends Model<PriceOption> {
  @PrimaryKey
  @AutoIncrement
  @Column({ 
    
    type: DataType.INTEGER 
  })
  price_option_id: number;

  
  @Column({ type: DataType.STRING(100), allowNull: false })
  option_name: string; 

  @Column({ type: DataType.DECIMAL(12, 2), allowNull: false })
  price: number;

  @BelongsTo(() => Tour) 
  tour: Tour;
  @ForeignKey(() => Tour) 
  @Column({ type: DataType.INTEGER, allowNull: false })
  tour_id: number;

}
