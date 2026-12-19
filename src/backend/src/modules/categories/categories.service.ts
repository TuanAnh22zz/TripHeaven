import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/sequelize';
import { Op } from 'sequelize';
import { Categories } from 'src/models/BlogModel/categories.model';
import { PostCategories } from 'src/models/BlogModel/blog_categories.model';
import { Helper } from 'src/utils/helpers';
import { CreateCategoryDto } from './dto/create-category.dto';
import { UpdateCategoryDto } from './dto/update-category.dto';

@Injectable()
export class CategoriesService {

  constructor(
    @InjectModel(Categories) private readonly categoriesModel: typeof Categories,
    @InjectModel(PostCategories) private readonly postCategoriesModel: typeof PostCategories,
  ) {}

  async create(createCategoryDto: CreateCategoryDto) {
    const slug = Helper.makeSlugFromString(createCategoryDto.name);
    const alreadyExists = await this.categoriesModel.findOne({
      where: { [Op.or]: [{ name: createCategoryDto.name }, { slug }] },
    });
    if (alreadyExists) {
      throw new BadRequestException('Danh mục đã tồn tại.');
    }

    const lastCategory = await this.categoriesModel.findOne({
      attributes: ['sortOrder'],
      order: [['sortOrder', 'DESC']],
    });
    const sortOrder = createCategoryDto.sortOrder ?? Number(lastCategory?.sortOrder ?? 0) + 1;

    return this.categoriesModel.create({
      name: createCategoryDto.name,
      slug,
      sortOrder,
    } as any);

  }

  async findAll() {
      return await this.categoriesModel.findAll({
        order: [['sortOrder','ASC']]
      });
  }

  async findOne(id: number) {
    const category = await this.categoriesModel.findByPk(id);
    if (!category) throw new NotFoundException('Không tìm thấy danh mục.');
    return category;
  }

 async update(categories_id: number, updateCategoryDto: UpdateCategoryDto) {
    const category = await this.findOne(categories_id);
    const name = updateCategoryDto.name ?? category.name;
    const slug = Helper.makeSlugFromString(name);
    const duplicate = await this.categoriesModel.findOne({
      where: {
        slug,
        categories_id: { [Op.ne]: categories_id },
      },
    });
    if (duplicate) throw new BadRequestException('Danh mục đã tồn tại.');

    const sortOrder = updateCategoryDto.sortOrder ?? category.sortOrder;
    const duplicateOrder = await this.categoriesModel.findOne({
      where: {
        sortOrder,
        categories_id: { [Op.ne]: categories_id },
      },
    });
    if (duplicateOrder) throw new BadRequestException('Thứ tự danh mục đã được sử dụng.');

    await category.update({ ...updateCategoryDto, name, slug, sortOrder });
    return category;
  }

  async remove(id: number) {
    const category = await this.findOne(id);
    await this.postCategoriesModel.destroy({ where: { category_id: id } });
    await category.destroy();
    return { message: 'Xóa danh mục thành công.' };
  }
}
