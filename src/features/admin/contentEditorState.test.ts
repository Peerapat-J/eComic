import { describe, expect, it } from 'vitest';
import {
  createStoragePath,
  reorderPages,
  validateComicImage,
  validateEpisode,
} from './contentEditorState';

describe('content editor state', () => {
  it('validates publishable episode details', () => {
    expect(
      validateEpisode({
        seriesId: '',
        title: ' ',
        slug: 'Invalid slug',
        episodeNumber: 0,
        pages: [],
      }),
    ).toHaveLength(5);
  });

  it('moves a page without changing the other page order', () => {
    expect(reorderPages(['one', 'two', 'three'], 2, 0)).toEqual([
      'three',
      'one',
      'two',
    ]);
  });

  it('creates unique paths scoped to the target episode', () => {
    expect(
      createStoragePath(
        'series-1',
        'episode-1',
        'page',
        'My Page.PNG',
        'file-id',
      ),
    ).toBe('series/series-1/episodes/episode-1/page-file-id.png');
  });

  it('rejects unsafe image types and files larger than 10 MB', () => {
    expect(
      validateComicImage(
        new File(['<svg/>'], 'page.svg', { type: 'image/svg+xml' }),
      ),
    ).toContain('รองรับเฉพาะไฟล์');

    const oversized = new File(['x'], 'large.png', { type: 'image/png' });
    Object.defineProperty(oversized, 'size', { value: 10 * 1024 * 1024 + 1 });
    expect(validateComicImage(oversized)).toContain('ไม่เกิน 10 MB');
    expect(
      validateComicImage(new File(['x'], 'page.webp', { type: 'image/webp' })),
    ).toBeNull();
  });
});
