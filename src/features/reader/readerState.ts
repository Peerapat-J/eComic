export const readerModes = ['page', 'scroll', 'slide', 'flip'] as const;

export type ReaderMode = (typeof readerModes)[number];

export const readerModeLabels: Record<ReaderMode, string> = {
  page: 'ทีละหน้า',
  scroll: 'เลื่อนยาว',
  slide: 'สไลด์',
  flip: 'พลิกหน้า',
};

export function clampPageIndex(index: number, pageCount: number) {
  return Math.min(Math.max(index, 0), Math.max(pageCount - 1, 0));
}

export function isReaderMode(value: string | null): value is ReaderMode {
  return Boolean(value && readerModes.includes(value as ReaderMode));
}

export function episodePath(seriesSlug: string, episodeSlug: string) {
  return `/series/${encodeURIComponent(seriesSlug)}/episodes/${encodeURIComponent(episodeSlug)}`;
}
