import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Tags } from 'src/models/BlogModel/tags.model';
import { PostTags } from 'src/models/BlogModel/blog_tags.model';
import { Helper } from 'src/utils/helpers';
import { CreateTagDto } from './dto/create-tag.dto';
import { UpdateTagDto } from './dto/update-tag.dto';

@Injectable()
export class TagsService {
  constructor(
    @InjectModel(Tags)
    private readonly tagsModel: typeof Tags,
    @InjectModel(PostTags)
    private readonly postTagsModel: typeof PostTags,
  ) {}

  findAll() {
    return this.tagsModel.findAll({
      attributes: ['tag_id', 'name', 'slug'],
      order: [['name', 'ASC']],
    });
  }

  async create(dto: CreateTagDto) {
    const slug = Helper.makeSlugFromString(dto.name);
    const duplicate = await this.tagsModel.findOne({
      where: { [Op.or]: [{ name: dto.name }, { slug }] },
    });
    if (duplicate) throw new BadRequestException('Tag đã tồn tại.');

    return this.tagsModel.create({ name: dto.name, slug } as any);
  }

  async update(id: number, dto: UpdateTagDto) {
    const tag = await this.tagsModel.findByPk(id);
    if (!tag) throw new NotFoundException('Không tìm thấy tag.');

    const name = dto.name ?? tag.name;
    const slug = Helper.makeSlugFromString(name);
    const duplicate = await this.tagsModel.findOne({
      where: { slug, tag_id: { [Op.ne]: id } },
    });
    if (duplicate) throw new BadRequestException('Tag đã tồn tại.');

    await tag.update({ name, slug });
    return tag;
  }

  async remove(id: number) {
    const tag = await this.tagsModel.findByPk(id);
    if (!tag) throw new NotFoundException('Không tìm thấy tag.');

    await this.postTagsModel.destroy({ where: { tag_id: id } });
    await tag.destroy();
    return { message: 'Xóa tag thành công.' };
  }
}
