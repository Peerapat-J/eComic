import { describe, expect, it } from 'vitest';
import {
  createStoragePath,
  reorderPages,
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
});
