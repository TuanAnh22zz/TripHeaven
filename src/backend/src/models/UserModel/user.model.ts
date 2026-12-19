import { type } from "os";
import { Column, DataType, HasMany, Table, Model, PrimaryKey, AutoIncrement, BeforeValidate } from "sequelize-typescript";
import {Blog} from '../../models/BlogModel/blog.model';
import { Booking } from "../BookingModel/booking.model";
import * as bcrypt from 'bcryptjs'

export enum UserRoles {
    Admin = "Admin",
    Customer = "Customer",
  
}

@Table({
    tableName: 'users',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
})


export class User extends Model<User> {
    @AutoIncrement
    @PrimaryKey
    @Column({
        primaryKey: true,
        type: DataType.INTEGER
    })
    declare user_id: number;

    @Column({
        allowNull: false,
        unique: true,
        type: DataType.STRING
    })
    declare username: string;

    @Column({
    allowNull: true,
    unique: true,
    type: DataType.STRING,
    })
    declare google_id: string | null;

    @Column({
        allowNull: false,
        unique: true,
        type: DataType.STRING
    })
    declare email: string;

    @Column({
        allowNull: true,
        type: DataType.STRING
    })
    declare password: string | null;

    @Column({
        allowNull: true,
        type: DataType.STRING
    })
    declare first_name: string;

    @Column({
        allowNull: true,
        type: DataType.STRING
    })
    declare last_name: string;

    @Column({
        allowNull: true,
        unique: true,
        type: DataType.STRING
    })
    declare phone: string;

    @Column({
        allowNull: true,
        type: DataType.DATE
    })
    declare date_of_birth: Date;

    @Column({
        allowNull: true,
        type: DataType.STRING
    })
    declare gender: string;


    @Column({
        allowNull: true,
        type: DataType.TEXT
    })
    declare address: string;

    @Column({
        allowNull: true,
        defaultValue: UserRoles.Customer,
        type: DataType.ENUM(...Object.values(UserRoles))
    })
    declare role: UserRoles;

    @Column({
        allowNull: true,
        type: DataType.STRING(255) 
    })
    declare avatar_url: string; 

    @HasMany(() => Booking, { as: 'bookings' }) 
    declare bookings: Booking[];


     comparePassword(password: string) {
       const passwordHashed = this.getDataValue('password');

        if (!passwordHashed) {
            return false;
        }

        return bcrypt.compareSync(password, passwordHashed);
    }

    getUserWithoutPassword() {
        const {password: pwd, ...rest} = this.get({plain: true});
        return rest;
    }

    @BeforeValidate
    static hashPassword(user: User) {
    if (!user.isNewRecord) return;

    const password = user.get('password');
    if (!password) return;

    user.setDataValue('password', bcrypt.hashSync(password, 10));
}
}
