import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../lib/content/database.types';
import type { SeriesRow } from '../../lib/content/types';

export type DashboardEpisodeMetric = {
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
};

export interface DashboardRepository {
  listSeries(): Promise<Pick<SeriesRow, 'id' | 'title'>[]>;
  listMetrics(seriesId: string | null): Promise<DashboardEpisodeMetric[]>;
}

function configuration() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error('ยังไม่ได้ตั้งค่า Supabase');
  return { url, anonKey };
}

export function createDashboardRepository(
  client: SupabaseClient<Database> = createClient<Database>(
    configuration().url,
    configuration().anonKey,
  ),
): DashboardRepository {
  return {
    async listSeries() {
      const { data, error } = await client
        .from('series')
        .select('id, title')
        .eq('status', 'published')
        .order('display_order')
        .order('title');
      if (error) throw error;
      return data;
    },
    async listMetrics(seriesId) {
      const { data, error } = await client.rpc('get_basic_dashboard', {
        p_series_id: seriesId,
      });
      if (error) throw error;
      return data;
    },
  };
}
