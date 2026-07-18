import { describe, expect, it } from 'vitest';
import { getStaleStoragePaths } from './AdminContentRepository';

describe('getStaleStoragePaths', () => {
  it('returns replaced and removed files without touching retained or remote URLs', () => {
    expect(
      getStaleStoragePaths(
        [
          'series/1/episodes/1/old-cover.png',
          'series/1/episodes/1/page-1.png',
          'series/1/episodes/1/page-2.png',
          'https://example.com/legacy-cover.png',
        ],
        ['series/1/episodes/1/new-cover.png', 'series/1/episodes/1/page-2.png'],
      ),
    ).toEqual([
      'series/1/episodes/1/old-cover.png',
      'series/1/episodes/1/page-1.png',
    ]);
  });
});
