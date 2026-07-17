import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type TouchEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import type { ContentRepository } from '../../lib/content/contentRepository';
import type { ComicEpisode, ComicEpisodePage } from '../../lib/content/types';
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
  | { status: 'ready'; episode: ComicEpisode; pages: ComicEpisodePage[] };

type ReaderPageProps = {
  repository?: ContentRepository;
};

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
        const episodes =
          await resolvedRepository.listPublishedEpisodes(seriesSlug);
        const episode = episodes.find((item) => item.slug === episodeSlug);
        if (!episode) {
          if (!cancelled) {
            setState({ status: 'missing' });
          }
          return;
        }

        const pages = await resolvedRepository.listPublishedEpisodePages(
          episode.id,
        );
        if (!cancelled) {
          setState({ status: 'ready', episode, pages });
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

  return <Reader episode={state.episode} pages={state.pages} />;
}

function Reader({
  episode,
  pages,
}: {
  episode: ComicEpisode;
  pages: ComicEpisodePage[];
}) {
  const readerRef = useRef<HTMLElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [mode, setMode] = useState<ReaderMode>(() => {
    const storedMode = window.localStorage.getItem(modeStorageKey);
    return isReaderMode(storedMode) ? storedMode : 'page';
  });
  const canUseFlip = useCanUseFlipMode();
  const pageCount = pages.length;
  const currentPage = pages[pageIndex];

  useEffect(() => {
    setPageIndex((current) => clampPageIndex(current, pageCount));
  }, [pageCount]);

  useEffect(() => {
    if (mode === 'flip' && !canUseFlip) {
      setMode('page');
    }
  }, [canUseFlip, mode]);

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

  const selectMode = (nextMode: ReaderMode) => {
    if (nextMode === 'flip' && !canUseFlip) {
      setMode('page');
      return;
    }
    setMode(nextMode);
  };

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

  const readerClassName = [
    'reader-page',
    `reader-page--${mode}`,
    mode === 'flip' ? 'reader-page--book' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <main
      ref={readerRef}
      className={readerClassName}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <header className="reader-header">
        <Link className="reader-back" to="/" aria-label="กลับไปหน้ารวมตอน">
          ← eComic
        </Link>
        <div>
          <p>ตอนที่ {episode.episode_number}</p>
          <h1>{episode.title}</h1>
        </div>
        <span className="reader-page-count">
          {pageCount ? `${pageIndex + 1} / ${pageCount}` : 'ยังไม่มีหน้า'}
        </span>
      </header>

      <section className="reader-toolbar" aria-label="การตั้งค่าการอ่าน">
        <div
          className="reader-mode-controls"
          role="group"
          aria-label="โหมดอ่าน"
        >
          {readerModes.map((item) => (
            <button
              key={item}
              type="button"
              className={mode === item ? 'is-active' : ''}
              disabled={item === 'flip' && !canUseFlip}
              onClick={() => selectMode(item)}
              title={
                item === 'flip' && !canUseFlip
                  ? 'อุปกรณ์นี้ใช้โหมดพลิกหน้าไม่ได้ จึงใช้ทีละหน้าแทน'
                  : undefined
              }
            >
              {readerModeLabels[item]}
            </button>
          ))}
        </div>
        <div className="reader-utility-controls">
          <button
            type="button"
            aria-label="ซูมออก"
            onClick={() => setZoom((current) => Math.max(current - 10, 70))}
          >
            −
          </button>
          <span aria-label={`ขนาดภาพ ${zoom}%`}>{zoom}%</span>
          <button
            type="button"
            aria-label="ซูมเข้า"
            onClick={() => setZoom((current) => Math.min(current + 10, 160))}
          >
            +
          </button>
          <button
            type="button"
            onClick={() => void readerRef.current?.requestFullscreen?.()}
          >
            เต็มจอ
          </button>
        </div>
      </section>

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

      {pageCount > 0 && mode !== 'scroll' && (
        <nav className="reader-navigation" aria-label="เปลี่ยนหน้า">
          <button
            type="button"
            onClick={() => movePage(-1)}
            disabled={pageIndex === 0}
          >
            ← ก่อนหน้า
          </button>
          <span>หน้า {pageIndex + 1}</span>
          <button
            type="button"
            onClick={() => movePage(1)}
            disabled={pageIndex === pageCount - 1}
          >
            ถัดไป →
          </button>
        </nav>
      )}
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

function useCanUseFlipMode() {
  const [canUseFlip, setCanUseFlip] = useState(canUseFlipMode);

  useEffect(() => {
    if (!window.matchMedia) {
      return;
    }
    const query = window.matchMedia('(min-width: 720px) and (hover: hover)');
    const update = () => setCanUseFlip(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  return canUseFlip;
}

function canUseFlipMode() {
  return (
    window.matchMedia?.('(min-width: 720px) and (hover: hover)').matches ??
    false
  );
}

function readerZoomStyle(zoom: number): CSSProperties {
  return { '--reader-zoom': zoom / 100 } as CSSProperties;
}
