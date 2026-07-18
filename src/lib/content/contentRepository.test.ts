import { describe, expect, it, vi } from 'vitest';
import { createContentRepository } from './contentRepository';

describe('content repository', () => {
  it('resolves stored episode-page keys through the public content bucket', async () => {
    const getPublicUrl = vi.fn(() => ({
      data: {
        publicUrl:
          'https://project.supabase.co/storage/v1/object/public/comic-pages/episodes/1/1.jpg',
      },
    }));
    const fromStorage = vi.fn(() => ({ getPublicUrl }));
    const client = {
      from: vi.fn(() => ({
        select: () => ({
          eq: () => ({
            order: async () => ({
              data: [
                {
                  id: 'page-1',
                  episode_id: 'episode-1',
                  image_path: 'episodes/1/1.jpg',
                  alt_text: null,
                  page_number: 1,
                  created_at: '2026-07-17T00:00:00.000Z',
                  updated_at: '2026-07-17T00:00:00.000Z',
                },
              ],
              error: null,
            }),
          }),
        }),
      })),
      storage: { from: fromStorage },
    } as unknown as Parameters<typeof createContentRepository>[0];

    const pages =
      await createContentRepository(client).listPublishedEpisodePages(
        'episode-1',
      );

    expect(fromStorage).toHaveBeenCalledWith('comic-pages');
    expect(getPublicUrl).toHaveBeenCalledWith('episodes/1/1.jpg');
    expect(pages[0]?.image_path).toBe(
      'https://project.supabase.co/storage/v1/object/public/comic-pages/episodes/1/1.jpg',
    );
  });
});
