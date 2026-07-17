import type {
  ContentStatus,
  EpisodePageRow,
  EpisodeRow,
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
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      content_status: ContentStatus;
    };
    CompositeTypes: Record<string, never>;
  };
};
