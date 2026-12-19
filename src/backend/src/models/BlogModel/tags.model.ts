import { type } from "os";
import { Column, DataType, Table, Model, PrimaryKey, BelongsToMany } from "sequelize-typescript";
import { Blog } from './blog.model';
import { PostTags } from './blog_tags.model';

@Table({
   tableName: 'tags',
   timestamps: false,

})
export class Tags extends Model<Tags> {

    @PrimaryKey
    @Column({
      primaryKey: true,
      autoIncrement: true,
      type: DataType.INTEGER
    })
    tag_id: number; 

    @Column({
       allowNull: true,
       unique: true,
       type: DataType.STRING
    })
    name: string;

    @Column({
        allowNull: true,
        unique: true,
        type: DataType.STRING
     })
     slug: string;

     @BelongsToMany(() => Blog, () => PostTags, 'tag_id', 'post_id')
     blogs: Blog[];
}