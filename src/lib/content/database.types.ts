import type {
  ContentStatus,
  EpisodeRatingRow,
  EpisodePageRow,
  EpisodeRow,
  AuditLogRow,
  ReaderSessionRow,
  ReadingEventRow,
  ProfileRow,
  SeriesRow,
} from './types';

type InsertRow<Row> = Omit<Row, 'id' | 'created_at' | 'updated_at'> & {
  id?: string;
  created_at?: string;
  updated_at?: string;
};

type UpdateRow<Row> = Partial<InsertRow<Row>>;

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow;
        Insert: InsertRow<ProfileRow>;
        Update: UpdateRow<ProfileRow>;
        Relationships: [];
      };
      audit_logs: {
        Row: AuditLogRow;
        Insert: InsertRow<AuditLogRow>;
        Update: never;
        Relationships: [];
      };
      series: {
        Row: SeriesRow;
        Insert: InsertRow<SeriesRow>;
        Update: UpdateRow<SeriesRow>;
        Relationships: [];
      };
      episodes: {
        Row: EpisodeRow;
        Insert: InsertRow<EpisodeRow>;
        Update: UpdateRow<EpisodeRow>;
        Relationships: [];
      };
      episode_pages: {
        Row: EpisodePageRow;
        Insert: InsertRow<EpisodePageRow>;
        Update: UpdateRow<EpisodePageRow>;
        Relationships: [];
      };
      reader_sessions: {
        Row: ReaderSessionRow;
        Insert: Omit<
          ReaderSessionRow,
          | 'id'
          | 'started_at'
          | 'last_active_at'
          | 'ended_at'
          | 'active_seconds'
          | 'max_page_number'
          | 'completed_at'
          | 'entry_source'
          | 'analytics_session_id'
          | 'created_at'
          | 'updated_at'
        > &
          Partial<
            Pick<
              ReaderSessionRow,
              | 'id'
              | 'started_at'
              | 'last_active_at'
              | 'ended_at'
              | 'active_seconds'
              | 'max_page_number'
              | 'completed_at'
              | 'entry_source'
              | 'analytics_session_id'
              | 'created_at'
              | 'updated_at'
            >
          >;
        Update: UpdateRow<ReaderSessionRow>;
        Relationships: [];
      };
      reading_events: {
        Row: ReadingEventRow;
        Insert: Omit<ReadingEventRow, 'id' | 'occurred_at' | 'created_at'> &
          Partial<Pick<ReadingEventRow, 'id' | 'occurred_at' | 'created_at'>>;
        Update: UpdateRow<ReadingEventRow>;
        Relationships: [];
      };
      episode_ratings: {
        Row: EpisodeRatingRow;
        Insert: Omit<EpisodeRatingRow, 'id' | 'created_at' | 'updated_at'> &
          Partial<Pick<EpisodeRatingRow, 'id' | 'created_at' | 'updated_at'>>;
        Update: UpdateRow<EpisodeRatingRow>;
        Relationships: [];
      };
    };
    Views: {
      episode_rating_summaries: {
        Row: {
          episode_id: string;
          average_rating: number;
          rating_count: number;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Functions: {
      finalize_reader_session: {
        Args: {
          p_session_id: string;
          p_visitor_id: string;
          p_active_seconds: number;
          p_max_page_number: number;
          p_completed: boolean;
          p_reading_mode: string;
        };
        Returns: undefined;
      };
      record_reader_session_progress: {
        Args: {
          p_session_id: string;
          p_visitor_id: string;
          p_active_seconds: number;
          p_max_page_number: number;
          p_completed: boolean;
          p_reading_mode: string;
        };
        Returns: undefined;
      };
      record_reading_event: {
        Args: {
          p_session_id: string;
          p_visitor_id: string;
          p_event_type: 'started' | 'progress';
          p_active_seconds: number;
          p_max_page_number: number;
          p_completed: boolean;
        };
        Returns: undefined;
      };
      save_admin_episode: {
        Args: {
          p_id: string;
          p_series_id: string;
          p_slug: string;
          p_title: string;
          p_description: string;
          p_cover_image_path: string | null;
          p_episode_number: number;
          p_display_order: number;
          p_status: ContentStatus;
          p_pages: Array<{
            id: string;
            image_path: string;
            alt_text: string | null;
            page_number: number;
          }>;
        };
        Returns: EpisodeRow[];
      };
      submit_episode_rating: {
        Args: {
          p_episode_id: string;
          p_visitor_id: string;
          p_rating: number;
        };
        Returns: Array<{
          average_rating: number;
          rating_count: number;
        }>;
      };
      get_basic_dashboard: {
        Args: { p_series_id?: string | null };
        Returns: Array<{
          series_id: string;
          series_title: string;
          episode_id: string;
          episode_title: string;
          episode_number: number;
          read_sessions: number;
          completed_sessions: number;
          total_active_seconds: number;
          average_active_seconds: number;
          average_rating: number;
          rating_count: number;
        }>;
      };
    };
    Enums: {
      content_status: ContentStatus;
      admin_role: Exclude<ProfileRow['role'], null>;
    };
    CompositeTypes: Record<string, never>;
  };
};
