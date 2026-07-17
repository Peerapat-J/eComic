import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type TouchEvent,
} from 'react';
import {
  Ban,
  BookOpen,
  Check,
  CircleArrowLeft,
  CircleArrowRight,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  FileHeart,
  FileText,
  Maximize,
  Menu,
  MessagesSquare,
  Minus,
  MoveHorizontal,
  MoveVertical,
  PanelTop,
  Pin,
  PinOff,
  RectangleEllipsis,
  Settings,
  Square,
  SquareSplitHorizontal,
  SquareSplitVertical,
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
import { clampPageIndex, isReaderMode, type ReaderMode } from './readerState';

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
type ReaderSettingsTab = 'page-layout' | 'theme';
type ReaderTheme = 'default' | 'github-dark';
type ReaderDisplayStyle = 'single' | 'long' | 'double' | 'wide';
type ReaderDirection = 'left-to-right' | 'right-to-left';
type ReaderProgressStyle = 'hidden' | 'lightbar' | 'normal';
type ReaderFit = 'both' | 'no-limit' | 'width' | 'height';

const modeStorageKey = 'ecomic.reader-mode';
const themeStorageKey = 'ecomic.reader-theme';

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
  const slideRef = useRef<HTMLDivElement>(null);
  const touchStartX = useRef<number | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(true);
  const [isPinActive, setIsPinActive] = useState(true);
  const [isSettingsDialogOpen, setIsSettingsDialogOpen] = useState(false);
  const [settingsTab, setSettingsTab] =
    useState<ReaderSettingsTab>('page-layout');
  const [displayStyle, setDisplayStyle] = useState<ReaderDisplayStyle>('long');
  const [fit, setFit] = useState<ReaderFit>('both');
  const [readingDirection, setReadingDirection] =
    useState<ReaderDirection>('left-to-right');
  const [progressStyle, setProgressStyle] =
    useState<ReaderProgressStyle>('normal');
  const [theme, setTheme] = useState<ReaderTheme>(() => {
    const storedTheme = window.localStorage.getItem(themeStorageKey);
    return storedTheme === 'github-dark' ? 'github-dark' : 'default';
  });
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
    window.localStorage.setItem(themeStorageKey, theme);
  }, [theme]);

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
  const selectDisplayStyle = (style: ReaderDisplayStyle) => {
    setDisplayStyle(style);
    if (style === 'single') {
      setMode('page');
    }
    if (style === 'long' || style === 'wide') {
      setMode('scroll');
    }
  };
  const cycleDisplayStyle = () => {
    const nextStyle =
      displayStyle === 'long'
        ? 'wide'
        : displayStyle === 'wide'
          ? 'single'
          : 'long';
    selectDisplayStyle(nextStyle);
  };
  const cycleFit = () => {
    setFit((current) => {
      if (current === 'both') {
        return 'no-limit';
      }
      if (current === 'no-limit') {
        return 'width';
      }
      return current === 'width' ? 'height' : 'both';
    });
  };
  const cycleReadingDirection = () => {
    setReadingDirection((current) =>
      current === 'left-to-right' ? 'right-to-left' : 'left-to-right',
    );
  };
  const cycleProgressStyle = () => {
    setProgressStyle((current) => (current === 'normal' ? 'hidden' : 'normal'));
  };
  const displayControl =
    displayStyle === 'wide'
      ? { label: 'Wide Strip', Icon: SquareSplitHorizontal }
      : displayStyle === 'single'
        ? { label: 'Single Page', Icon: FileHeart }
        : { label: 'Long Strip', Icon: SquareSplitVertical };
  const fitControl =
    fit === 'no-limit'
      ? { label: 'No Limit', Icon: Ban }
      : fit === 'width'
        ? { label: 'Fit Width', Icon: MoveHorizontal }
        : fit === 'height'
          ? { label: 'Fit Height', Icon: MoveVertical }
          : { label: 'Fit Both', Icon: Maximize };
  const directionControl =
    readingDirection === 'left-to-right'
      ? { label: 'Left To Right', Icon: CircleArrowRight }
      : { label: 'Right To Left', Icon: CircleArrowLeft };
  const headerControl = isHeaderHidden
    ? { label: 'Header Shown', Icon: PanelTop }
    : { label: 'Header Hidden', Icon: Square };
  const progressControl =
    progressStyle === 'hidden'
      ? { label: 'Progress Hidden', Icon: Minus }
      : { label: 'Normal Progress', Icon: RectangleEllipsis };

  return (
    <main
      className={readerClassName}
      data-reader-theme={theme}
      data-reader-fit={fit}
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
                <MessagesSquare aria-hidden="true" /> <span>0 comments</span>
              </button>
            </section>

            <section className="reader-panel-section reader-settings-section">
              <button
                className="reader-setting-row"
                type="button"
                onClick={cycleDisplayStyle}
              >
                <displayControl.Icon aria-hidden="true" />
                <span>{displayControl.label}</span>
              </button>
              <div className="reader-setting-split">
                <button
                  className="reader-setting-row"
                  type="button"
                  onClick={cycleFit}
                >
                  <fitControl.Icon aria-hidden="true" />
                  <span>{fitControl.label}</span>
                </button>
                <button type="button" aria-label="Fit options">
                  <Settings aria-hidden="true" />
                </button>
              </div>
              <button
                className="reader-setting-row"
                type="button"
                onClick={cycleReadingDirection}
              >
                <directionControl.Icon aria-hidden="true" />
                <span>{directionControl.label}</span>
              </button>
              <button
                className="reader-setting-row"
                type="button"
                onClick={() => setIsHeaderHidden((current) => !current)}
              >
                <headerControl.Icon aria-hidden="true" />
                <span>{headerControl.label}</span>
              </button>
              <div className="reader-setting-split">
                <button
                  className="reader-setting-row"
                  type="button"
                  onClick={cycleProgressStyle}
                >
                  <progressControl.Icon aria-hidden="true" />
                  <span>{progressControl.label}</span>
                </button>
                <button type="button" aria-label="Progress options">
                  <Settings aria-hidden="true" />
                </button>
              </div>
              <button
                className="reader-setting-row"
                type="button"
                aria-label="Reader Settings"
                onClick={() => setIsSettingsDialogOpen(true)}
              >
                <Settings aria-hidden="true" /> <span>Reader Settings</span>
              </button>
            </section>
          </aside>
        )}
      </div>
      {isSettingsDialogOpen && (
        <ReaderSettingsDialog
          activeTab={settingsTab}
          displayStyle={displayStyle}
          isHeaderHidden={isHeaderHidden}
          progressStyle={progressStyle}
          readingDirection={readingDirection}
          theme={theme}
          onClose={() => setIsSettingsDialogOpen(false)}
          onSelectDisplayStyle={selectDisplayStyle}
          onSelectHeaderHidden={setIsHeaderHidden}
          onSelectProgressStyle={setProgressStyle}
          onSelectReadingDirection={setReadingDirection}
          onSelectTab={setSettingsTab}
          onSelectTheme={setTheme}
          onFitBoth={() => {
            setFit('both');
            setZoom(100);
          }}
        />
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

function ReaderSettingsDialog({
  activeTab,
  displayStyle,
  isHeaderHidden,
  progressStyle,
  readingDirection,
  theme,
  onClose,
  onFitBoth,
  onSelectDisplayStyle,
  onSelectHeaderHidden,
  onSelectProgressStyle,
  onSelectReadingDirection,
  onSelectTab,
  onSelectTheme,
}: {
  activeTab: ReaderSettingsTab;
  displayStyle: ReaderDisplayStyle;
  isHeaderHidden: boolean;
  progressStyle: ReaderProgressStyle;
  readingDirection: ReaderDirection;
  theme: ReaderTheme;
  onClose: () => void;
  onFitBoth: () => void;
  onSelectDisplayStyle: (style: ReaderDisplayStyle) => void;
  onSelectHeaderHidden: (isHidden: boolean) => void;
  onSelectProgressStyle: (style: ReaderProgressStyle) => void;
  onSelectReadingDirection: (direction: ReaderDirection) => void;
  onSelectTab: (tab: ReaderSettingsTab) => void;
  onSelectTheme: (theme: ReaderTheme) => void;
}) {
  return (
    <div
      className="reader-settings-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <section
        className="reader-settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reader-settings-title"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="reader-settings-dialog-header">
          <h2 id="reader-settings-title">Reader Settings</h2>
          <button
            type="button"
            aria-label="Close reader settings"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </button>
        </header>
        <div className="reader-settings-dialog-body">
          <nav className="reader-settings-tabs" aria-label="Reader settings">
            <button
              className={activeTab === 'page-layout' ? 'is-active' : undefined}
              type="button"
              onClick={() => onSelectTab('page-layout')}
            >
              Page Layout
            </button>
            <button
              className={activeTab === 'theme' ? 'is-active' : undefined}
              type="button"
              onClick={() => onSelectTab('theme')}
            >
              Theme
            </button>
          </nav>
          <div className="reader-settings-content">
            {activeTab === 'page-layout' ? (
              <PageLayoutSettings
                displayStyle={displayStyle}
                isHeaderHidden={isHeaderHidden}
                progressStyle={progressStyle}
                readingDirection={readingDirection}
                onFitBoth={onFitBoth}
                onSelectDisplayStyle={onSelectDisplayStyle}
                onSelectHeaderHidden={onSelectHeaderHidden}
                onSelectProgressStyle={onSelectProgressStyle}
                onSelectReadingDirection={onSelectReadingDirection}
              />
            ) : (
              <ThemeSettings theme={theme} onSelectTheme={onSelectTheme} />
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function PageLayoutSettings({
  displayStyle,
  isHeaderHidden,
  progressStyle,
  readingDirection,
  onFitBoth,
  onSelectDisplayStyle,
  onSelectHeaderHidden,
  onSelectProgressStyle,
  onSelectReadingDirection,
}: {
  displayStyle: ReaderDisplayStyle;
  isHeaderHidden: boolean;
  progressStyle: ReaderProgressStyle;
  readingDirection: ReaderDirection;
  onFitBoth: () => void;
  onSelectDisplayStyle: (style: ReaderDisplayStyle) => void;
  onSelectHeaderHidden: (isHidden: boolean) => void;
  onSelectProgressStyle: (style: ReaderProgressStyle) => void;
  onSelectReadingDirection: (direction: ReaderDirection) => void;
}) {
  return (
    <div className="reader-settings-groups">
      <SettingsGroup label="Page Display Style">
        <OptionRow
          options={[
            ['single', 'Single Page'],
            ['long', 'Long Strip'],
            ['double', 'Double Page'],
            ['wide', 'Wide Strip'],
          ]}
          value={displayStyle}
          onChange={(value) =>
            onSelectDisplayStyle(value as ReaderDisplayStyle)
          }
        />
      </SettingsGroup>
      <SettingsGroup label="Image Fit">
        <button
          className="reader-settings-action"
          type="button"
          onClick={onFitBoth}
        >
          <Check aria-hidden="true" /> Fit Both
        </button>
      </SettingsGroup>
      <SettingsGroup label="Reading Direction">
        <OptionRow
          options={[
            ['left-to-right', 'Left To Right'],
            ['right-to-left', 'Right To Left'],
          ]}
          value={readingDirection}
          onChange={(value) =>
            onSelectReadingDirection(value as ReaderDirection)
          }
        />
      </SettingsGroup>
      <SettingsGroup label="Header Visibility">
        <OptionRow
          options={[
            ['shown', 'Header Shown'],
            ['hidden', 'Header Hidden'],
          ]}
          value={isHeaderHidden ? 'hidden' : 'shown'}
          onChange={(value) => onSelectHeaderHidden(value === 'hidden')}
        />
      </SettingsGroup>
      <SettingsGroup label="Progress Style">
        <OptionRow
          options={[
            ['hidden', 'Hidden'],
            ['lightbar', 'Lightbar'],
            ['normal', 'Normal'],
          ]}
          value={progressStyle}
          onChange={(value) =>
            onSelectProgressStyle(value as ReaderProgressStyle)
          }
        />
      </SettingsGroup>
    </div>
  );
}

function ThemeSettings({
  theme,
  onSelectTheme,
}: {
  theme: ReaderTheme;
  onSelectTheme: (theme: ReaderTheme) => void;
}) {
  return (
    <div className="reader-theme-settings">
      <p>Choose a saved color preference. Palette application comes next.</p>
      <ThemeOption
        description="Current reader colors"
        label="Default"
        swatches={['#0b0b0b', '#121318', '#303030', '#e27459']}
        selected={theme === 'default'}
        onSelect={() => onSelectTheme('default')}
      />
      <ThemeOption
        description="GitHub Dark-inspired palette"
        label="GitHub Dark"
        swatches={['#0d1117', '#161b22', '#21262d', '#f78166']}
        selected={theme === 'github-dark'}
        onSelect={() => onSelectTheme('github-dark')}
      />
    </div>
  );
}

function SettingsGroup({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <section className="reader-settings-group">
      <h3>{label}</h3>
      {children}
    </section>
  );
}

function OptionRow({
  options,
  value,
  onChange,
}: {
  options: Array<[string, string]>;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="reader-settings-option-row" role="group">
      {options.map(([optionValue, label]) => (
        <button
          key={optionValue}
          className={optionValue === value ? 'is-active' : undefined}
          type="button"
          onClick={() => onChange(optionValue)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function ThemeOption({
  description,
  label,
  swatches,
  selected,
  onSelect,
}: {
  description: string;
  label: string;
  swatches: string[];
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      className={
        selected ? 'reader-theme-option is-selected' : 'reader-theme-option'
      }
      type="button"
      aria-label={label}
      aria-pressed={selected}
      onClick={onSelect}
    >
      <span className="reader-theme-option-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <span className="reader-theme-swatches" aria-hidden="true">
        {swatches.map((color) => (
          <span key={color} style={{ backgroundColor: color }} />
        ))}
      </span>
    </button>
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
