import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type TouchEvent,
} from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  FileText,
  Menu,
  Pin,
  PinOff,
  X,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import type { ContentRepository } from '../../lib/content/contentRepository';
import type {
  ComicEpisode,
  ComicEpisodePage,
  ComicSeries,
} from '../../lib/content/types';
import { getHomeContentRepository } from '../home/contentSource';
import {
  clampPageIndex,
  isReaderMode,
  readerModeLabels,
  readerModes,
  type ReaderMode,
} from './readerState';

type ReaderState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      series: ComicSeries;
      episode: ComicEpisode;
      pages: ComicEpisodePage[];
    };

type ReaderPageProps = {
  repository?: ContentRepository;
};

type ReaderMenuName = 'page' | 'chapter' | null;

const modeStorageKey = 'ecomic.reader-mode';

export function ReaderPage({ repository }: ReaderPageProps) {
  const { seriesSlug, episodeSlug } = useParams();
  const fallbackRepository = useRef<ContentRepository | null>(null);
  const resolvedRepository =
    repository ?? (fallbackRepository.current ??= getHomeContentRepository());
  const [state, setState] = useState<ReaderState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;

    async function loadEpisode() {
      if (!seriesSlug || !episodeSlug) {
        setState({ status: 'missing' });
        return;
      }

      try {
        const [seriesList, episodes] = await Promise.all([
          resolvedRepository.listPublishedSeries(),
          resolvedRepository.listPublishedEpisodes(seriesSlug),
        ]);
        const series = seriesList.find((item) => item.slug === seriesSlug);
        const episode = episodes.find((item) => item.slug === episodeSlug);
        if (!series || !episode) {
          if (!cancelled) {
            setState({ status: 'missing' });
          }
          return;
        }

        const pages = await resolvedRepository.listPublishedEpisodePages(
          episode.id,
        );
        if (!cancelled) {
          setState({ status: 'ready', series, episode, pages });
        }
      } catch (error) {
        if (!cancelled) {
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'ไม่สามารถเปิดตอนการ์ตูนได้',
          });
        }
      }
    }

    void loadEpisode();
    return () => {
      cancelled = true;
    };
  }, [episodeSlug, resolvedRepository, seriesSlug]);

  if (state.status === 'loading') {
    return <ReaderStatus message="กำลังเปิดตอนการ์ตูน" />;
  }

  if (state.status === 'missing') {
    return <ReaderStatus message="ไม่พบตอนการ์ตูนที่ต้องการ" />;
  }

  if (state.status === 'error') {
    return <ReaderStatus message={state.message} isError />;
  }

  return (
    <Reader series={state.series} episode={state.episode} pages={state.pages} />
  );
}

function Reader({
  series,
  episode,
  pages,
}: {
  series: ComicSeries;
  episode: ComicEpisode;
  pages: ComicEpisodePage[];
}) {
  const readerRef = useRef<HTMLElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isPinActive, setIsPinActive] = useState(true);
  const [isReaderSettingsOpen, setIsReaderSettingsOpen] = useState(false);
  const [openReaderMenu, setOpenReaderMenu] = useState<ReaderMenuName>(null);
  const [mode, setMode] = useState<ReaderMode>(() => {
    const storedMode = window.localStorage.getItem(modeStorageKey);
    return isReaderMode(storedMode) ? storedMode : 'page';
  });
  const pageCount = pages.length;
  const currentPage = pages[pageIndex];

  useEffect(() => {
    setPageIndex((current) => clampPageIndex(current, pageCount));
  }, [pageCount]);

  useEffect(() => {
    window.localStorage.setItem(modeStorageKey, mode);
  }, [mode]);

  useEffect(() => {
    if (!currentPage || mode === 'scroll') {
      return;
    }

    const adjacentPages = [pages[pageIndex - 1], pages[pageIndex + 1]].filter(
      Boolean,
    );
    adjacentPages.forEach((page) => {
      const image = new Image();
      image.src = page.image_path;
    });
  }, [currentPage, mode, pageIndex, pages]);

  useEffect(() => {
    if (mode !== 'slide' || !slideRef.current) {
      return;
    }

    if (typeof slideRef.current.scrollTo === 'function') {
      slideRef.current.scrollTo({
        left: pageIndex * slideRef.current.clientWidth,
        behavior: 'auto',
      });
    }
  }, [mode, pageIndex]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'ArrowRight') {
        setPageIndex((current) => clampPageIndex(current + 1, pageCount));
      }
      if (event.key === 'ArrowLeft') {
        setPageIndex((current) => clampPageIndex(current - 1, pageCount));
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pageCount]);

  const movePage = (offset: number) => {
    setPageIndex((current) => clampPageIndex(current + offset, pageCount));
  };

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    const startX = touchStartX.current;
    const endX = event.changedTouches[0]?.clientX;
    touchStartX.current = null;
    if (startX === null || endX === undefined || Math.abs(startX - endX) < 48) {
      return;
    }
    movePage(startX > endX ? 1 : -1);
  };

  const readerClassName = ['reader-page', `reader-page--${mode}`]
    .filter(Boolean)
    .join(' ');
  const layoutClassName = isPanelOpen
    ? 'reader-layout'
    : 'reader-layout reader-layout--panel-closed';
  const PinToggleIcon = isPinActive ? Pin : PinOff;

  return (
    <main
      ref={readerRef}
      className={readerClassName}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={layoutClassName}>
        <section className="reader-canvas">
          {!pageCount ? (
            <section className="reader-empty">
              <h2>กำลังเตรียมหน้าการ์ตูน</h2>
              <p>ตอนนี้เปิดอ่านได้แล้วเมื่อผู้ดูแลเพิ่มภาพหน้าการ์ตูน</p>
            </section>
          ) : mode === 'scroll' ? (
            <div className="reader-scroll" style={readerZoomStyle(zoom)}>
              {pages.map((page) => (
                <ComicPageImage key={page.id} page={page} lazy />
              ))}
            </div>
          ) : mode === 'slide' ? (
            <div
              ref={slideRef}
              className="reader-slide"
              style={readerZoomStyle(zoom)}
              onScroll={(event) => {
                const width = event.currentTarget.clientWidth;
                if (width) {
                  setPageIndex(
                    clampPageIndex(
                      Math.round(event.currentTarget.scrollLeft / width),
                      pageCount,
                    ),
                  );
                }
              }}
            >
              {pages.map((page) => (
                <div className="reader-slide-page" key={page.id}>
                  <ComicPageImage
                    page={page}
                    lazy={Math.abs(page.page_number - (pageIndex + 1)) > 1}
                  />
                </div>
              ))}
            </div>
          ) : (
            <section className="reader-stage" style={readerZoomStyle(zoom)}>
              <ComicPageImage page={currentPage} />
            </section>
          )}
        </section>

        {!isPanelOpen && (
          <button
            className="reader-panel-reveal"
            type="button"
            aria-label="Open reader panel"
            onClick={() => setIsPanelOpen(true)}
          >
            <Menu aria-hidden="true" />
          </button>
        )}

        {isPanelOpen && (
          <aside className="reader-panel" aria-label="Reader panel">
            <header
              className={
                isHeaderHidden
                  ? 'reader-panel-header reader-panel-header--hidden'
                  : 'reader-panel-header'
              }
            >
              <button
                className="reader-icon-button reader-close-button"
                type="button"
                aria-label="Close reader panel"
                onClick={() => setIsPanelOpen(false)}
              >
                <X aria-hidden="true" />
              </button>
              <div className="reader-panel-heading">
                <Link className="reader-series-title" to="/">
                  <BookOpen className="reader-series-icon" aria-hidden="true" />
                  <span>{series.title}</span>
                </Link>
                <h1>
                  <FileText className="reader-series-icon" aria-hidden="true" />
                  <span>Chapter {episode.episode_number}</span>
                </h1>
              </div>
              <button
                className="reader-icon-button reader-pin-button"
                type="button"
                aria-label="Pin reader panel"
                aria-pressed={isPinActive}
                title={isPinActive ? 'Unpin reader panel' : 'Pin reader panel'}
                onClick={() => setIsPinActive((current) => !current)}
              >
                <PinToggleIcon className="reader-pin-icon" aria-hidden="true" />
              </button>
            </header>

            <section className="reader-panel-section reader-navigation-section">
              <div className="reader-selector-row">
                <button
                  className="reader-page-arrow reader-page-arrow--previous"
                  type="button"
                  aria-label="หน้าก่อนหน้า"
                  onClick={() => movePage(-1)}
                  disabled={pageIndex === 0 || mode === 'scroll'}
                >
                  <ChevronLeft aria-hidden="true" />
                </button>
                <ReaderMenu
                  label="Page"
                  value={String(currentPage?.page_number ?? '—')}
                  isOpen={openReaderMenu === 'page'}
                  onToggle={() =>
                    setOpenReaderMenu((current) =>
                      current === 'page' ? null : 'page',
                    )
                  }
                >
                  {pages.map((page, index) => (
                    <button
                      key={page.id}
                      type="button"
                      role="option"
                      aria-selected={index === pageIndex}
                      className={
                        index === pageIndex
                          ? 'reader-menu-option is-selected'
                          : 'reader-menu-option'
                      }
                      onClick={() => {
                        setPageIndex(index);
                        setOpenReaderMenu(null);
                      }}
                    >
                      {page.page_number}
                    </button>
                  ))}
                </ReaderMenu>
                <button
                  className="reader-page-arrow reader-page-arrow--next"
                  type="button"
                  aria-label="หน้าถัดไป"
                  onClick={() => movePage(1)}
                  disabled={pageIndex === pageCount - 1 || mode === 'scroll'}
                >
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
              <div className="reader-selector-row">
                <button
                  className="reader-page-arrow reader-page-arrow--previous"
                  type="button"
                  aria-label="ตอนก่อนหน้า"
                  disabled
                >
                  <ChevronLeft aria-hidden="true" />
                </button>
                <ReaderMenu
                  label="Chapter"
                  value={`Chapter ${episode.episode_number}`}
                  isOpen={openReaderMenu === 'chapter'}
                  onToggle={() =>
                    setOpenReaderMenu((current) =>
                      current === 'chapter' ? null : 'chapter',
                    )
                  }
                >
                  <button
                    type="button"
                    role="option"
                    aria-selected="true"
                    className="reader-menu-option is-selected"
                    onClick={() => setOpenReaderMenu(null)}
                  >
                    Chapter {episode.episode_number}
                  </button>
                </ReaderMenu>
                <button
                  className="reader-page-arrow reader-page-arrow--next"
                  type="button"
                  aria-label="ตอนถัดไป"
                  disabled
                >
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
              <button className="reader-report-button" type="button">
                Report Chapter
              </button>
            </section>

            <section className="reader-panel-section reader-comments-section">
              <button className="reader-comments-button" type="button">
                ▢ <span>0 comments</span>
              </button>
            </section>

            <section className="reader-panel-section reader-settings-section">
              <button
                className={
                  mode === 'scroll'
                    ? 'reader-setting-row is-active'
                    : 'reader-setting-row'
                }
                type="button"
                onClick={() => setMode('scroll')}
              >
                ↕ <span>Long Strip</span>
              </button>
              <div className="reader-setting-split">
                <button
                  className="reader-setting-row"
                  type="button"
                  onClick={() => setZoom(100)}
                >
                  ⛶ <span>Fit Both</span>
                </button>
                <button type="button" aria-label="Fit options">
                  ⚙
                </button>
              </div>
              <button className="reader-setting-row" type="button">
                → <span>Left To Right</span>
              </button>
              <button
                className={
                  isHeaderHidden
                    ? 'reader-setting-row is-active'
                    : 'reader-setting-row'
                }
                type="button"
                onClick={() => setIsHeaderHidden((current) => !current)}
              >
                □ <span>Header Hidden</span>
              </button>
              <div className="reader-setting-split">
                <button className="reader-setting-row" type="button">
                  ━ <span>Normal Progress</span>
                </button>
                <button type="button" aria-label="Progress options">
                  ⚙
                </button>
              </div>
              <button
                className={
                  isReaderSettingsOpen
                    ? 'reader-setting-row is-active'
                    : 'reader-setting-row'
                }
                type="button"
                aria-label="Reader Settings"
                onClick={() => setIsReaderSettingsOpen((current) => !current)}
              >
                ⚙ <span>Reader Settings</span>
              </button>
              {isReaderSettingsOpen && (
                <div
                  className="reader-mode-controls"
                  role="group"
                  aria-label="Reading modes"
                >
                  {readerModes.map((item) => (
                    <button
                      key={item}
                      type="button"
                      className={mode === item ? 'is-active' : ''}
                      onClick={() => setMode(item)}
                    >
                      {readerModeLabels[item]}
                    </button>
                  ))}
                </div>
              )}
              <div className="reader-utility-controls">
                <button
                  type="button"
                  aria-label="ซูมออก"
                  onClick={() =>
                    setZoom((current) => Math.max(current - 10, 70))
                  }
                >
                  −
                </button>
                <span aria-label={`ขนาดภาพ ${zoom}%`}>{zoom}%</span>
                <button
                  type="button"
                  aria-label="ซูมเข้า"
                  onClick={() =>
                    setZoom((current) => Math.min(current + 10, 160))
                  }
                >
                  +
                </button>
              </div>
              <button
                className="reader-setting-row"
                type="button"
                onClick={() => void readerRef.current?.requestFullscreen?.()}
              >
                ⛶ <span>Fullscreen</span>
              </button>
            </section>
          </aside>
        )}
      </div>
    </main>
  );
}

function ComicPageImage({
  page,
  lazy = false,
}: {
  page: ComicEpisodePage | undefined;
  lazy?: boolean;
}) {
  if (!page) {
    return null;
  }

  return (
    <figure className="comic-page">
      <img
        src={page.image_path}
        alt={page.alt_text ?? `หน้าการ์ตูน ${page.page_number}`}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
      />
    </figure>
  );
}

function ReaderMenu({
  label,
  value,
  isOpen,
  onToggle,
  children,
}: {
  label: 'Page' | 'Chapter';
  value: string;
  isOpen: boolean;
  onToggle: () => void;
  children: React.ReactNode;
}) {
  const menuId = `reader-${label.toLowerCase()}-menu`;

  return (
    <div
      className={
        isOpen
          ? 'reader-select-control reader-select-control--open'
          : 'reader-select-control'
      }
    >
      <button
        className="reader-select-trigger"
        type="button"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={menuId}
        onClick={onToggle}
      >
        <span className="reader-select-label">{label}</span>
        <span className="reader-select-value">{value}</span>
        {isOpen ? (
          <ChevronUp aria-hidden="true" />
        ) : (
          <ChevronDown aria-hidden="true" />
        )}
      </button>
      {isOpen && (
        <div className="reader-select-menu" id={menuId} role="listbox">
          {children}
        </div>
      )}
    </div>
  );
}

function ReaderStatus({
  message,
  isError = false,
}: {
  message: string;
  isError?: boolean;
}) {
  return (
    <main className="reader-page">
      <section
        className={
          isError ? 'reader-empty reader-empty--error' : 'reader-empty'
        }
      >
        <p>{message}</p>
        <Link to="/">กลับไปหน้ารวมตอน</Link>
      </section>
    </main>
  );
}

function readerZoomStyle(zoom: number): CSSProperties {
  return { '--reader-zoom': zoom / 100 } as CSSProperties;
}
