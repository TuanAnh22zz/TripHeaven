import { Injectable, NotFoundException } from '@nestjs/common';
import { CreateBlogDto } from './dto/create-blog.dto';
import { UpdateBlogDto } from './dto/update-blog.dto';
import { InjectModel } from '@nestjs/sequelize';
import { Blog, BlogStatus } from 'src/models/BlogModel/blog.model';
import { Categories } from 'src/models/BlogModel/categories.model';
import { Tags } from 'src/models/BlogModel/tags.model';
@Injectable()
export class BlogService {
  constructor(
    @InjectModel(Blog)
    private readonly blogModel: typeof Blog,
  ) {}

  async create(createBlogDto: CreateBlogDto) {
  const {
    category_ids = [],
    tag_ids = [],
    ...blogData
  } = createBlogDto;

  const status = blogData.status ?? BlogStatus.Draft;

  const blog = await this.blogModel.create({
    ...blogData,
    status,
    published_at: status === BlogStatus.Published ? new Date() : null,
  } as any);

  await blog.setCategories(category_ids);
  await blog.setTags(tag_ids);

  return blog;
}

 
  
  findAll() {
   return this.blogModel.findAll({
    where: { status: BlogStatus.Published },
    attributes: [
      'post_id',
      'title',
      'slug',
      'excerpt',
      'thumbnail_url',
      'view_count',
      'published_at',
    ],
    include: [
      {
        model: Categories,
        attributes: ['categories_id', 'name', 'slug'],
        through: { attributes: [] },
      },
      {
        model: Tags,
        attributes: ['tag_id', 'name', 'slug'],
        through: { attributes: [] },
      },
    ],
    order: [['published_at', 'DESC']],
  });
  }

  findAllForAdmin() {
  return this.blogModel.findAll({
    attributes: [
      'post_id',
      'title',
      'slug',
      'excerpt',
      'thumbnail_url',
      'status',
      'view_count',
      'published_at',
      'created_at',
    ],
    include: [
      {
        model: Categories,
        attributes: ['categories_id', 'name', 'slug'],
        through: { attributes: [] },
      },
      {
        model: Tags,
        attributes: ['tag_id', 'name', 'slug'],
        through: { attributes: [] },
      },
    ],
    order: [['post_id', 'DESC']],
  });
}

  async findOne(id: number) {
    const blog = await this.blogModel.findByPk(id, {
      include: [
        {
          model: Categories,
          attributes: ['categories_id', 'name', 'slug'],
          through: { attributes: [] },
        },
        {
          model: Tags,
          attributes: ['tag_id', 'name', 'slug'],
          through: { attributes: [] },
        },
      ],
    });
    if (!blog) {
      throw new NotFoundException('Không tìm thấy bài viết.');
    }
    return blog;
  }

  async findPublishedOne(id: number) {
    const blog = await this.blogModel.findOne({
      where: { post_id: id, status: BlogStatus.Published },
      include: [
        {
          model: Categories,
          attributes: ['categories_id', 'name', 'slug'],
          through: { attributes: [] },
        },
        {
          model: Tags,
          attributes: ['tag_id', 'name', 'slug'],
          through: { attributes: [] },
        },
      ],
    });
    if (!blog) {
      throw new NotFoundException('Không tìm thấy bài viết đã xuất bản.');
    }
    return blog;
  }

  async update(id: number, updateBlogDto: UpdateBlogDto) {
  const blog = await this.findOne(id);
  const { category_ids, tag_ids, ...blogData } = updateBlogDto;

  const nextStatus = blogData.status ?? blog.status;
  const publishedAt =
    nextStatus !== BlogStatus.Published
      ? null
      : blog.status === BlogStatus.Published
        ? blog.published_at ?? new Date()
        : new Date();

  await blog.update({
    ...blogData,
    status: nextStatus,
    published_at: publishedAt,
  } as any);

  if (category_ids !== undefined) {
    await blog.setCategories(category_ids);
  }

  if (tag_ids !== undefined) {
    await blog.setTags(tag_ids);
  }

  return this.findOne(id);
}

  async remove(id: number) {
    const blog = await this.findOne(id);
    await blog.destroy();
    return { message: 'Xóa bài viết thành công.' };
  }
}
