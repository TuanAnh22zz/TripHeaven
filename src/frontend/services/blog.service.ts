import api from './api';
import { adminApi } from '../admin/services/admin-api';
import { API_Response } from 'src/backend/src/common/interfaces';
import { BlogCategory, BlogPost, BlogTag } from '../types/blog.types';

export type CreateBlogPayload = {
  title: string;
  slug: string;
  content: string;
  excerpt?: string;
  thumbnail_url?: string;
  status?: 'Draft' | 'Published' | 'Pending';
  category_ids?: number[];
  tag_ids?: number[];
};

export type SaveCategoryPayload = {
  name: string;
  sortOrder?: number;
};

export type SaveTagPayload = {
  name: string;
};

const getPublishedBlogs = async (): Promise<BlogPost[]> => {
  const response = await api.get<API_Response<BlogPost[]>>('/blog');
  return response.data.data ?? [];
};

const getAllBlogs = async (): Promise<BlogPost[]> => {
  const response = await adminApi.get<API_Response<BlogPost[]>>('/blog/manage/all');
  return response.data.data ?? [];
};

const createBlog = async (data: CreateBlogPayload): Promise<BlogPost> => {
  const response = await adminApi.post<API_Response<BlogPost>>('/blog', data);

  if (!response.data.data) {
    throw new Error('API không trả về bài viết vừa tạo.');
  }

  return response.data.data;
};

const getBlogById = async (id: number | string): Promise<BlogPost> => {
  const response = await adminApi.get<API_Response<BlogPost>>(`/blog/manage/${id}`);
  if (!response.data.data) {
    throw new Error('Không tìm thấy bài viết.');
  }
  return response.data.data;
};

const getPublishedBlogById = async (id: number | string): Promise<BlogPost> => {
  const response = await api.get<API_Response<BlogPost>>(`/blog/${id}`);
  if (!response.data.data) {
    throw new Error('Không tìm thấy bài viết đã xuất bản.');
  }
  return response.data.data;
};

const updateBlog = async (
  id: number | string,
  data: Partial<CreateBlogPayload>,
): Promise<BlogPost> => {
  const response = await adminApi.patch<API_Response<BlogPost>>(`/blog/${id}`, data);
  if (!response.data.data) {
    throw new Error('API không trả về bài viết đã cập nhật.');
  }
  return response.data.data;
};

const deleteBlog = async (id: number | string): Promise<void> => {
  await adminApi.delete<API_Response<null>>(`/blog/${id}`);
};

const getCategories = async (): Promise<BlogCategory[]> => {
  const response = await adminApi.get<API_Response<BlogCategory[]>>('/categories/all');
  return response.data.data ?? [];
};

const getTags = async (): Promise<BlogTag []> => {
  const response = await adminApi.get<API_Response<BlogTag[]>>('/tags/all');
  return response.data.data ?? [];
};

const createCategory = async (data: SaveCategoryPayload): Promise<BlogCategory> => {
  const response = await adminApi.post<API_Response<BlogCategory>>('/categories/create', data);
  if (!response.data.data) throw new Error('API không trả về danh mục vừa tạo.');
  return response.data.data;
};

const updateCategory = async (
  id: number,
  data: Partial<SaveCategoryPayload>,
): Promise<BlogCategory> => {
  const response = await adminApi.patch<API_Response<BlogCategory>>(`/categories/update/${id}`, data);
  if (!response.data.data) throw new Error('API không trả về danh mục đã cập nhật.');
  return response.data.data;
};

const deleteCategory = async (id: number): Promise<void> => {
  await adminApi.delete<API_Response<null>>(`/categories/${id}`);
};

const createTag = async (data: SaveTagPayload): Promise<BlogTag> => {
  const response = await adminApi.post<API_Response<BlogTag>>('/tags', data);
  if (!response.data.data) throw new Error('API không trả về tag vừa tạo.');
  return response.data.data;
};

const updateTag = async (id: number, data: Partial<SaveTagPayload>): Promise<BlogTag> => {
  const response = await adminApi.patch<API_Response<BlogTag>>(`/tags/${id}`, data);
  if (!response.data.data) throw new Error('API không trả về tag đã cập nhật.');
  return response.data.data;
};

const deleteTag = async (id: number): Promise<void> => {
  await adminApi.delete<API_Response<null>>(`/tags/${id}`);
};

const blogService = {
  getPublishedBlogs,
  createBlog,
  getAllBlogs,
  getBlogById,
  getPublishedBlogById,
  updateBlog,
  deleteBlog,
  getTags,
  getCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  createTag,
  updateTag,
  deleteTag,
};

export default blogService;
