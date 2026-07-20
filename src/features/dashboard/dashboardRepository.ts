import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database, Json } from '../../lib/content/database.types';
import type { SeriesRow } from '../../lib/content/types';
import { getAuthenticatedSupabaseClient } from '../../lib/supabase/authenticatedClient';

export type DashboardGranularity = 'auto' | 'hour' | 'day' | 'week' | 'month';
export type DashboardComparison = 'previous' | 'year' | 'none';
export type DashboardRouteGroup = 'public' | 'admin' | 'auth' | 'all';

export type DashboardFilters = {
  from: string;
  to: string;
  granularity: DashboardGranularity;
  comparison: DashboardComparison;
  seriesId: string | null;
  episodeId: string | null;
  routeGroup: DashboardRouteGroup;
  country: string | null;
  device: string | null;
  operatingSystem: string | null;
  browser: string | null;
  source: string | null;
  path: string | null;
  readingMode: string | null;
  returning: boolean | null;
  completed: boolean | null;
  includeBots: boolean;
};

export type AnalyticsSummary = {
  approximateVisitors: number;
  sessions: number;
  pageViews: number;
  activeSeconds: number;
  averageActiveSeconds: number;
  completionRate: number;
  averageRating: number;
  ratingCount: number;
  bounceRate: number;
};

export type AnalyticsTrendPoint = {
  bucket: string;
  visitors: number;
  sessions: number;
  pageViews: number;
  activeSeconds: number;
  completionRate: number;
  averageRating: number;
};

export type AnalyticsOverview = {
  summary: AnalyticsSummary;
  comparison: AnalyticsSummary;
  granularity: Exclude<DashboardGranularity, 'auto'>;
  trend: AnalyticsTrendPoint[];
  comparisonTrend: AnalyticsTrendPoint[];
  newReturning: Array<{
    bucket: string;
    newVisitors: number;
    returningVisitors: number;
  }>;
  funnel: Array<{ stage: string; value: number }>;
  heatmap: Array<{ day: number; hour: number; value: number }>;
  topContent: TopContentMetric[];
};

export type TopContentMetric = {
  series_id: string;
  series_title: string;
  episode_id: string;
  episode_title: string;
  episode_number: number;
  sessions: number;
  completed: number;
  active_seconds: number;
  average_rating: number;
};

export type DimensionMetric = {
  name: string;
  count: number;
  average_active_seconds?: number;
};

export type PageEngagementMetric = {
  series_title: string;
  episode_title: string;
  episode_number: number;
  page_number: number;
  active_seconds: number;
  sessions: number;
  visible_ratio: number;
};

export type DropOffMetric = {
  series_title: string;
  episode_title: string;
  episode_number: number;
  page_number: number;
  sessions: number;
};

export type AnalyticsBreakdowns = {
  paths: DimensionMetric[];
  landingPages: DimensionMetric[];
  exitPages: DimensionMetric[];
  referrers: DimensionMetric[];
  devices: DimensionMetric[];
  operatingSystems: DimensionMetric[];
  browsers: DimensionMetric[];
  screens: DimensionMetric[];
  countries: DimensionMetric[];
  readingModes: DimensionMetric[];
  ratingDistribution: Array<{ rating: number; count: number }>;
  pageEngagement: PageEngagementMetric[];
  dropOff: DropOffMetric[];
};

export type AnalyticsSession = {
  session_id: string;
  visitor_id: string;
  started_at: string;
  ended_at: string | null;
  active_seconds: number;
  page_views: number;
  landing_path: string;
  exit_path: string | null;
  source: string;
  country_code: string;
  device_type: string;
  operating_system: string;
  browser: string;
  series_title: string | null;
  episode_title: string | null;
  completed: boolean;
  network_observation_id: string | null;
  masked_ip: string | null;
  raw_ip_available: boolean;
};

export type AnalyticsSessionDetail = {
  session: {
    id: string;
    startedAt: string;
    endedAt: string | null;
    activeSeconds: number;
    landingPath: string;
    exitPath: string | null;
    countryCode: string;
    deviceType: string;
    operatingSystem: string;
    browser: string;
    source: string;
  };
  timeline: Array<{
    id: string;
    path: string;
    startedAt: string;
    endedAt: string | null;
    activeSeconds: number;
    scrollDepth: number;
  }>;
  readerPages: Array<{
    episodeId: string;
    pageNumber: number;
    activeSeconds: number;
    viewCount: number;
    visibleRatio: number;
  }>;
};

export interface DashboardRepository {
  listSeries(): Promise<Pick<SeriesRow, 'id' | 'title'>[]>;
  listEpisodes(
    seriesId: string | null,
  ): Promise<Array<{ id: string; title: string; episode_number: number }>>;
  getOverview(filters: DashboardFilters): Promise<AnalyticsOverview>;
  getBreakdowns(filters: DashboardFilters): Promise<AnalyticsBreakdowns>;
  listSessions(
    filters: DashboardFilters,
    cursor?: string | null,
  ): Promise<AnalyticsSession[]>;
  getSessionDetail(sessionId: string): Promise<AnalyticsSessionDetail>;
  revealIp(observationId: string, reason: string): Promise<string | null>;
  logExport(
    format: 'csv' | 'xlsx' | 'pdf' | 'png',
    filters: DashboardFilters,
  ): Promise<void>;
}

function authenticatedClient() {
  const client = getAuthenticatedSupabaseClient();
  if (!client) throw new Error('ยังไม่ได้ตั้งค่า Supabase');
  return client;
}

function filtersToJson(filters: DashboardFilters): Json {
  return Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== null),
  ) as Json;
}

function objectValue(value: Json, key: string): Json | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value[key]
    : undefined;
}

function arrayValue(value: Json, key: string): Json[] {
  const candidate = objectValue(value, key);
  return Array.isArray(candidate) ? candidate : [];
}

function numberValue(value: Json | undefined, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function stringValue(value: Json | undefined, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function mapSummary(value: Json | undefined): AnalyticsSummary {
  const data = value ?? null;
  return {
    approximateVisitors: numberValue(objectValue(data, 'approximateVisitors')),
    sessions: numberValue(objectValue(data, 'sessions')),
    pageViews: numberValue(objectValue(data, 'pageViews')),
    activeSeconds: numberValue(objectValue(data, 'activeSeconds')),
    averageActiveSeconds: numberValue(
      objectValue(data, 'averageActiveSeconds'),
    ),
    completionRate: numberValue(objectValue(data, 'completionRate')),
    averageRating: numberValue(objectValue(data, 'averageRating')),
    ratingCount: numberValue(objectValue(data, 'ratingCount')),
    bounceRate: numberValue(objectValue(data, 'bounceRate')),
  };
}

function mapOverview(value: Json): AnalyticsOverview {
  const trend = (key: string): AnalyticsTrendPoint[] =>
    arrayValue(value, key).map((item) => ({
      bucket: stringValue(objectValue(item, 'bucket')),
      visitors: numberValue(objectValue(item, 'visitors')),
      sessions: numberValue(objectValue(item, 'sessions')),
      pageViews: numberValue(objectValue(item, 'pageViews')),
      activeSeconds: numberValue(objectValue(item, 'activeSeconds')),
      completionRate: numberValue(objectValue(item, 'completionRate')),
      averageRating: numberValue(objectValue(item, 'averageRating')),
    }));

  return {
    summary: mapSummary(objectValue(value, 'summary')),
    comparison: mapSummary(objectValue(value, 'comparison')),
    granularity: stringValue(objectValue(value, 'granularity'), 'day') as
      'hour' | 'day' | 'week' | 'month',
    trend: trend('trend'),
    comparisonTrend: trend('comparisonTrend'),
    newReturning: arrayValue(value, 'newReturning').map((item) => ({
      bucket: stringValue(objectValue(item, 'bucket')),
      newVisitors: numberValue(objectValue(item, 'newVisitors')),
      returningVisitors: numberValue(objectValue(item, 'returningVisitors')),
    })),
    funnel: arrayValue(value, 'funnel').map((item) => ({
      stage: stringValue(objectValue(item, 'stage')),
      value: numberValue(objectValue(item, 'value')),
    })),
    heatmap: arrayValue(value, 'heatmap').map((item) => ({
      day: numberValue(objectValue(item, 'day')),
      hour: numberValue(objectValue(item, 'hour')),
      value: numberValue(objectValue(item, 'value')),
    })),
    topContent: arrayValue(value, 'topContent').map((item) => ({
      series_id: stringValue(objectValue(item, 'series_id')),
      series_title: stringValue(objectValue(item, 'series_title')),
      episode_id: stringValue(objectValue(item, 'episode_id')),
      episode_title: stringValue(objectValue(item, 'episode_title')),
      episode_number: numberValue(objectValue(item, 'episode_number')),
      sessions: numberValue(objectValue(item, 'sessions')),
      completed: numberValue(objectValue(item, 'completed')),
      active_seconds: numberValue(objectValue(item, 'active_seconds')),
      average_rating: numberValue(objectValue(item, 'average_rating')),
    })),
  };
}

function mapDimensions(value: Json, key: string): DimensionMetric[] {
  return arrayValue(value, key).map((item) => ({
    name: stringValue(objectValue(item, 'name'), 'ไม่ทราบ'),
    count: numberValue(objectValue(item, 'count')),
    average_active_seconds: numberValue(
      objectValue(item, 'average_active_seconds'),
    ),
  }));
}

function mapBreakdowns(value: Json): AnalyticsBreakdowns {
  return {
    paths: mapDimensions(value, 'paths'),
    landingPages: mapDimensions(value, 'landingPages'),
    exitPages: mapDimensions(value, 'exitPages'),
    referrers: mapDimensions(value, 'referrers'),
    devices: mapDimensions(value, 'devices'),
    operatingSystems: mapDimensions(value, 'operatingSystems'),
    browsers: mapDimensions(value, 'browsers'),
    screens: mapDimensions(value, 'screens'),
    countries: mapDimensions(value, 'countries'),
    readingModes: mapDimensions(value, 'readingModes'),
    ratingDistribution: arrayValue(value, 'ratingDistribution').map((item) => ({
      rating: numberValue(objectValue(item, 'rating')),
      count: numberValue(objectValue(item, 'count')),
    })),
    pageEngagement: arrayValue(value, 'pageEngagement').map((item) => ({
      series_title: stringValue(objectValue(item, 'series_title')),
      episode_title: stringValue(objectValue(item, 'episode_title')),
      episode_number: numberValue(objectValue(item, 'episode_number')),
      page_number: numberValue(objectValue(item, 'page_number')),
      active_seconds: numberValue(objectValue(item, 'active_seconds')),
      sessions: numberValue(objectValue(item, 'sessions')),
      visible_ratio: numberValue(objectValue(item, 'visible_ratio')),
    })),
    dropOff: arrayValue(value, 'dropOff').map((item) => ({
      series_title: stringValue(objectValue(item, 'series_title')),
      episode_title: stringValue(objectValue(item, 'episode_title')),
      episode_number: numberValue(objectValue(item, 'episode_number')),
      page_number: numberValue(objectValue(item, 'page_number')),
      sessions: numberValue(objectValue(item, 'sessions')),
    })),
  };
}

function mapSessionDetail(value: Json): AnalyticsSessionDetail {
  const session = objectValue(value, 'session') ?? null;
  return {
    session: {
      id: stringValue(objectValue(session, 'id')),
      startedAt: stringValue(objectValue(session, 'startedAt')),
      endedAt: stringValue(objectValue(session, 'endedAt')) || null,
      activeSeconds: numberValue(objectValue(session, 'activeSeconds')),
      landingPath: stringValue(objectValue(session, 'landingPath')),
      exitPath: stringValue(objectValue(session, 'exitPath')) || null,
      countryCode: stringValue(objectValue(session, 'countryCode')),
      deviceType: stringValue(objectValue(session, 'deviceType')),
      operatingSystem: stringValue(objectValue(session, 'operatingSystem')),
      browser: stringValue(objectValue(session, 'browser')),
      source: stringValue(objectValue(session, 'source')),
    },
    timeline: arrayValue(value, 'timeline').map((item) => ({
      id: stringValue(objectValue(item, 'id')),
      path: stringValue(objectValue(item, 'path')),
      startedAt: stringValue(objectValue(item, 'startedAt')),
      endedAt: stringValue(objectValue(item, 'endedAt')) || null,
      activeSeconds: numberValue(objectValue(item, 'activeSeconds')),
      scrollDepth: numberValue(objectValue(item, 'scrollDepth')),
    })),
    readerPages: arrayValue(value, 'readerPages').map((item) => ({
      episodeId: stringValue(objectValue(item, 'episodeId')),
      pageNumber: numberValue(objectValue(item, 'pageNumber')),
      activeSeconds: numberValue(objectValue(item, 'activeSeconds')),
      viewCount: numberValue(objectValue(item, 'viewCount')),
      visibleRatio: numberValue(objectValue(item, 'visibleRatio')),
    })),
  };
}

export function createDashboardRepository(
  client: SupabaseClient<Database> = authenticatedClient(),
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
    async listEpisodes(seriesId) {
      let query = client
        .from('episodes')
        .select('id, title, episode_number')
        .eq('status', 'published')
        .order('episode_number');
      if (seriesId) query = query.eq('series_id', seriesId);
      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    async getOverview(filters) {
      const { data, error } = await client.rpc('get_analytics_overview', {
        p_filters: filtersToJson(filters),
      });
      if (error) throw error;
      return mapOverview(data);
    },
    async getBreakdowns(filters) {
      const { data, error } = await client.rpc('get_analytics_breakdowns', {
        p_filters: filtersToJson(filters),
      });
      if (error) throw error;
      return mapBreakdowns(data);
    },
    async listSessions(filters, cursor = null) {
      const { data, error } = await client.rpc('get_analytics_sessions', {
        p_filters: filtersToJson(filters),
        p_cursor: cursor,
        p_limit: 50,
      });
      if (error) throw error;
      return data;
    },
    async getSessionDetail(sessionId) {
      const { data, error } = await client.rpc('get_analytics_session_detail', {
        p_session_id: sessionId,
      });
      if (error) throw error;
      return mapSessionDetail(data);
    },
    async revealIp(observationId, reason) {
      const { data, error } = await client.rpc('reveal_analytics_ip', {
        p_observation_id: observationId,
        p_reason: reason,
      });
      if (error) throw error;
      return data;
    },
    async logExport(format, filters) {
      const { error } = await client.rpc('log_analytics_export', {
        p_format: format,
        p_filters: filtersToJson(filters),
      });
      if (error) throw error;
    },
  };
}
