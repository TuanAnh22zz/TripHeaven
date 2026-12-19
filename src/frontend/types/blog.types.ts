export type BlogStatus = 'Draft' | 'Published' | 'Pending';

export interface BlogPost {
  post_id: number;
  title: string;
  slug: string;
  content?: string;
  excerpt: string | null;
  thumbnail_url: string | null;
  view_count: number;
  published_at: string | null;
  created_at?: string;
  status?: BlogStatus;
  categories?: BlogCategory[];
  tags?: BlogTag[];
}

export interface BlogCategory {
  categories_id: number;
  name: string;
  slug: string;
  sortOrder: number;
}

export interface BlogTag {
  tag_id: number;
  name: string;
  slug: string;
}
