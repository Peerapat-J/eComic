export type ContentStatus = 'draft' | 'published';

export type SeriesRow = {
  id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_image_path: string | null;
  display_order: number;
  status: ContentStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type EpisodeRow = {
  id: string;
  series_id: string;
  slug: string;
  title: string;
  description: string | null;
  cover_image_path: string | null;
  episode_number: number;
  display_order: number;
  status: ContentStatus;
  published_at: string | null;
  created_at: string;
  updated_at: string;
};

export type EpisodePageRow = {
  id: string;
  episode_id: string;
  image_path: string;
  alt_text: string | null;
  page_number: number;
  created_at: string;
  updated_at: string;
};

export type ComicSeries = Pick<
  SeriesRow,
  'id' | 'slug' | 'title' | 'description' | 'cover_image_path' | 'display_order'
>;

export type ComicEpisode = Pick<
  EpisodeRow,
  | 'id'
  | 'series_id'
  | 'slug'
  | 'title'
  | 'description'
  | 'cover_image_path'
  | 'episode_number'
  | 'display_order'
>;

export type ComicEpisodePage = Pick<
  EpisodePageRow,
  'id' | 'episode_id' | 'image_path' | 'alt_text' | 'page_number'
>;
