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
type ReaderDisplayStyle = 'single' | 'long' | 'double' | 'wide';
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
type ReaderPaletteKey = keyof ReaderPalette;
type ReaderThemePalettes = Record<ReaderTheme, ReaderPalette>;

const modeStorageKey = 'ecomic.reader-mode';
const themeStorageKey = 'ecomic.reader-theme';
const themePalettesStorageKey = 'ecomic.reader-theme-palettes';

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

const readerPaletteFields: Array<{
  key: ReaderPaletteKey;
  label: string;
  description: string;
}> = [
  {
    key: 'readerBackground',
    label: 'Reader background',
    description: 'Outside the comic canvas',
  },
  {
    key: 'canvasBackground',
    label: 'Canvas background',
    description: 'Behind the comic pages',
  },
  {
    key: 'panelBackground',
    label: 'Panel / modal',
    description: 'Reader panel and settings surface',
  },
  {
    key: 'controlSurface',
    label: 'Control surface',
    description: 'Default button background',
  },
  {
    key: 'controlHover',
    label: 'Control hover',
    description: 'Hover and focus background',
  },
  {
    key: 'border',
    label: 'Border / separator',
    description: 'Lines, borders, and dividers',
  },
  {
    key: 'primaryText',
    label: 'Primary text',
    description: 'Main labels and values',
  },
  {
    key: 'mutedText',
    label: 'Muted text',
    description: 'Secondary labels and hints',
  },
  {
    key: 'accent',
    label: 'Accent',
    description: 'Series title and selected accents',
  },
  {
    key: 'selectedControl',
    label: 'Selected control',
    description: 'Selected buttons and setting tabs',
  },
  {
    key: 'selectedText',
    label: 'Selected text',
    description: 'Text on selected controls',
  },
  {
    key: 'overlay',
    label: 'Overlay',
    description: 'Background behind Reader Settings',
  },
];

const readerPaletteKeys = Object.keys(
  readerThemeDefaults.default,
) as ReaderPaletteKey[];

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
}

function isReaderTheme(value: string | null): value is ReaderTheme {
  return readerThemeOptions.some((theme) => theme.id === value);
}

function readStoredThemePalettes(): ReaderThemePalettes {
  const storedPalettes = window.localStorage.getItem(themePalettesStorageKey);
  if (!storedPalettes) {
    return readerThemeDefaults;
  }

  try {
    const parsed: unknown = JSON.parse(storedPalettes);
    if (!parsed || typeof parsed !== 'object') {
      return readerThemeDefaults;
    }

    const stored = parsed as Record<string, unknown>;

    return readerThemeOptions.reduce(
      (palettes, { id }) => ({
        ...palettes,
        [id]: mergePalette(readerThemeDefaults[id], stored[id]),
      }),
      {} as ReaderThemePalettes,
    );
  } catch {
    return readerThemeDefaults;
  }
}

function mergePalette(
  fallback: ReaderPalette,
  savedPalette: unknown,
): ReaderPalette {
  if (!savedPalette || typeof savedPalette !== 'object') {
    return fallback;
  }

  const savedColors = savedPalette as Record<string, unknown>;
  return readerPaletteKeys.reduce(
    (palette, key) => ({
      ...palette,
      [key]: isHexColor(savedColors[key]) ? savedColors[key] : fallback[key],
    }),
    fallback,
  );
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
    return isReaderTheme(storedTheme) ? storedTheme : 'default';
  });
  const [themePalettes, setThemePalettes] = useState<ReaderThemePalettes>(
    readStoredThemePalettes,
  );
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
    window.localStorage.setItem(
      themePalettesStorageKey,
      JSON.stringify(themePalettes),
    );
  }, [themePalettes]);

  useEffect(() => {
    if (!isSettingsDialogOpen) {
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
  }, [isSettingsDialogOpen]);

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
  const updateThemeColor = (
    targetTheme: ReaderTheme,
    color: ReaderPaletteKey,
    value: string,
  ) => {
    if (!isHexColor(value)) {
      return;
    }

    setThemePalettes((current) => ({
      ...current,
      [targetTheme]: {
        ...current[targetTheme],
        [color]: value.toUpperCase(),
      },
    }));
  };
  const resetThemePalette = (targetTheme: ReaderTheme) => {
    setThemePalettes((current) => ({
      ...current,
      [targetTheme]: readerThemeDefaults[targetTheme],
    }));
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
      style={readerPaletteStyle(themePalettes[theme])}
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
          themePalettes={themePalettes}
          onClose={() => setIsSettingsDialogOpen(false)}
          onSelectDisplayStyle={selectDisplayStyle}
          onSelectHeaderHidden={setIsHeaderHidden}
          onSelectProgressStyle={setProgressStyle}
          onSelectReadingDirection={setReadingDirection}
          onSelectTab={setSettingsTab}
          onSelectTheme={setTheme}
          onResetTheme={resetThemePalette}
          onUpdateThemeColor={updateThemeColor}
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
  themePalettes,
  onClose,
  onFitBoth,
  onSelectDisplayStyle,
  onSelectHeaderHidden,
  onSelectProgressStyle,
  onSelectReadingDirection,
  onSelectTab,
  onSelectTheme,
  onResetTheme,
  onUpdateThemeColor,
}: {
  activeTab: ReaderSettingsTab;
  displayStyle: ReaderDisplayStyle;
  isHeaderHidden: boolean;
  progressStyle: ReaderProgressStyle;
  readingDirection: ReaderDirection;
  theme: ReaderTheme;
  themePalettes: ReaderThemePalettes;
  onClose: () => void;
  onFitBoth: () => void;
  onSelectDisplayStyle: (style: ReaderDisplayStyle) => void;
  onSelectHeaderHidden: (isHidden: boolean) => void;
  onSelectProgressStyle: (style: ReaderProgressStyle) => void;
  onSelectReadingDirection: (direction: ReaderDirection) => void;
  onSelectTab: (tab: ReaderSettingsTab) => void;
  onSelectTheme: (theme: ReaderTheme) => void;
  onResetTheme: (theme: ReaderTheme) => void;
  onUpdateThemeColor: (
    theme: ReaderTheme,
    color: ReaderPaletteKey,
    value: string,
  ) => void;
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
              <ThemeSettings
                theme={theme}
                palettes={themePalettes}
                onResetTheme={onResetTheme}
                onSelectTheme={onSelectTheme}
                onUpdateThemeColor={onUpdateThemeColor}
              />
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
  palettes,
  onResetTheme,
  onSelectTheme,
  onUpdateThemeColor,
}: {
  theme: ReaderTheme;
  palettes: ReaderThemePalettes;
  onResetTheme: (theme: ReaderTheme) => void;
  onSelectTheme: (theme: ReaderTheme) => void;
  onUpdateThemeColor: (
    theme: ReaderTheme,
    color: ReaderPaletteKey,
    value: string,
  ) => void;
}) {
  const palette = palettes[theme];
  const selectedTheme = readerThemeOptions.find(
    (option) => option.id === theme,
  );

  return (
    <div className="reader-theme-settings">
      <p>Choose a theme, then adjust its saved colors.</p>
      <div className="reader-theme-picker" role="radiogroup" aria-label="Theme">
        {readerThemeOptions.map((option) => (
          <ThemeOption
            key={option.id}
            description={option.description}
            label={option.label}
            selected={theme === option.id}
            swatches={themeSwatches(palettes[option.id])}
            onSelect={() => onSelectTheme(option.id)}
          />
        ))}
      </div>
      <section className="reader-theme-editor" aria-label="Theme colors">
        <div className="reader-theme-editor-heading">
          <div>
            <h3>Editing {selectedTheme?.label}</h3>
            <p>Changes apply to this reader immediately.</p>
          </div>
          <button type="button" onClick={() => onResetTheme(theme)}>
            Reset Theme
          </button>
        </div>
        <div className="reader-theme-color-list">
          {readerPaletteFields.map(({ key, label, description }) => (
            <ThemeColorField
              key={`${theme}-${key}-${palette[key]}`}
              description={description}
              label={label}
              value={palette[key]}
              onChange={(value) => onUpdateThemeColor(theme, key, value)}
            />
          ))}
        </div>
      </section>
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

function ThemeColorField({
  description,
  label,
  value,
  onChange,
}: {
  description: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="reader-theme-color-field" title={description}>
      <span className="reader-theme-color-copy">
        <strong>{label}</strong>
        <small>{description}</small>
      </span>
      <span className="reader-theme-color-inputs">
        <span
          className="reader-theme-color-swatch"
          style={{ '--reader-theme-swatch': value } as CSSProperties}
        >
          <input
            aria-label={`${label} color picker`}
            type="color"
            value={value}
            onChange={(event) => onChange(event.target.value)}
          />
        </span>
        <input
          key={value}
          aria-label={`${label} hex`}
          defaultValue={value}
          inputMode="text"
          maxLength={7}
          type="text"
          onBlur={(event) => onChange(event.target.value)}
        />
      </span>
    </label>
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
