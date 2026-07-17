import { describe, expect, it } from 'vitest';
import { clampPageIndex, isReaderMode } from './readerState';

describe('reader state', () => {
  it('keeps the current page within the available range', () => {
    expect(clampPageIndex(-1, 5)).toBe(0);
    expect(clampPageIndex(2, 5)).toBe(2);
    expect(clampPageIndex(9, 5)).toBe(4);
    expect(clampPageIndex(0, 0)).toBe(0);
  });

  it('accepts only supported reading modes', () => {
    expect(isReaderMode('page')).toBe(true);
    expect(isReaderMode('slide')).toBe(true);
    expect(isReaderMode('spread')).toBe(false);
  });
});
