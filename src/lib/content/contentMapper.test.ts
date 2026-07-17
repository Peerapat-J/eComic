import { describe, expect, it } from 'vitest';
import {
  mapEpisode,
  mapSeries,
  orderEpisodePages,
  orderEpisodes,
  orderSeries,
} from './contentMapper';
import type { EpisodePageRow, EpisodeRow, SeriesRow } from './types';

const seriesRow: SeriesRow = {
  id: 'series-1',
  slug: 'energy-classroom',
  title: 'ห้องเรียนประหยัดพลังงาน',
  description: 'เรื่องเริ่มต้น',
  cover_image_path: 'https://cdn.example.test/covers/energy.jpg',
  display_order: 2,
  status: 'published',
  published_at: '2026-07-17T00:00:00.000Z',
  created_at: '2026-07-17T00:00:00.000Z',
  updated_at: '2026-07-17T00:00:00.000Z',
};

const episodeRow: EpisodeRow = {
  id: 'episode-1',
  series_id: 'series-1',
  slug: 'turn-off-the-lights',
  title: 'ปิดไฟเมื่อไม่ใช้',
  description: null,
  cover_image_path: null,
  episode_number: 2,
  display_order: 2,
  status: 'published',
  published_at: '2026-07-17T00:00:00.000Z',
  created_at: '2026-07-17T00:00:00.000Z',
  updated_at: '2026-07-17T00:00:00.000Z',
};

function pageRow(pageNumber: number): EpisodePageRow {
  return {
    id: `page-${pageNumber}`,
    episode_id: 'episode-1',
    image_path: `episodes/1/${pageNumber}.jpg`,
    alt_text: null,
    page_number: pageNumber,
    created_at: '2026-07-17T00:00:00.000Z',
    updated_at: '2026-07-17T00:00:00.000Z',
  };
}

describe('content mapper', () => {
  it('maps database records without exposing publication internals', () => {
    expect(mapSeries(seriesRow)).toEqual({
      id: 'series-1',
      slug: 'energy-classroom',
      title: 'ห้องเรียนประหยัดพลังงาน',
      description: 'เรื่องเริ่มต้น',
      cover_image_path: 'https://cdn.example.test/covers/energy.jpg',
      display_order: 2,
    });
    expect(mapEpisode(episodeRow)).not.toHaveProperty('status');
  });

  it('orders series, episodes and pages by their reading sequence', () => {
    const firstSeries = mapSeries({
      ...seriesRow,
      id: 'series-2',
      display_order: 1,
    });
    const firstEpisode = mapEpisode({
      ...episodeRow,
      id: 'episode-2',
      display_order: 1,
      episode_number: 1,
    });

    expect(
      orderSeries([mapSeries(seriesRow), firstSeries]).map((item) => item.id),
    ).toEqual(['series-2', 'series-1']);
    expect(
      orderSeries([
        {
          ...mapSeries(seriesRow),
          id: 'series-z',
          title: 'Zebra',
          display_order: 3,
        },
        {
          ...mapSeries(seriesRow),
          id: 'series-a',
          title: 'Apple',
          display_order: 3,
        },
      ]).map((item) => item.id),
    ).toEqual(['series-a', 'series-z']);
    expect(
      orderEpisodes([mapEpisode(episodeRow), firstEpisode]).map(
        (item) => item.id,
      ),
    ).toEqual(['episode-2', 'episode-1']);
    expect(
      orderEpisodePages([pageRow(3), pageRow(1), pageRow(2)]).map(
        (item) => item.page_number,
      ),
    ).toEqual([1, 2, 3]);
  });

  it('requires stored cover paths to be absolute HTTP URLs', () => {
    expect(() =>
      mapSeries({ ...seriesRow, cover_image_path: 'covers/energy.jpg' }),
    ).toThrow('พาธรูปเนื้อหาต้องเป็น URL แบบ absolute');
  });
});
