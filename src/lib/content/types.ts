export type ContentStatus = 'draft' | 'published';
export type ProfileRole =
  'super_admin' | 'content_admin' | 'certificate_reviewer' | 'report_viewer';

export type ProfileRow = {
  id: string;
  role: ProfileRole | null;
  display_name: string | null;
  created_at: string;
  updated_at: string;
};

export type AuditLogRow = {
  id: string;
  actor_id: string | null;
  action: 'insert' | 'update' | 'delete' | 'view_sensitive' | 'export';
  entity_type: string;
  entity_id: string;
  before_data: Record<string, unknown> | null;
  after_data: Record<string, unknown> | null;
  created_at: string;
};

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

export type ReaderSessionRow = {
  id: string;
  visitor_id: string;
  episode_id: string;
  started_at: string;
  last_active_at: string;
  ended_at: string | null;
  active_seconds: number;
  max_page_number: number;
  completed_at: string | null;
  reading_mode: 'page' | 'scroll' | 'slide' | 'flip';
  device_type: string;
  operating_system: string;
  browser: string;
  screen_bucket: string;
  entry_source: string;
  analytics_session_id: string | null;
  created_at: string;
  updated_at: string;
};

export type ReadingEventRow = {
  id: string;
  session_id: string;
  event_type: 'started' | 'progress' | 'ended';
  occurred_at: string;
  active_seconds: number;
  max_page_number: number;
  completed: boolean;
  created_at: string;
};

export type EpisodeRatingRow = {
  id: string;
  episode_id: string;
  visitor_id: string;
  rating: number;
  created_at: string;
  updated_at: string;
};
