import type { ContentRepository } from '../../lib/content/contentRepository';
import type {
  ComicEpisode,
  ComicEpisodePage,
  ComicSeries,
} from '../../lib/content/types';

const series: ComicSeries = {
  id: 'energy-school-mission',
  slug: 'energy-school-mission',
  title: 'ห้องเรียนประหยัดพลังงาน',
  description:
    'การ์ตูนความรู้สั้น ๆ จากโครงการอนุรักษ์พลังงานและสิ่งแวดล้อม ชวนหาคำตอบว่าเหตุใดหน้าจอรีโมตจึงกลับไปขึ้น 28°C และควรตั้งแอร์อย่างไรให้เย็นพอดี',
  cover_image_path: `${import.meta.env.BASE_URL}content/energy-school-mission-cover.png`,
  display_order: 1,
};

const episodes: ComicEpisode[] = [
  {
    id: 'air-28',
    series_id: series.id,
    slug: 'why-is-the-air-conditioner-still-28',
    title: 'ทำไมแอร์ยังขึ้น 28°C!?',
    description: 'นนท์ มิน และน้องวัตต์ไขความลับของตัวเลขบนหน้าจอรีโมตแอร์',
    cover_image_path: series.cover_image_path,
    episode_number: 1,
    display_order: 1,
  },
];

const episodePages: ComicEpisodePage[] = Array.from(
  { length: 5 },
  (_, index) => ({
    id: `air-28-page-${index + 1}`,
    episode_id: episodes[0].id,
    image_path: `${import.meta.env.BASE_URL}content/energy-school-mission/page-${index + 1}.png`,
    alt_text: `หน้าการ์ตูนตอนทำไมแอร์ยังขึ้น 28°C หน้า ${index + 1}`,
    page_number: index + 1,
  }),
);

export const demoContentRepository: ContentRepository = {
  async listPublishedSeries() {
    return [series];
  },
  async listPublishedEpisodes(seriesSlug) {
    return seriesSlug === series.slug ? episodes : [];
  },
  async listPublishedEpisodePages(episodeId): Promise<ComicEpisodePage[]> {
    return episodeId === episodes[0].id ? episodePages : [];
  },
};
