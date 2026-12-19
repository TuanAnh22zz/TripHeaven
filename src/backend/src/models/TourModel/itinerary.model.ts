import { AutoIncrement,Model, BelongsTo, Column, DataType, ForeignKey, PrimaryKey, Table } from "sequelize-typescript";
import { Tour } from "./tour.model";

@Table({
    tableName: "itineraries",
    timestamps: true

})
export class Itinerary extends Model<Itinerary>{
    @PrimaryKey
    @AutoIncrement
    @Column({
        type: DataType.INTEGER
    })
    itinerary_id: number;

    @Column({ 
        type: DataType.INTEGER, 
        allowNull: false 
    })
    day_number: number;

    @Column({ 
        type: DataType.STRING(255), 
        allowNull: false 
    })
    title: string; 

    @Column({ 
        type: DataType.TEXT, 
        allowNull: false 
    })
    description: string;

    @ForeignKey(() => Tour) 
    @Column({ type: DataType.INTEGER, allowNull: false })
    tour_id: number;

    @BelongsTo(() => Tour) 
    tour: Tour;
}
