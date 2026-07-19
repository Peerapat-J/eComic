import { describe, expect, it } from 'vitest';
import {
  clampPageIndex,
  getScrollPageIndex,
  isDocumentScrollEnd,
  isReaderMode,
} from './readerState';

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

  it('tracks the page at the viewport center and finishes on the last page', () => {
    const pages = [
      { index: 0, top: -900, bottom: -100 },
      { index: 1, top: -100, bottom: 700 },
      { index: 2, top: 700, bottom: 1500 },
      { index: 3, top: 1500, bottom: 2300 },
    ];

    expect(getScrollPageIndex(pages, 800, false)).toBe(1);
    expect(getScrollPageIndex(pages, 800, true)).toBe(3);
    expect(isDocumentScrollEnd(0, 800, 800)).toBe(false);
    expect(isDocumentScrollEnd(2400, 800, 3200)).toBe(true);
    expect(isDocumentScrollEnd(2399, 800, 3200)).toBe(true);
  });
});
