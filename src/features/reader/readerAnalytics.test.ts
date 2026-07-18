import { describe, expect, it } from 'vitest';
import {
  calculateActiveSeconds,
  calculateRatingSummary,
  isReadingComplete,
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
});
