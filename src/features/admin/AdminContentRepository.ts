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
  resolveImageUrl(path: string): string;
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

export function getStaleStoragePaths(
  existing: (string | null)[],
  retained: (string | null)[],
) {
  const retainedPaths = new Set(retained.filter(isStoragePath));
  return existing
    .filter(isStoragePath)
    .filter((path): path is string =>
      Boolean(path && !retainedPaths.has(path)),
    );
}

export function createAdminContentRepository(
  client: SupabaseClient<Database> = authenticatedClient(),
): AdminContentRepository {
  return new SupabaseAdminContentRepository(client);
}

class SupabaseAdminContentRepository implements AdminContentRepository {
  constructor(private readonly client: SupabaseClient<Database>) {}

  resolveImageUrl(path: string) {
    if (/^(?:blob:|data:|https?:\/\/)/.test(path)) return path;
    return this.client.storage.from(bucketName()).getPublicUrl(path).data
      .publicUrl;
  }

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
    const episodeId = input.id ?? crypto.randomUUID();
    const existingPages = input.id ? await this.listPages(input.id) : [];
    const uploads =
      (input.coverFile ? 1 : 0) +
      input.pages.filter((page) => page.file).length;
    let completed = 0;
    const uploadedPaths: string[] = [];
    const progress = () =>
      onProgress(uploads ? Math.round((completed / uploads) * 100) : 100);

    try {
      let coverPath = input.cover_image_path;
      if (input.coverFile) {
        coverPath = await this.upload(
          input.series_id,
          episodeId,
          'cover',
          input.coverFile,
        );
        uploadedPaths.push(coverPath);
        completed += 1;
        progress();
      }

      const pageRows = [];
      for (const [index, page] of input.pages.entries()) {
        let imagePath = page.imagePath;
        if (page.file) {
          imagePath = await this.upload(
            input.series_id,
            episodeId,
            'page',
            page.file,
          );
          uploadedPaths.push(imagePath);
          completed += 1;
          progress();
        }
        pageRows.push({
          id: page.id,
          image_path: imagePath,
          alt_text: page.altText || null,
          page_number: index + 1,
        });
      }

      const { data, error } = await this.client
        .rpc('save_admin_episode', {
          p_id: episodeId,
          p_series_id: input.series_id,
          p_slug: input.slug,
          p_title: input.title,
          p_description: input.description ?? '',
          p_cover_image_path: coverPath,
          p_episode_number: input.episode_number,
          p_display_order: input.display_order,
          p_status: input.status,
          p_pages: pageRows,
        })
        .single();
      if (error) throw error;
      progress();

      await this.tryRemoveFiles(
        getStaleStoragePaths(
          [
            input.cover_image_path,
            ...existingPages.map((page) => page.image_path),
          ],
          [coverPath, ...pageRows.map((page) => page.image_path)],
        ),
      );
      return data;
    } catch (error) {
      try {
        await this.removeFiles(uploadedPaths);
      } catch {
        // Keep the original save error. Orphan cleanup can be retried later.
      }
      throw new AdminContentRepositoryError(
        'บันทึกไม่สำเร็จ ข้อมูลเดิมยังไม่เปลี่ยนแปลง กรุณาลองใหม่',
        { cause: error },
      );
    }
  }

  async deleteEpisode(episode: EditableEpisode) {
    const pages = await this.listPages(episode.id);
    const { error } = await this.client
      .from('episodes')
      .delete()
      .eq('id', episode.id);
    if (error)
      throw new AdminContentRepositoryError('ไม่สามารถลบตอนการ์ตูนได้', {
        cause: error,
      });
    await this.tryRemoveFiles([
      episode.cover_image_path,
      ...pages.map((page) => page.image_path),
    ]);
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

  private async tryRemoveFiles(paths: (string | null)[]) {
    try {
      await this.removeFiles(paths);
    } catch {
      // The database is the source of truth. Unreferenced files can be retried.
    }
  }
}
