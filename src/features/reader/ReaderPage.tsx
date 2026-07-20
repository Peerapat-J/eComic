import {
  useCallback,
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
  ImageOff,
  Maximize,
  Minimize,
  Menu,
  Minus,
  MoveHorizontal,
  MoveVertical,
  PanelTop,
  Plus,
  RectangleEllipsis,
  RotateCcw,
  Settings,
  Square,
  SquareSplitHorizontal,
  SquareSplitVertical,
  Star,
  X,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import type { ContentRepository } from '../../lib/content/contentRepository';
import type {
  ComicEpisode,
  ComicEpisodePage,
  ComicSeries,
} from '../../lib/content/types';
import { getHomeContentRepository } from '../home/contentSource';
import {
  calculateVisibleRatio,
  useReaderPageEngagement,
} from '../analytics/siteAnalytics';
import {
  createReaderAnalyticsRepository,
  useEpisodeRating,
  useReadingAnalytics,
  type ReaderAnalyticsRepository,
} from './readerAnalytics';
import {
  clampPageIndex,
  getScrollPageIndex,
  isDocumentScrollEnd,
  isReaderMode,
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
      episodes: ComicEpisode[];
      pages: ComicEpisodePage[];
    };

type ReaderPageProps = {
  repository?: ContentRepository;
  analyticsRepository?: ReaderAnalyticsRepository;
};

type ReaderMenuName = 'page' | 'chapter' | null;
type ReaderSettingsTab = 'page-layout' | 'theme';
type ReaderTheme =
  | 'default'
  | 'github-dark'
  | 'japanese-ink'
  | 'paper-sepia'
  | 'midnight-blue'
  | 'forest-green'
  | 'solarized-dark'
  | 'solarized-light'
  | 'rose-pine'
  | 'one-dark'
  | 'temple'
  | 'obscurange'
  | 'notion'
  | 'abyss'
  | 'kimbie-dark'
  | 'tomorrow-night-blue'
  | 'monokai'
  | 'quiet-light';
type ReaderDirection = 'left-to-right' | 'right-to-left';
type ReaderProgressStyle = 'hidden' | 'lightbar' | 'normal';
type ReaderFit = 'both' | 'no-limit' | 'width' | 'height';
type ReaderPalette = {
  readerBackground: string;
  canvasBackground: string;
  panelBackground: string;
  controlSurface: string;
  controlHover: string;
  border: string;
  primaryText: string;
  mutedText: string;
  accent: string;
  selectedControl: string;
  selectedText: string;
  overlay: string;
};
type ReaderThemePalettes = Record<ReaderTheme, ReaderPalette>;

const modeStorageKey = 'ecomic.reader-mode';
const themeStorageKey = 'ecomic.reader-theme';
const mobileReaderMediaQuery = '(max-width: 700px)';

function useMobileReaderViewport() {
  const [isMobileViewport, setIsMobileViewport] = useState(
    () =>
      typeof window.matchMedia === 'function' &&
      window.matchMedia(mobileReaderMediaQuery).matches,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(mobileReaderMediaQuery);
    const updateViewport = () => setIsMobileViewport(mediaQuery.matches);
    updateViewport();
    mediaQuery.addEventListener('change', updateViewport);

    return () => mediaQuery.removeEventListener('change', updateViewport);
  }, []);

  return isMobileViewport;
}

const readerThemeDefaults: ReaderThemePalettes = {
  default: {
    readerBackground: '#0B0B0B',
    canvasBackground: '#000000',
    panelBackground: '#121318',
    controlSurface: '#303030',
    controlHover: '#3A3A3A',
    border: '#3F3F3F',
    primaryText: '#ECE9E3',
    mutedText: '#AAA69E',
    accent: '#E27459',
    selectedControl: '#464A52',
    selectedText: '#ECE9E3',
    overlay: '#05070B',
  },
  'github-dark': {
    readerBackground: '#0D1117',
    canvasBackground: '#010409',
    panelBackground: '#161B22',
    controlSurface: '#21262D',
    controlHover: '#30363D',
    border: '#30363D',
    primaryText: '#C9D1D9',
    mutedText: '#8B949E',
    accent: '#F78166',
    selectedControl: '#30363D',
    selectedText: '#F0F6FC',
    overlay: '#010409',
  },
  'japanese-ink': {
    readerBackground: '#141414',
    canvasBackground: '#0C0C0C',
    panelBackground: '#1C1C1C',
    controlSurface: '#2A2A2A',
    controlHover: '#343434',
    border: '#414141',
    primaryText: '#EDE8DE',
    mutedText: '#B3AAA0',
    accent: '#D9674F',
    selectedControl: '#3A3430',
    selectedText: '#FFF8EE',
    overlay: '#090909',
  },
  'paper-sepia': {
    readerBackground: '#F3EEE4',
    canvasBackground: '#E6DED0',
    panelBackground: '#ECE4D7',
    controlSurface: '#DED3C3',
    controlHover: '#D3C5B3',
    border: '#B8A992',
    primaryText: '#2D2925',
    mutedText: '#70675E',
    accent: '#A64B38',
    selectedControl: '#C8B79E',
    selectedText: '#2D2925',
    overlay: '#3C332A',
  },
  'midnight-blue': {
    readerBackground: '#0A101B',
    canvasBackground: '#050A12',
    panelBackground: '#111A28',
    controlSurface: '#1A2638',
    controlHover: '#26364E',
    border: '#33465F',
    primaryText: '#D9E2F0',
    mutedText: '#9DACC2',
    accent: '#7A9CC6',
    selectedControl: '#304764',
    selectedText: '#F2F6FC',
    overlay: '#050A12',
  },
  'forest-green': {
    readerBackground: '#0F1B16',
    canvasBackground: '#07110C',
    panelBackground: '#16251D',
    controlSurface: '#22342A',
    controlHover: '#2B4636',
    border: '#355542',
    primaryText: '#D7E6DA',
    mutedText: '#9AAE9E',
    accent: '#7CB88A',
    selectedControl: '#2F4C3A',
    selectedText: '#F0FFF2',
    overlay: '#06100A',
  },
  'solarized-dark': {
    readerBackground: '#002B36',
    canvasBackground: '#001F27',
    panelBackground: '#073642',
    controlSurface: '#0B4351',
    controlHover: '#145563',
    border: '#2A6873',
    primaryText: '#EEE8D5',
    mutedText: '#93A1A1',
    accent: '#2AA198',
    selectedControl: '#165B68',
    selectedText: '#FDF6E3',
    overlay: '#001E26',
  },
  'solarized-light': {
    readerBackground: '#FDF6E3',
    canvasBackground: '#EEE8D5',
    panelBackground: '#FDF6E3',
    controlSurface: '#EEE8D5',
    controlHover: '#E5DDBF',
    border: '#C9C1AC',
    primaryText: '#586E75',
    mutedText: '#839496',
    accent: '#268BD2',
    selectedControl: '#E2D6B8',
    selectedText: '#586E75',
    overlay: '#586E75',
  },
  'rose-pine': {
    readerBackground: '#191724',
    canvasBackground: '#15131D',
    panelBackground: '#1F1D2E',
    controlSurface: '#26233A',
    controlHover: '#393552',
    border: '#524F67',
    primaryText: '#E0DEF4',
    mutedText: '#908CAA',
    accent: '#C4A7E7',
    selectedControl: '#403D52',
    selectedText: '#F9F7FF',
    overlay: '#100E17',
  },
  'one-dark': {
    readerBackground: '#282C34',
    canvasBackground: '#21252B',
    panelBackground: '#282C34',
    controlSurface: '#353B45',
    controlHover: '#3E4451',
    border: '#4B5263',
    primaryText: '#ABB2BF',
    mutedText: '#828997',
    accent: '#61AFEF',
    selectedControl: '#3E4451',
    selectedText: '#E6EAF0',
    overlay: '#181A1F',
  },
  temple: {
    readerBackground: '#11140D',
    canvasBackground: '#0B0E08',
    panelBackground: '#1B2113',
    controlSurface: '#27301A',
    controlHover: '#354221',
    border: '#46562D',
    primaryText: '#E5E9D6',
    mutedText: '#B0B99A',
    accent: '#C7F36B',
    selectedControl: '#3B4A26',
    selectedText: '#FAFFE8',
    overlay: '#080A06',
  },
  obscurange: {
    readerBackground: '#17120F',
    canvasBackground: '#0E0A08',
    panelBackground: '#211812',
    controlSurface: '#32241A',
    controlHover: '#473021',
    border: '#62422C',
    primaryText: '#F0DDCF',
    mutedText: '#C0A693',
    accent: '#F5A15B',
    selectedControl: '#523724',
    selectedText: '#FFF4EA',
    overlay: '#0B0705',
  },
  notion: {
    readerBackground: '#F7F6F3',
    canvasBackground: '#FFFFFF',
    panelBackground: '#F7F6F3',
    controlSurface: '#EFEDEA',
    controlHover: '#E4E1DC',
    border: '#D9D6D0',
    primaryText: '#37352F',
    mutedText: '#787774',
    accent: '#9B6B3E',
    selectedControl: '#DDD6CA',
    selectedText: '#37352F',
    overlay: '#5A554D',
  },
  abyss: {
    readerBackground: '#000C18',
    canvasBackground: '#00060D',
    panelBackground: '#001122',
    controlSurface: '#00233C',
    controlHover: '#00335B',
    border: '#174A70',
    primaryText: '#C8E6FF',
    mutedText: '#7FA9C9',
    accent: '#4CC2FF',
    selectedControl: '#003A63',
    selectedText: '#E9F7FF',
    overlay: '#00050B',
  },
  'kimbie-dark': {
    readerBackground: '#221A0F',
    canvasBackground: '#181109',
    panelBackground: '#2A2216',
    controlSurface: '#3A2D1C',
    controlHover: '#4C3821',
    border: '#66472B',
    primaryText: '#D3AF86',
    mutedText: '#A98B69',
    accent: '#F0A35E',
    selectedControl: '#543C24',
    selectedText: '#FFE9CF',
    overlay: '#100A05',
  },
  'tomorrow-night-blue': {
    readerBackground: '#002451',
    canvasBackground: '#001A3A',
    panelBackground: '#00346E',
    controlSurface: '#08467F',
    controlHover: '#155C99',
    border: '#2D6DA5',
    primaryText: '#FFFFFF',
    mutedText: '#A8C4E3',
    accent: '#7AA6DA',
    selectedControl: '#235F9A',
    selectedText: '#FFFFFF',
    overlay: '#00162F',
  },
  monokai: {
    readerBackground: '#272822',
    canvasBackground: '#1E1F1C',
    panelBackground: '#272822',
    controlSurface: '#3E3D32',
    controlHover: '#49483E',
    border: '#646358',
    primaryText: '#F8F8F2',
    mutedText: '#B0B09E',
    accent: '#A6E22E',
    selectedControl: '#565548',
    selectedText: '#FFFFFF',
    overlay: '#12130F',
  },
  'quiet-light': {
    readerBackground: '#F5F5F5',
    canvasBackground: '#FFFFFF',
    panelBackground: '#F3F3F3',
    controlSurface: '#EAEAEA',
    controlHover: '#E1E1E1',
    border: '#CFCFCF',
    primaryText: '#333333',
    mutedText: '#777777',
    accent: '#0066BF',
    selectedControl: '#D8E6F3',
    selectedText: '#1F3A52',
    overlay: '#444444',
  },
};

const readerThemeOptions: Array<{
  id: ReaderTheme;
  label: string;
  description: string;
}> = [
  {
    id: 'default',
    label: 'Default',
    description: 'Current reader colors',
  },
  {
    id: 'github-dark',
    label: 'GitHub Dark',
    description: 'GitHub Dark-inspired palette',
  },
  {
    id: 'japanese-ink',
    label: 'Japanese Ink',
    description: 'Warm black with vermilion accents',
  },
  {
    id: 'paper-sepia',
    label: 'Paper / Sepia',
    description: 'Soft paper tone for relaxed reading',
  },
  {
    id: 'midnight-blue',
    label: 'Midnight Blue',
    description: 'Deep navy with cool blue accents',
  },
  {
    id: 'forest-green',
    label: 'Forest Green',
    description: 'Muted evergreen for a calm reader',
  },
  {
    id: 'solarized-dark',
    label: 'Solarized Dark',
    description: 'Classic blue-green low-contrast dark',
  },
  {
    id: 'solarized-light',
    label: 'Solarized Light',
    description: 'Warm cream with blue-green accents',
  },
  {
    id: 'rose-pine',
    label: 'Rose Pine',
    description: 'Soft mauve with a gentle dark base',
  },
  {
    id: 'one-dark',
    label: 'One Dark',
    description: 'Balanced charcoal with blue accents',
  },
  {
    id: 'temple',
    label: 'Temple',
    description: 'Near-black with vivid lime accents',
  },
  {
    id: 'obscurange',
    label: 'Obscurange',
    description: 'Warm dark brown with orange accents',
  },
  {
    id: 'notion',
    label: 'Notion',
    description: 'Clean off-white neutral surface',
  },
  {
    id: 'abyss',
    label: 'Abyss',
    description: 'Inky blue-black with electric cyan',
  },
  {
    id: 'kimbie-dark',
    label: 'Kimbie Dark',
    description: 'Earthy dark brown with warm orange',
  },
  {
    id: 'tomorrow-night-blue',
    label: 'Tomorrow Night Blue',
    description: 'Classic deep blue night palette',
  },
  {
    id: 'monokai',
    label: 'Monokai',
    description: 'High-contrast charcoal with lime green',
  },
  {
    id: 'quiet-light',
    label: 'Quiet Light',
    description: 'Clean bright white with soft gray',
  },
];

function isReaderTheme(value: string | null): value is ReaderTheme {
  return readerThemeOptions.some((theme) => theme.id === value);
}

function readerPaletteStyle(palette: ReaderPalette): CSSProperties {
  return {
    '--reader-bg': palette.readerBackground,
    '--reader-canvas': palette.canvasBackground,
    '--reader-panel': palette.panelBackground,
    '--reader-control': palette.controlSurface,
    '--reader-control-hover': palette.controlHover,
    '--reader-border': palette.border,
    '--reader-text': palette.primaryText,
    '--reader-muted': palette.mutedText,
    '--reader-accent': palette.accent,
    '--reader-selected': palette.selectedControl,
    '--reader-selected-text': palette.selectedText,
    '--reader-overlay': palette.overlay,
  } as CSSProperties;
}

export function ReaderPage({
  repository,
  analyticsRepository,
}: ReaderPageProps) {
  const { seriesSlug, episodeSlug } = useParams();
  const fallbackRepository = useRef<ContentRepository | null>(null);
  const fallbackAnalyticsRepository = useRef<ReaderAnalyticsRepository | null>(
    null,
  );
  const resolvedRepository =
    repository ?? (fallbackRepository.current ??= getHomeContentRepository());
  const resolvedAnalyticsRepository =
    analyticsRepository ??
    (fallbackAnalyticsRepository.current ??= createReaderAnalyticsRepository());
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
          setState({ status: 'ready', series, episode, episodes, pages });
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
    <Reader
      series={state.series}
      episode={state.episode}
      episodes={state.episodes}
      pages={state.pages}
      analyticsRepository={resolvedAnalyticsRepository}
    />
  );
}

function Reader({
  series,
  episode,
  episodes,
  pages,
  analyticsRepository,
}: {
  series: ComicSeries;
  episode: ComicEpisode;
  episodes: ComicEpisode[];
  pages: ComicEpisodePage[];
  analyticsRepository: ReaderAnalyticsRepository;
}) {
  const navigate = useNavigate();
  const isMobileViewport = useMobileReaderViewport();
  const readerRootRef = useRef<HTMLElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const scrollPageRefs = useRef<Array<HTMLDivElement | null>>([]);
  const touchStartX = useRef<number | null>(null);
  const previousScrollY = useRef(0);
  const mobilePanelCloseButtonRef = useRef<HTMLButtonElement>(null);
  const mobilePanelTriggerRef = useRef<HTMLElement | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [zoom, setZoom] = useState(100);
  const [isHeaderHidden, setIsHeaderHidden] = useState(false);
  const [isPanelOpen, setIsPanelOpen] = useState(() => !isMobileViewport);
  const [isCompactControlsVisible, setIsCompactControlsVisible] =
    useState(true);
  const [pageLayoutVersion, setPageLayoutVersion] = useState(0);
  const [scrollPageVisibleRatio, setScrollPageVisibleRatio] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSettingsDialogOpen, setIsSettingsDialogOpen] = useState(false);
  const [settingsTab, setSettingsTab] =
    useState<ReaderSettingsTab>('page-layout');
  const [fit, setFit] = useState<ReaderFit>('both');
  const [readingDirection, setReadingDirection] =
    useState<ReaderDirection>('left-to-right');
  const [progressStyle, setProgressStyle] =
    useState<ReaderProgressStyle>('normal');
  const [theme, setTheme] = useState<ReaderTheme>(() => {
    const storedTheme = window.localStorage.getItem(themeStorageKey);
    return isReaderTheme(storedTheme) ? storedTheme : 'default';
  });
  const [openReaderMenu, setOpenReaderMenu] = useState<ReaderMenuName>(null);
  const [mode, setMode] = useState<ReaderMode>(() => {
    const storedMode = window.localStorage.getItem(modeStorageKey);
    return isReaderMode(storedMode) ? storedMode : 'page';
  });
  const pageCount = pages.length;
  const currentPage = pages[pageIndex];
  const episodeIndex = episodes.findIndex((item) => item.id === episode.id);
  const previousEpisode = episodes[episodeIndex - 1];
  const nextEpisode = episodes[episodeIndex + 1];
  const pageOffsetForDirection = useCallback(
    (offset: number) =>
      readingDirection === 'right-to-left' ? -offset : offset,
    [readingDirection],
  );
  const slidePages =
    readingDirection === 'right-to-left' ? [...pages].reverse() : pages;
  const slidePosition =
    readingDirection === 'right-to-left'
      ? pageCount - pageIndex - 1
      : pageIndex;

  useEffect(() => {
    setPageIndex((current) => clampPageIndex(current, pageCount));
  }, [pageCount]);

  useEffect(() => {
    setPageIndex(0);
    setOpenReaderMenu(null);
    setIsCompactControlsVisible(true);
  }, [episode.id]);

  useEffect(() => {
    setIsPanelOpen(!isMobileViewport);
    setIsCompactControlsVisible(true);
    setOpenReaderMenu(null);
  }, [isMobileViewport]);

  useEffect(() => {
    window.localStorage.setItem(modeStorageKey, mode);
  }, [mode]);

  useEffect(() => {
    window.localStorage.setItem(themeStorageKey, theme);
  }, [theme]);

  useEffect(() => {
    const updateFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === readerRootRef.current);
    };
    document.addEventListener('fullscreenchange', updateFullscreenState);
    return () =>
      document.removeEventListener('fullscreenchange', updateFullscreenState);
  }, []);

  useEffect(() => {
    const shouldLockDocument =
      isSettingsDialogOpen || (isMobileViewport && isPanelOpen);
    if (!shouldLockDocument) {
      return;
    }

    const bodyOverflow = document.body.style.overflow;
    const documentOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';

    return () => {
      document.body.style.overflow = bodyOverflow;
      document.documentElement.style.overflow = documentOverflow;
    };
  }, [isMobileViewport, isPanelOpen, isSettingsDialogOpen]);

  useEffect(() => {
    if (!isMobileViewport || !isPanelOpen) {
      return;
    }

    mobilePanelCloseButtonRef.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }

      setOpenReaderMenu(null);
      setIsPanelOpen(false);
      setIsCompactControlsVisible(true);
    };
    window.addEventListener('keydown', onEscape);

    return () => {
      window.removeEventListener('keydown', onEscape);
      mobilePanelTriggerRef.current?.focus();
      mobilePanelTriggerRef.current = null;
    };
  }, [isMobileViewport, isPanelOpen]);

  useEffect(() => {
    if (!isMobileViewport || isPanelOpen) {
      return;
    }

    previousScrollY.current = Math.max(0, window.scrollY);
    const updateCompactControls = () => {
      const nextScrollY = Math.max(0, window.scrollY);
      const scrollDelta = nextScrollY - previousScrollY.current;

      if (nextScrollY <= 16) {
        setIsCompactControlsVisible(true);
      } else if (scrollDelta > 8) {
        setIsCompactControlsVisible(false);
      } else if (scrollDelta < -8) {
        setIsCompactControlsVisible(true);
      }

      previousScrollY.current = nextScrollY;
    };

    window.addEventListener('scroll', updateCompactControls, {
      passive: true,
    });
    return () => window.removeEventListener('scroll', updateCompactControls);
  }, [isMobileViewport, isPanelOpen]);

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
        left: slidePosition * slideRef.current.clientWidth,
        behavior: 'auto',
      });
    }
  }, [mode, slidePosition]);

  useEffect(() => {
    if (mode !== 'scroll' || !pageCount) {
      return;
    }

    const updateScrollPage = () => {
      const documentElement = document.documentElement;
      const viewportHeight = window.innerHeight || documentElement.clientHeight;
      const scrollTop = window.scrollY || documentElement.scrollTop;
      const scrollHeight = Math.max(
        documentElement.scrollHeight,
        document.body.scrollHeight,
      );
      const atDocumentEnd = isDocumentScrollEnd(
        scrollTop,
        viewportHeight,
        scrollHeight,
      );
      const pageBounds = scrollPageRefs.current.flatMap((page, pageIndex) => {
        if (!page) return [];
        const bounds = page.getBoundingClientRect();
        return [
          { index: pageIndex, top: bounds.top, bottom: bounds.bottom, bounds },
        ];
      });
      const index =
        scrollTop <= 2
          ? 0
          : getScrollPageIndex(pageBounds, viewportHeight, atDocumentEnd);

      const activeBounds = pageBounds.find(
        (item) => item.index === index,
      )?.bounds;
      setScrollPageVisibleRatio(
        activeBounds ? calculateVisibleRatio(activeBounds, viewportHeight) : 1,
      );

      setPageIndex((current) =>
        current === index ? current : clampPageIndex(index, pageCount),
      );
    };

    updateScrollPage();
    window.addEventListener('scroll', updateScrollPage, { passive: true });
    window.addEventListener('resize', updateScrollPage);

    return () => {
      window.removeEventListener('scroll', updateScrollPage);
      window.removeEventListener('resize', updateScrollPage);
    };
  }, [mode, pageCount, pageLayoutVersion]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (
        isSettingsDialogOpen ||
        openReaderMenu !== null ||
        (isMobileViewport && isPanelOpen)
      ) {
        return;
      }

      if (event.key === 'ArrowRight') {
        setPageIndex((current) =>
          clampPageIndex(current + pageOffsetForDirection(1), pageCount),
        );
      }
      if (event.key === 'ArrowLeft') {
        setPageIndex((current) =>
          clampPageIndex(current + pageOffsetForDirection(-1), pageCount),
        );
      }
    }

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isMobileViewport,
    isPanelOpen,
    isSettingsDialogOpen,
    openReaderMenu,
    pageCount,
    pageOffsetForDirection,
  ]);

  const closeReaderPanel = () => {
    setOpenReaderMenu(null);
    setIsPanelOpen(false);
    setIsCompactControlsVisible(true);
  };

  const openMobilePanel = (
    trigger: HTMLElement,
    menu: Exclude<ReaderMenuName, null> | null = null,
  ) => {
    mobilePanelTriggerRef.current = trigger;
    setOpenReaderMenu(menu);
    setIsPanelOpen(true);
    setIsCompactControlsVisible(true);
  };

  const movePage = (offset: number) => {
    setPageIndex((current) =>
      clampPageIndex(current + pageOffsetForDirection(offset), pageCount),
    );
  };

  const selectPage = (nextPageIndex: number) => {
    setPageIndex(clampPageIndex(nextPageIndex, pageCount));
    setOpenReaderMenu(null);

    if (isMobileViewport) {
      setIsPanelOpen(false);
      setIsCompactControlsVisible(true);
    }

    if (mode === 'scroll') {
      scrollPageRefs.current[nextPageIndex]?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }
  };

  const selectEpisode = (nextEpisode: ComicEpisode) => {
    setOpenReaderMenu(null);
    if (isMobileViewport) {
      setIsPanelOpen(false);
      setIsCompactControlsVisible(true);
    }
    navigate(`/series/${series.slug}/episodes/${nextEpisode.slug}`);
  };

  const onTouchStart = (event: TouchEvent<HTMLElement>) => {
    if (
      isSettingsDialogOpen ||
      openReaderMenu !== null ||
      (isMobileViewport && isPanelOpen)
    ) {
      return;
    }

    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };

  const onTouchEnd = (event: TouchEvent<HTMLElement>) => {
    if (
      isSettingsDialogOpen ||
      openReaderMenu !== null ||
      (isMobileViewport && isPanelOpen)
    ) {
      touchStartX.current = null;
      return;
    }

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
  const fullscreenAvailable = 'requestFullscreen' in document.documentElement;
  const toggleFullscreen = async () => {
    if (!readerRootRef.current || !fullscreenAvailable) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await readerRootRef.current.requestFullscreen();
    }
  };
  const changeZoom = (offset: number) => {
    setZoom((current) => Math.min(200, Math.max(50, current + offset)));
  };
  const cycleDisplayStyle = () => {
    setMode((current) =>
      current === 'page'
        ? 'scroll'
        : current === 'scroll'
          ? 'slide'
          : current === 'slide'
            ? 'flip'
            : 'page',
    );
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
    setProgressStyle((current) =>
      current === 'normal'
        ? 'hidden'
        : current === 'hidden'
          ? 'lightbar'
          : 'normal',
    );
  };
  const displayControl =
    mode === 'page'
      ? { label: 'Single Page', Icon: FileHeart }
      : mode === 'slide'
        ? { label: 'Horizontal Slide', Icon: SquareSplitHorizontal }
        : mode === 'flip'
          ? { label: 'Page Flip', Icon: BookOpen }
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
      : progressStyle === 'lightbar'
        ? { label: 'Lightbar Progress', Icon: RectangleEllipsis }
        : { label: 'Normal Progress', Icon: RectangleEllipsis };
  const progressValue = pageCount ? ((pageIndex + 1) / pageCount) * 100 : 0;
  const {
    rating,
    ratingError,
    summary: ratingSummary,
    submitRating,
  } = useEpisodeRating({
    repository: analyticsRepository,
    episodeId: episode.id,
  });
  useReadingAnalytics({
    repository: analyticsRepository,
    episodeId: episode.id,
    pageCount,
    pageNumber: currentPage?.page_number ?? 1,
    mode,
  });
  useReaderPageEngagement({
    episodeId: episode.id,
    pageId: currentPage?.id,
    pageNumber: currentPage?.page_number ?? 1,
    visibleRatio: mode === 'scroll' ? scrollPageVisibleRatio : 1,
    enabled: Boolean(currentPage),
  });

  return (
    <main
      ref={readerRootRef}
      className={readerClassName}
      data-reader-theme={theme}
      data-reader-fit={fit}
      style={readerPaletteStyle(readerThemeDefaults[theme])}
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      <div className={layoutClassName}>
        <section
          className="reader-canvas"
          aria-label="Comic pages"
          onClick={() => {
            if (isMobileViewport && !isPanelOpen) {
              setIsCompactControlsVisible(true);
            }
          }}
        >
          {!pageCount ? (
            <section className="reader-empty">
              <h2>กำลังเตรียมหน้าการ์ตูน</h2>
              <p>ตอนนี้เปิดอ่านได้แล้วเมื่อผู้ดูแลเพิ่มภาพหน้าการ์ตูน</p>
            </section>
          ) : mode === 'scroll' ? (
            <div className="reader-scroll" style={readerZoomStyle(zoom)}>
              {pages.map((page, index) => (
                <div
                  key={page.id}
                  ref={(element) => {
                    scrollPageRefs.current[index] = element;
                  }}
                  data-reader-page-index={index}
                >
                  <ComicPageImage
                    page={page}
                    lazy
                    onLoad={() =>
                      setPageLayoutVersion((current) => current + 1)
                    }
                  />
                </div>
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
                  const nextSlidePosition = Math.round(
                    event.currentTarget.scrollLeft / width,
                  );
                  setPageIndex(
                    clampPageIndex(
                      readingDirection === 'right-to-left'
                        ? pageCount - nextSlidePosition - 1
                        : nextSlidePosition,
                      pageCount,
                    ),
                  );
                }
              }}
            >
              {slidePages.map((page) => (
                <div className="reader-slide-page" key={page.id}>
                  <ComicPageImage
                    page={page}
                    lazy={
                      Math.abs(page.page_number - currentPage.page_number) > 1
                    }
                  />
                </div>
              ))}
            </div>
          ) : (
            <section className="reader-stage" style={readerZoomStyle(zoom)}>
              <div
                className={
                  mode === 'flip'
                    ? `reader-flip-page reader-flip-page--${readingDirection}`
                    : undefined
                }
                key={currentPage?.id}
              >
                <ComicPageImage page={currentPage} />
              </div>
            </section>
          )}
        </section>

        {isMobileViewport && !isPanelOpen && (
          <header
            className={
              isCompactControlsVisible
                ? 'reader-compact-header'
                : 'reader-compact-header reader-compact-header--hidden'
            }
            aria-label="Reader quick controls"
          >
            <span className="reader-compact-eyebrow">ECOMIC READER</span>
            <Link className="reader-compact-series" to="/">
              {series.title}
            </Link>
            <strong className="reader-compact-episode">
              Chapter {episode.episode_number}
            </strong>
            <div className="reader-compact-controls">
              <button
                type="button"
                aria-label="Open chapter selector"
                onClick={(event) =>
                  openMobilePanel(event.currentTarget, 'chapter')
                }
              >
                Ch. {episode.episode_number}
              </button>
              <button
                type="button"
                aria-label="Open page selector"
                onClick={(event) =>
                  openMobilePanel(event.currentTarget, 'page')
                }
              >
                Pg. {currentPage?.page_number ?? '—'} / {pageCount}
              </button>
              <button
                type="button"
                aria-label="Open reader menu"
                onClick={(event) => openMobilePanel(event.currentTarget)}
              >
                <span>Menu</span>
                <ChevronLeft aria-hidden="true" />
              </button>
            </div>
          </header>
        )}

        {!isPanelOpen && !isMobileViewport && (
          <button
            className="reader-panel-reveal"
            type="button"
            aria-label="Open reader panel"
            onClick={() => setIsPanelOpen(true)}
          >
            <Menu aria-hidden="true" />
          </button>
        )}

        {isMobileViewport && isPanelOpen && (
          <div
            className="reader-panel-backdrop"
            aria-hidden="true"
            onClick={closeReaderPanel}
          />
        )}

        {isPanelOpen && (
          <aside
            className="reader-panel"
            aria-label="Reader panel"
            role={isMobileViewport ? 'dialog' : undefined}
            aria-modal={isMobileViewport || undefined}
          >
            <header
              className={
                isHeaderHidden
                  ? 'reader-panel-header reader-panel-header--hidden'
                  : 'reader-panel-header'
              }
            >
              <button
                ref={isMobileViewport ? mobilePanelCloseButtonRef : undefined}
                className="reader-icon-button reader-close-button"
                type="button"
                aria-label="Close reader panel"
                onClick={closeReaderPanel}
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
            </header>

            <section className="reader-panel-section reader-navigation-section">
              <div className="reader-selector-row">
                <button
                  className="reader-page-arrow reader-page-arrow--previous"
                  type="button"
                  aria-label="หน้าก่อนหน้า"
                  onClick={() => movePage(-1)}
                  disabled={
                    mode === 'scroll' ||
                    pageIndex + pageOffsetForDirection(-1) < 0 ||
                    pageIndex + pageOffsetForDirection(-1) >= pageCount
                  }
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
                      onClick={() => selectPage(index)}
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
                  disabled={
                    mode === 'scroll' ||
                    pageIndex + pageOffsetForDirection(1) < 0 ||
                    pageIndex + pageOffsetForDirection(1) >= pageCount
                  }
                >
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
              <div className="reader-selector-row">
                <button
                  className="reader-page-arrow reader-page-arrow--previous"
                  type="button"
                  aria-label="ตอนก่อนหน้า"
                  onClick={() =>
                    previousEpisode && selectEpisode(previousEpisode)
                  }
                  disabled={!previousEpisode}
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
                  {episodes.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      role="option"
                      aria-selected={item.id === episode.id}
                      className={
                        item.id === episode.id
                          ? 'reader-menu-option is-selected'
                          : 'reader-menu-option'
                      }
                      onClick={() => selectEpisode(item)}
                    >
                      Chapter {item.episode_number}
                    </button>
                  ))}
                </ReaderMenu>
                <button
                  className="reader-page-arrow reader-page-arrow--next"
                  type="button"
                  aria-label="ตอนถัดไป"
                  onClick={() => nextEpisode && selectEpisode(nextEpisode)}
                  disabled={!nextEpisode}
                >
                  <ChevronRight aria-hidden="true" />
                </button>
              </div>
            </section>

            <section className="reader-panel-section reader-rating-section">
              <div className="reader-rating-copy">
                <strong>Rate this chapter</strong>
                <span aria-live="polite">
                  {ratingSummary.ratingCount
                    ? `${ratingSummary.averageRating.toFixed(1)} / 5 · ${ratingSummary.ratingCount} rating${
                        ratingSummary.ratingCount === 1 ? '' : 's'
                      }`
                    : 'No ratings yet'}
                </span>
              </div>
              <div
                className="reader-rating-stars"
                role="group"
                aria-label="Rate this chapter"
              >
                {[1, 2, 3, 4, 5].map((value) => (
                  <button
                    key={value}
                    className={
                      rating !== null && value <= rating
                        ? 'is-selected'
                        : undefined
                    }
                    type="button"
                    aria-label={`Rate ${value} star${value === 1 ? '' : 's'}`}
                    aria-pressed={rating === value}
                    onClick={() => void submitRating(value)}
                  >
                    <Star aria-hidden="true" />
                  </button>
                ))}
              </div>
              {ratingError && (
                <p className="reader-rating-error" role="alert">
                  {ratingError}
                </p>
              )}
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
              <button
                className="reader-setting-row"
                type="button"
                onClick={cycleFit}
              >
                <fitControl.Icon aria-hidden="true" />
                <span>{fitControl.label}</span>
              </button>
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
              <button
                className="reader-setting-row"
                type="button"
                onClick={cycleProgressStyle}
              >
                <progressControl.Icon aria-hidden="true" />
                <span>{progressControl.label}</span>
              </button>
              <div
                className="reader-zoom-control"
                role="group"
                aria-label="Zoom"
              >
                <button
                  type="button"
                  aria-label="Zoom out"
                  disabled={zoom === 50}
                  onClick={() => changeZoom(-10)}
                >
                  <Minus aria-hidden="true" />
                </button>
                <button
                  className="reader-zoom-value"
                  type="button"
                  aria-label="Reset zoom"
                  onClick={() => setZoom(100)}
                >
                  {zoom}%
                </button>
                <button
                  type="button"
                  aria-label="Zoom in"
                  disabled={zoom === 200}
                  onClick={() => changeZoom(10)}
                >
                  <Plus aria-hidden="true" />
                </button>
              </div>
              {fullscreenAvailable && (
                <button
                  className="reader-setting-row"
                  type="button"
                  aria-label={
                    isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'
                  }
                  onClick={() => void toggleFullscreen()}
                >
                  {isFullscreen ? (
                    <Minimize aria-hidden="true" />
                  ) : (
                    <Maximize aria-hidden="true" />
                  )}
                  <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
                </button>
              )}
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
      {progressStyle !== 'hidden' && pageCount > 0 && (
        <div
          className={`reader-progress reader-progress--${progressStyle}`}
          role="progressbar"
          aria-label="Reading progress"
          aria-valuemin={1}
          aria-valuemax={pageCount}
          aria-valuenow={pageIndex + 1}
        >
          <span style={{ width: `${progressValue}%` }} />
        </div>
      )}
      {isSettingsDialogOpen && (
        <ReaderSettingsDialog
          activeTab={settingsTab}
          mode={mode}
          isHeaderHidden={isHeaderHidden}
          progressStyle={progressStyle}
          readingDirection={readingDirection}
          theme={theme}
          onClose={() => setIsSettingsDialogOpen(false)}
          onSelectMode={setMode}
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
  onLoad,
}: {
  page: ComicEpisodePage | undefined;
  lazy?: boolean;
  onLoad?: () => void;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [page?.image_path]);

  if (!page) {
    return null;
  }

  if (failed) {
    return (
      <figure
        aria-label={`โหลดภาพหน้าที่ ${page.page_number} ไม่สำเร็จ`}
        className="comic-page comic-page--error"
        role="alert"
      >
        <ImageOff aria-hidden="true" />
        <strong>โหลดภาพหน้าที่ {page.page_number} ไม่สำเร็จ</strong>
        <button type="button" onClick={() => setFailed(false)}>
          <RotateCcw aria-hidden="true" /> ลองโหลดอีกครั้ง
        </button>
      </figure>
    );
  }

  return (
    <figure className="comic-page">
      <img
        src={page.image_path}
        alt={page.alt_text ?? `หน้าการ์ตูน ${page.page_number}`}
        loading={lazy ? 'lazy' : 'eager'}
        decoding="async"
        onError={() => setFailed(true)}
        onLoad={onLoad}
      />
    </figure>
  );
}

function ReaderSettingsDialog({
  activeTab,
  mode,
  isHeaderHidden,
  progressStyle,
  readingDirection,
  theme,
  onClose,
  onFitBoth,
  onSelectMode,
  onSelectHeaderHidden,
  onSelectProgressStyle,
  onSelectReadingDirection,
  onSelectTab,
  onSelectTheme,
}: {
  activeTab: ReaderSettingsTab;
  mode: ReaderMode;
  isHeaderHidden: boolean;
  progressStyle: ReaderProgressStyle;
  readingDirection: ReaderDirection;
  theme: ReaderTheme;
  onClose: () => void;
  onFitBoth: () => void;
  onSelectMode: (mode: ReaderMode) => void;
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
                mode={mode}
                isHeaderHidden={isHeaderHidden}
                progressStyle={progressStyle}
                readingDirection={readingDirection}
                onFitBoth={onFitBoth}
                onSelectMode={onSelectMode}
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
  mode,
  isHeaderHidden,
  progressStyle,
  readingDirection,
  onFitBoth,
  onSelectMode,
  onSelectHeaderHidden,
  onSelectProgressStyle,
  onSelectReadingDirection,
}: {
  mode: ReaderMode;
  isHeaderHidden: boolean;
  progressStyle: ReaderProgressStyle;
  readingDirection: ReaderDirection;
  onFitBoth: () => void;
  onSelectMode: (mode: ReaderMode) => void;
  onSelectHeaderHidden: (isHidden: boolean) => void;
  onSelectProgressStyle: (style: ReaderProgressStyle) => void;
  onSelectReadingDirection: (direction: ReaderDirection) => void;
}) {
  return (
    <div className="reader-settings-groups">
      <SettingsGroup label="Page Display Style">
        <OptionRow
          options={[
            ['page', 'Single Page'],
            ['scroll', 'Long Strip'],
            ['slide', 'Horizontal Slide'],
            ['flip', 'Page Flip'],
          ]}
          value={mode}
          onChange={(value) => onSelectMode(value as ReaderMode)}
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
      <p>Choose a saved reader color theme.</p>
      <div className="reader-theme-picker" role="radiogroup" aria-label="Theme">
        {readerThemeOptions.map((option) => (
          <ThemeOption
            key={option.id}
            description={option.description}
            label={option.label}
            selected={theme === option.id}
            swatches={themeSwatches(readerThemeDefaults[option.id])}
            onSelect={() => onSelectTheme(option.id)}
          />
        ))}
      </div>
    </div>
  );
}

function themeSwatches(palette: ReaderPalette): string[] {
  return [
    palette.readerBackground,
    palette.canvasBackground,
    palette.panelBackground,
    palette.controlSurface,
    palette.primaryText,
    palette.accent,
  ];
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
          aria-pressed={optionValue === value}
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
      aria-checked={selected}
      aria-pressed={selected}
      role="radio"
      onClick={onSelect}
    >
      <span className="reader-theme-option-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      {selected && (
        <Check className="reader-theme-option-check" aria-hidden="true" />
      )}
      <span className="reader-theme-swatches" aria-hidden="true">
        {swatches.map((color, index) => (
          <span key={`${color}-${index}`} style={{ backgroundColor: color }} />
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
