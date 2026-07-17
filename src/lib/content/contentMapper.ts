import type {
  ComicEpisode,
  ComicEpisodePage,
  ComicSeries,
  EpisodePageRow,
  EpisodeRow,
  SeriesRow,
} from './types';

export function mapSeries(row: SeriesRow): ComicSeries {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    cover_image_path: mapContentImagePath(row.cover_image_path),
    display_order: row.display_order,
  };
}

export function mapEpisode(row: EpisodeRow): ComicEpisode {
  return {
    id: row.id,
    series_id: row.series_id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    cover_image_path: mapContentImagePath(row.cover_image_path),
    episode_number: row.episode_number,
    display_order: row.display_order,
  };
}

function mapContentImagePath(imagePath: string | null): string | null {
  if (imagePath === null) {
    return null;
  }

  try {
    const { protocol } = new URL(imagePath);
    if (protocol === 'http:' || protocol === 'https:') {
      return imagePath;
    }
  } catch {
    // Report a clear content error below instead of rendering a broken image.
  }

  throw new Error('พาธรูปเนื้อหาต้องเป็น URL แบบ absolute');
}

export function mapEpisodePage(row: EpisodePageRow): ComicEpisodePage {
  return {
    id: row.id,
    episode_id: row.episode_id,
    image_path: row.image_path,
    alt_text: row.alt_text,
    page_number: row.page_number,
  };
}

export function orderSeries(series: ComicSeries[]): ComicSeries[] {
  return [...series].sort(
    (left, right) =>
      left.display_order - right.display_order ||
      left.title.localeCompare(right.title),
  );
}

export function orderEpisodes(episodes: ComicEpisode[]): ComicEpisode[] {
  return [...episodes].sort(
    (left, right) =>
      left.display_order - right.display_order ||
      left.episode_number - right.episode_number,
  );
}

export function orderEpisodePages(
  pages: ComicEpisodePage[],
): ComicEpisodePage[] {
  return [...pages].sort((left, right) => left.page_number - right.page_number);
}
