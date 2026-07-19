export const readerModes = ['page', 'scroll', 'slide', 'flip'] as const;

export type ReaderMode = (typeof readerModes)[number];

export const readerModeLabels: Record<ReaderMode, string> = {
  page: 'Single Page',
  scroll: 'Long Strip',
  slide: 'Horizontal Slide',
  flip: 'Page Flip',
};

export function clampPageIndex(index: number, pageCount: number) {
  return Math.min(Math.max(index, 0), Math.max(pageCount - 1, 0));
}

export type ReaderScrollPageBounds = {
  index: number;
  top: number;
  bottom: number;
};

export function getScrollPageIndex(
  pages: ReaderScrollPageBounds[],
  viewportHeight: number,
  atDocumentEnd: boolean,
) {
  if (!pages.length) return 0;
  if (atDocumentEnd) return pages.at(-1)?.index ?? 0;

  const viewportMiddle = viewportHeight / 2;
  return pages.reduce(
    (closest, page) => {
      const containsMiddle =
        page.top <= viewportMiddle && page.bottom > viewportMiddle;
      const distance = containsMiddle
        ? 0
        : Math.min(
            Math.abs(page.top - viewportMiddle),
            Math.abs(page.bottom - viewportMiddle),
          );
      return distance < closest.distance
        ? { index: page.index, distance }
        : closest;
    },
    { index: pages[0]?.index ?? 0, distance: Number.POSITIVE_INFINITY },
  ).index;
}

export function isDocumentScrollEnd(
  scrollTop: number,
  viewportHeight: number,
  scrollHeight: number,
) {
  return (
    scrollTop > 0 &&
    scrollHeight > 0 &&
    scrollTop + viewportHeight >= scrollHeight - 2
  );
}

export function isReaderMode(value: string | null): value is ReaderMode {
  return Boolean(value && readerModes.includes(value as ReaderMode));
}

export function episodePath(seriesSlug: string, episodeSlug: string) {
  return `/series/${encodeURIComponent(seriesSlug)}/episodes/${encodeURIComponent(episodeSlug)}`;
}
