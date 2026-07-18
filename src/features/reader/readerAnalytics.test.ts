import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  calculateActiveSeconds,
  calculateRatingSummary,
  detectReaderEnvironment,
  isReadingComplete,
  type EpisodeRatingSummary,
  type ReaderAnalyticsRepository,
  useEpisodeRating,
} from './readerAnalytics';

describe('reader analytics', () => {
  it('counts only completed active time', () => {
    expect(calculateActiveSeconds(0)).toBe(0);
    expect(calculateActiveSeconds(1_999)).toBe(1);
    expect(calculateActiveSeconds(65_000)).toBe(65);
  });

  it('marks a chapter complete only after its final page', () => {
    expect(isReadingComplete(4, 5)).toBe(false);
    expect(isReadingComplete(5, 5)).toBe(true);
    expect(isReadingComplete(1, 0)).toBe(false);
  });

  it('calculates a rounded rating average and count', () => {
    expect(calculateRatingSummary([])).toEqual({
      averageRating: 0,
      ratingCount: 0,
    });
    expect(calculateRatingSummary([3, 4, 5])).toEqual({
      averageRating: 4,
      ratingCount: 3,
    });
    expect(calculateRatingSummary([4, 5])).toEqual({
      averageRating: 4.5,
      ratingCount: 2,
    });
  });

  it('reads attribution from the HashRouter route query', () => {
    const originalUrl = window.location.href;

    try {
      window.history.replaceState(
        null,
        '',
        '/#/series/energy-school-mission/episodes/episode-1?source=qr',
      );

      expect(detectReaderEnvironment().entrySource).toBe('qr');
    } finally {
      window.history.replaceState(null, '', originalUrl);
    }
  });

  it('ignores a rating summary response for the previous chapter', async () => {
    const first = createDeferred<EpisodeRatingSummary>();
    const second = createDeferred<EpisodeRatingSummary>();
    const repository: ReaderAnalyticsRepository = {
      startSession: async () => undefined,
      recordProgress: async () => undefined,
      endSession: async () => undefined,
      getRatingSummary: vi.fn((episodeId: string) =>
        episodeId === 'chapter-1' ? first.promise : second.promise,
      ),
      upsertRating: async () => undefined,
    };
    const { result, rerender } = renderHook(
      ({ episodeId }) => useEpisodeRating({ repository, episodeId }),
      { initialProps: { episodeId: 'chapter-1' } },
    );

    rerender({ episodeId: 'chapter-2' });
    await act(async () => {
      second.resolve({ averageRating: 4.5, ratingCount: 2 });
      await second.promise;
    });
    await act(async () => {
      first.resolve({ averageRating: 1, ratingCount: 1 });
      await first.promise;
    });

    expect(result.current.summary).toEqual({
      averageRating: 4.5,
      ratingCount: 2,
    });
  });
});

function createDeferred<Value>() {
  let resolve!: (value: Value) => void;
  const promise = new Promise<Value>((nextResolve) => {
    resolve = nextResolve;
  });

  return { promise, resolve };
}
