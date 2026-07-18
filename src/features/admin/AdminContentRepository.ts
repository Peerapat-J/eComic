import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../../lib/content/database.types';
import type {
  ContentStatus,
  EpisodePageRow,
  EpisodeRow,
  SeriesRow,
} from '../../lib/content/types';
import { getAuthenticatedSupabaseClient } from '../../lib/supabase/authenticatedClient';
import { createStoragePath, type EditorPage } from './contentEditorState';

const defaultContentBucket = 'comic-pages';

export type EditableEpisode = Pick<
  EpisodeRow,
  | 'id'
  | 'series_id'
  | 'slug'
  | 'title'
  | 'description'
  | 'cover_image_path'
  | 'episode_number'
  | 'display_order'
  | 'status'
>;

export type EpisodeSaveInput = Omit<EditableEpisode, 'id' | 'status'> & {
  id?: string;
  status: ContentStatus;
  coverFile?: File;
  pages: EditorPage[];
};

export type SeriesCreateInput = Pick<
  SeriesRow,
  'slug' | 'title' | 'description'
>;

export interface AdminContentRepository {
  listSeries(): Promise<SeriesRow[]>;
  createSeries(input: SeriesCreateInput): Promise<SeriesRow>;
  setSeriesStatus(seriesId: string, status: ContentStatus): Promise<SeriesRow>;
  listEpisodes(seriesId: string): Promise<EditableEpisode[]>;
  listPages(episodeId: string): Promise<EpisodePageRow[]>;
  saveEpisode(
    input: EpisodeSaveInput,
    onProgress: (progress: number) => void,
  ): Promise<EditableEpisode>;
  deleteEpisode(episode: EditableEpisode): Promise<void>;
}

export class AdminContentRepositoryError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'AdminContentRepositoryError';
  }
}

function authenticatedClient() {
  const client = getAuthenticatedSupabaseClient();
  if (!client)
    throw new AdminContentRepositoryError('ยังไม่ได้ตั้งค่า Supabase');
  return client;
}

function bucketName() {
  return (
    import.meta.env.VITE_SUPABASE_CONTENT_BUCKET?.trim() || defaultContentBucket
  );
}

function isStoragePath(path: string | null) {
  return Boolean(path && !/^https?:\/\//.test(path));
}

export function createAdminContentRepository(
  client: SupabaseClient<Database> = authenticatedClient(),
): AdminContentRepository {
  return new SupabaseAdminContentRepository(client);
}

class SupabaseAdminContentRepository implements AdminContentRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  async listSeries() {
    const { data, error } = await this.client
      .from('series')
      .select()
      .order('display_order')
      .order('title');
    if (error)
      throw new AdminContentRepositoryError('ไม่สามารถโหลดรายการเรื่องได้', {
        cause: error,
      });
    return data;
  }

  async createSeries(input: SeriesCreateInput) {
    const { data, error } = await this.client
      .from('series')
      .insert({
        slug: input.slug.trim(),
        title: input.title.trim(),
        description: input.description?.trim() || null,
        cover_image_path: null,
        display_order: 0,
        status: 'draft',
        published_at: null,
      })
      .select()
      .single();
    if (error)
      throw new AdminContentRepositoryError('ไม่สามารถสร้างเรื่องการ์ตูนได้', {
        cause: error,
      });
    return data;
  }

  async setSeriesStatus(seriesId: string, status: ContentStatus) {
    const { data, error } = await this.client
      .from('series')
      .update({
        status,
        published_at: status === 'published' ? new Date().toISOString() : null,
      })
      .eq('id', seriesId)
      .select()
      .single();
    if (error)
      throw new AdminContentRepositoryError(
        status === 'published'
          ? 'ไม่สามารถเผยแพร่เรื่องการ์ตูนได้'
          : 'ไม่สามารถย้ายเรื่องกลับเป็น draft ได้',
        { cause: error },
      );
    return data;
  }

  async listEpisodes(seriesId: string) {
    const { data, error } = await this.client
      .from('episodes')
      .select()
      .eq('series_id', seriesId)
      .order('display_order')
      .order('episode_number');
    if (error)
      throw new AdminContentRepositoryError('ไม่สามารถโหลดรายการตอนได้', {
        cause: error,
      });
    return data;
  }

  async listPages(episodeId: string) {
    const { data, error } = await this.client
      .from('episode_pages')
      .select()
      .eq('episode_id', episodeId)
      .order('page_number');
    if (error)
      throw new AdminContentRepositoryError('ไม่สามารถโหลดหน้าการ์ตูนได้', {
        cause: error,
      });
    return data;
  }

  async saveEpisode(
    input: EpisodeSaveInput,
    onProgress: (progress: number) => void,
  ) {
    const publishedAt =
      input.status === 'published' ? new Date().toISOString() : null;
    const values = {
      series_id: input.series_id,
      slug: input.slug,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      episode_number: input.episode_number,
      display_order: input.display_order,
      status: input.status,
      published_at: publishedAt,
    };
    const response = input.id
      ? await this.client
          .from('episodes')
          .update(values)
          .eq('id', input.id)
          .select()
          .single()
      : await this.client
          .from('episodes')
          .insert({ ...values, cover_image_path: null })
          .select()
          .single();
    if (response.error)
      throw new AdminContentRepositoryError('ไม่สามารถบันทึกตอนการ์ตูนได้', {
        cause: response.error,
      });
    let episode = response.data;
    const existingPages = input.id ? await this.listPages(input.id) : [];
    const uploads =
      (input.coverFile ? 1 : 0) +
      input.pages.filter((page) => page.file).length;
    let completed = 0;
    const progress = () =>
      onProgress(uploads ? Math.round((completed / uploads) * 100) : 100);

    try {
      if (input.coverFile) {
        const coverPath = await this.upload(
          episode.series_id,
          episode.id,
          'cover',
          input.coverFile,
        );
        completed += 1;
        progress();
        const { data, error } = await this.client
          .from('episodes')
          .update({ cover_image_path: coverPath })
          .eq('id', episode.id)
          .select()
          .single();
        if (error) throw error;
        if (isStoragePath(episode.cover_image_path))
          await this.removeFiles([episode.cover_image_path]);
        episode = data;
      }

      const pageRows: EpisodePageRow[] = [];
      for (const [index, page] of input.pages.entries()) {
        let imagePath = page.imagePath;
        if (page.file) {
          imagePath = await this.upload(
            episode.series_id,
            episode.id,
            'page',
            page.file,
          );
          completed += 1;
          progress();
        }
        pageRows.push({
          id: page.id,
          episode_id: episode.id,
          image_path: imagePath,
          alt_text: page.altText || null,
          page_number: index + 1,
          created_at: '',
          updated_at: '',
        });
      }
      const keptIds = new Set(pageRows.map((page) => page.id).filter(Boolean));
      const removed = existingPages.filter((page) => !keptIds.has(page.id));
      if (removed.length) {
        const { error } = await this.client
          .from('episode_pages')
          .delete()
          .in(
            'id',
            removed.map((page) => page.id),
          );
        if (error) throw error;
        await this.removeFiles(removed.map((page) => page.image_path));
      }
      if (pageRows.length) {
        const { error } = await this.client.from('episode_pages').upsert(
          pageRows.map((page) => ({
            id: page.id,
            episode_id: page.episode_id,
            image_path: page.image_path,
            alt_text: page.alt_text,
            page_number: page.page_number,
          })),
        );
        if (error) throw error;
      }
      progress();
      return episode;
    } catch (error) {
      throw new AdminContentRepositoryError(
        'อัปโหลดภาพไม่สำเร็จ ข้อมูลที่บันทึกไว้ยังเป็น draft',
        { cause: error },
      );
    }
  }

  async deleteEpisode(episode: EditableEpisode) {
    const pages = await this.listPages(episode.id);
    await this.removeFiles(
      [
        episode.cover_image_path,
        ...pages.map((page) => page.image_path),
      ].filter(isStoragePath),
    );
    const { error } = await this.client
      .from('episodes')
      .delete()
      .eq('id', episode.id);
    if (error)
      throw new AdminContentRepositoryError('ไม่สามารถลบตอนการ์ตูนได้', {
        cause: error,
      });
  }

  private async upload(
    seriesId: string,
    episodeId: string,
    kind: 'cover' | 'page',
    file: File,
  ) {
    const path = createStoragePath(seriesId, episodeId, kind, file.name);
    const { error } = await this.client.storage
      .from(bucketName())
      .upload(path, file, {
        upsert: false,
        contentType: file.type || undefined,
      });
    if (error) throw error;
    return path;
  }

  private async removeFiles(paths: (string | null)[]) {
    const stored = paths.filter(isStoragePath) as string[];
    if (!stored.length) return;
    const { error } = await this.client.storage
      .from(bucketName())
      .remove(stored);
    if (error) throw error;
  }
}
