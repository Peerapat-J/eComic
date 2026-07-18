import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import {
  mapEpisode,
  mapEpisodePage,
  mapSeries,
  orderEpisodePages,
  orderEpisodes,
  orderSeries,
} from './contentMapper';
import type { ComicEpisode, ComicEpisodePage, ComicSeries } from './types';

const publishedStatus = 'published';
const defaultContentBucket = 'comic-pages';

export class ContentRepositoryError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'ContentRepositoryError';
  }
}

export interface ContentRepository {
  listPublishedSeries(): Promise<ComicSeries[]>;
  listPublishedEpisodes(seriesSlug: string): Promise<ComicEpisode[]>;
  listPublishedEpisodePages(episodeId: string): Promise<ComicEpisodePage[]>;
}

export function isSupabaseConfigured() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  return Boolean(url && anonKey);
}

function contentBucketName() {
  return (
    import.meta.env.VITE_SUPABASE_CONTENT_BUCKET?.trim() || defaultContentBucket
  );
}

function readConfiguration() {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!isSupabaseConfigured() || !url || !anonKey) {
    throw new ContentRepositoryError(
      'ยังไม่ได้ตั้งค่า Supabase สำหรับโหลดเนื้อหาการ์ตูน',
    );
  }

  return { url, anonKey };
}

export function createContentRepository(
  client: SupabaseClient<Database> = createSupabaseClient(),
): ContentRepository {
  return new SupabaseContentRepository(client);
}

function createSupabaseClient(): SupabaseClient<Database> {
  const { url, anonKey } = readConfiguration();
  return createClient<Database>(url, anonKey, {
    auth: {
      persistSession: false,
      storageKey: 'ecomic.public-content',
    },
  });
}

class SupabaseContentRepository implements ContentRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async listPublishedSeries(): Promise<ComicSeries[]> {
    const { data, error } = await this.client
      .from('series')
      .select()
      .eq('status', publishedStatus)
      .order('display_order')
      .order('title');

    if (error) {
      throw new ContentRepositoryError('ไม่สามารถโหลดรายการเรื่องได้', {
        cause: error,
      });
    }

    return orderSeries(
      data.map(mapSeries).map((series) => ({
        ...series,
        cover_image_path: this.resolveContentImagePath(series.cover_image_path),
      })),
    );
  }

  async listPublishedEpisodes(seriesSlug: string): Promise<ComicEpisode[]> {
    const series = await this.findPublishedSeries(seriesSlug);
    if (!series) {
      return [];
    }

    const { data, error } = await this.client
      .from('episodes')
      .select()
      .eq('series_id', series.id)
      .eq('status', publishedStatus)
      .order('display_order')
      .order('episode_number');

    if (error) {
      throw new ContentRepositoryError('ไม่สามารถโหลดรายการตอนได้', {
        cause: error,
      });
    }

    return orderEpisodes(
      data.map(mapEpisode).map((episode) => ({
        ...episode,
        cover_image_path: this.resolveContentImagePath(
          episode.cover_image_path,
        ),
      })),
    );
  }

  async listPublishedEpisodePages(
    episodeId: string,
  ): Promise<ComicEpisodePage[]> {
    const { data, error } = await this.client
      .from('episode_pages')
      .select()
      .eq('episode_id', episodeId)
      .order('page_number');

    if (error) {
      throw new ContentRepositoryError('ไม่สามารถโหลดหน้าการ์ตูนได้', {
        cause: error,
      });
    }

    return orderEpisodePages(
      data.map((row) => {
        const page = mapEpisodePage(row);

        return {
          ...page,
          image_path: this.resolveContentImagePath(page.image_path) ?? '',
        };
      }),
    );
  }

  private resolveContentImagePath(imagePath: string | null) {
    if (imagePath === null) return null;
    try {
      const { protocol } = new URL(imagePath);
      if (protocol === 'http:' || protocol === 'https:') {
        return imagePath;
      }
    } catch {
      // Storage keys are resolved with the configured public bucket below.
    }

    const { data } = this.client.storage
      .from(contentBucketName())
      .getPublicUrl(imagePath);

    return data.publicUrl;
  }

  private async findPublishedSeries(
    seriesSlug: string,
  ): Promise<ComicSeries | null> {
    const { data, error } = await this.client
      .from('series')
      .select()
      .eq('slug', seriesSlug)
      .eq('status', publishedStatus)
      .maybeSingle();

    if (error) {
      throw new ContentRepositoryError('ไม่สามารถค้นหาเรื่องการ์ตูนได้', {
        cause: error,
      });
    }

    return data ? mapSeries(data) : null;
  }
}
