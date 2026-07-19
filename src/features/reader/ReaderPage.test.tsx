import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { ContentRepository } from '../../lib/content/contentRepository';
import { ReaderPage } from './ReaderPage';
import type { ReaderAnalyticsRepository } from './readerAnalytics';

let ratingSummary = { averageRating: 0, ratingCount: 0 };
const analyticsRepository: ReaderAnalyticsRepository = {
  startSession: async () => undefined,
  recordProgress: async () => undefined,
  endSession: async () => undefined,
  endSessionOnPageExit: () => undefined,
  getRatingSummary: async () => ratingSummary,
  upsertRating: async ({ rating }) => {
    ratingSummary = { averageRating: rating, ratingCount: 1 };
  },
};
const requestFullscreen = vi.fn(async () => undefined);

function mockReaderViewport(matchesMobile: boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: query === '(max-width: 700px)' && matchesMobile,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

const repository: ContentRepository = {
  async listPublishedSeries() {
    return [
      {
        id: 'energy-school-mission',
        slug: 'energy-school-mission',
        title: 'ห้องเรียนประหยัดพลังงาน',
        description: null,
        cover_image_path: null,
        display_order: 1,
      },
    ];
  },
  async listPublishedEpisodes() {
    return [
      {
        id: 'air-28',
        series_id: 'energy-school-mission',
        slug: 'why-is-the-air-conditioner-still-28',
        title: 'ทำไมแอร์ยังขึ้น 28°C!?',
        description: null,
        cover_image_path: null,
        episode_number: 1,
        display_order: 1,
      },
    ];
  },
  async listPublishedEpisodePages() {
    return [
      {
        id: 'page-1',
        episode_id: 'air-28',
        image_path: '/page-1.png',
        alt_text: 'หน้าหนึ่ง',
        page_number: 1,
      },
      {
        id: 'page-2',
        episode_id: 'air-28',
        image_path: '/page-2.png',
        alt_text: 'หน้าสอง',
        page_number: 2,
      },
    ];
  },
};

const longStripRepository: ContentRepository = {
  ...repository,
  async listPublishedEpisodePages() {
    return Array.from({ length: 4 }, (_, index) => ({
      id: `page-${index + 1}`,
      episode_id: 'air-28',
      image_path: `/page-${index + 1}.png`,
      alt_text: `หน้าที่ ${index + 1}`,
      page_number: index + 1,
    }));
  },
};

const multiEpisodeRepository: ContentRepository = {
  ...repository,
  async listPublishedEpisodes() {
    return [
      {
        id: 'air-28',
        series_id: 'energy-school-mission',
        slug: 'why-is-the-air-conditioner-still-28',
        title: 'ทำไมแอร์ยังขึ้น 28°C!?',
        description: null,
        cover_image_path: null,
        episode_number: 1,
        display_order: 1,
      },
      {
        id: 'close-air-correctly',
        series_id: 'energy-school-mission',
        slug: 'close-air-correctly',
        title: 'ปิดแอร์ให้ถูกลำดับ',
        description: null,
        cover_image_path: null,
        episode_number: 2,
        display_order: 2,
      },
    ];
  },
};

describe('ReaderPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockReaderViewport(false);
    ratingSummary = { averageRating: 0, ratingCount: 0 };
    requestFullscreen.mockClear();
    Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', {
      configurable: true,
      value: requestFullscreen,
    });
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: vi.fn(async () => undefined),
    });
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      value: null,
    });
    Object.defineProperty(window, 'innerHeight', {
      configurable: true,
      value: 768,
    });
    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 0,
    });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
      configurable: true,
      value: 2000,
    });
    Object.defineProperty(document.body, 'scrollHeight', {
      configurable: true,
      value: 2000,
    });
  });

  it('keeps the current page while changing modes', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28',
        ]}
      >
        <Routes>
          <Route
            path="/series/:seriesSlug/episodes/:episodeSlug"
            element={
              <ReaderPage
                repository={repository}
                analyticsRepository={analyticsRepository}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Chapter 1' });
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '1',
    );
    expect(
      screen.getByRole('link', { name: 'ห้องเรียนประหยัดพลังงาน' }),
    ).toHaveAttribute('href', '/');
    expect(
      screen.queryByRole('button', { name: 'Report Chapter' }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(
      screen.getByRole('img', { name: 'หน้าหนึ่ง' }).closest('.reader-stage'),
    ).toHaveStyle('--reader-zoom: 1.1');
    fireEvent.click(screen.getByRole('button', { name: 'Enter fullscreen' }));
    expect(requestFullscreen).toHaveBeenCalledOnce();
    fireEvent.error(screen.getByRole('img', { name: 'หน้าหนึ่ง' }));
    expect(
      screen.getByRole('alert', { name: /โหลดภาพหน้าที่ 1 ไม่สำเร็จ/ }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ลองโหลดอีกครั้ง/ }));
    expect(screen.getByRole('img', { name: 'หน้าหนึ่ง' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Rate 4 stars' }));
    expect(
      screen.getByRole('button', { name: 'Rate 4 stars' }),
    ).toHaveAttribute('aria-pressed', 'true');
    [1, 2, 3, 4].forEach((value) => {
      expect(
        screen.getByRole('button', {
          name: `Rate ${value} star${value === 1 ? '' : 's'}`,
        }),
      ).toHaveClass('is-selected');
    });
    expect(
      screen.getByRole('button', { name: 'Rate 5 stars' }),
    ).not.toHaveClass('is-selected');
    await waitFor(() => {
      expect(screen.getByText('4.0 / 5 · 1 rating')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'หน้าถัดไป' }));
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('2');
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '2',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Page' }));
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('2');
    fireEvent.click(screen.getByRole('option', { name: '1' }));
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');

    fireEvent.click(screen.getByRole('button', { name: 'Close reader panel' }));
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Open reader panel' }));
    expect(screen.getByRole('complementary')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reader Settings' }));
    const settingsDialog = screen.getByRole('dialog', {
      name: 'Reader Settings',
    });
    expect(settingsDialog).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');
    fireEvent.click(
      within(settingsDialog).getByRole('button', { name: 'Theme' }),
    );
    fireEvent.click(
      within(settingsDialog).getByRole('radio', { name: 'GitHub Dark' }),
    );
    const reader = screen.getByRole('main');
    expect(reader).toHaveAttribute('data-reader-theme', 'github-dark');
    expect(reader.style.getPropertyValue('--reader-bg')).toBe('#0D1117');
    expect(
      within(settingsDialog).queryByRole('textbox', {
        name: 'Reader background hex',
      }),
    ).not.toBeInTheDocument();
    expect(
      within(settingsDialog).queryByRole('button', { name: 'Reset Theme' }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');
    fireEvent.click(
      within(settingsDialog).getByRole('button', { name: 'Page Layout' }),
    );
    fireEvent.click(
      within(settingsDialog).getByRole('button', { name: 'Page Flip' }),
    );
    expect(screen.getByRole('main')).toHaveClass('reader-page--flip');
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');
    expect(
      within(settingsDialog).getByRole('button', { name: 'Normal' }),
    ).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(
      within(settingsDialog).getByRole('button', { name: 'Hidden' }),
    );
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    fireEvent.click(
      within(settingsDialog).getByRole('button', { name: 'Right To Left' }),
    );
    fireEvent.click(
      within(settingsDialog).getByRole('button', {
        name: 'Close reader settings',
      }),
    );
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('2');
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');
  });

  it('navigates between published chapters', async () => {
    render(
      <MemoryRouter
        initialEntries={[
          '/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28',
        ]}
      >
        <Routes>
          <Route
            path="/series/:seriesSlug/episodes/:episodeSlug"
            element={
              <ReaderPage
                repository={multiEpisodeRepository}
                analyticsRepository={analyticsRepository}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Chapter 1' });
    expect(screen.getByRole('button', { name: 'ตอนก่อนหน้า' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'ตอนถัดไป' }));
    await screen.findByRole('heading', { name: 'Chapter 2' });
    expect(screen.getByRole('button', { name: 'ตอนก่อนหน้า' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'ตอนถัดไป' })).toBeDisabled();
  });

  it('uses compact controls and a dismissible drawer on mobile', async () => {
    mockReaderViewport(true);
    render(
      <MemoryRouter
        initialEntries={[
          '/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28',
        ]}
      >
        <Routes>
          <Route
            path="/series/:seriesSlug/episodes/:episodeSlug"
            element={
              <ReaderPage
                repository={repository}
                analyticsRepository={analyticsRepository}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    const quickControls = await screen.findByRole('banner', {
      name: 'Reader quick controls',
    });
    expect(quickControls).toHaveTextContent('Ch. 1');
    expect(quickControls).toHaveTextContent('Pg. 1 / 2');
    expect(
      screen.queryByRole('dialog', { name: 'Reader panel' }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open reader menu' }));
    expect(
      screen.getByRole('dialog', { name: 'Reader panel' }),
    ).toBeInTheDocument();
    expect(document.body.style.overflow).toBe('hidden');
    expect(
      screen.getByRole('button', { name: 'Close reader panel' }),
    ).toHaveFocus();

    fireEvent.keyDown(window, { key: 'Escape' });
    await screen.findByRole('banner', { name: 'Reader quick controls' });
    expect(document.body.style.overflow).toBe('');

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 80,
    });
    fireEvent.scroll(window);
    expect(
      screen.getByRole('banner', { name: 'Reader quick controls' }),
    ).toHaveClass('reader-compact-header--hidden');
    fireEvent.click(screen.getByRole('region', { name: 'Comic pages' }));
    expect(
      screen.getByRole('banner', { name: 'Reader quick controls' }),
    ).not.toHaveClass('reader-compact-header--hidden');

    fireEvent.click(screen.getByRole('button', { name: 'Open page selector' }));
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');
    fireEvent.click(screen.getByRole('option', { name: '2' }));
    await screen.findByRole('banner', { name: 'Reader quick controls' });
    expect(
      screen.getByRole('button', { name: 'Open page selector' }),
    ).toHaveTextContent('Pg. 2 / 2');
    expect(document.body.style.overflow).toBe('');
  });

  it('marks the final long-strip page complete at the bottom of the document', async () => {
    window.localStorage.setItem('ecomic.reader-mode', 'scroll');
    render(
      <MemoryRouter
        initialEntries={[
          '/series/energy-school-mission/episodes/why-is-the-air-conditioner-still-28',
        ]}
      >
        <Routes>
          <Route
            path="/series/:seriesSlug/episodes/:episodeSlug"
            element={
              <ReaderPage
                repository={longStripRepository}
                analyticsRepository={analyticsRepository}
              />
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    await screen.findByRole('heading', { name: 'Chapter 1' });
    expect(screen.getByRole('progressbar')).toHaveAttribute(
      'aria-valuenow',
      '1',
    );

    const pageContainers = Array.from(
      document.querySelectorAll<HTMLElement>('[data-reader-page-index]'),
    );
    pageContainers.forEach((page, index) => {
      const top = (index - 1) * 800 - 100;
      page.getBoundingClientRect = vi.fn(() => ({
        bottom: top + 800,
        height: 800,
        left: 0,
        right: 600,
        top,
        width: 600,
        x: 0,
        y: top,
        toJSON: () => ({}),
      }));
    });
    fireEvent.load(screen.getByRole('img', { name: 'หน้าที่ 1' }));
    expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent('1');

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 120,
    });
    fireEvent.load(screen.getByRole('img', { name: 'หน้าที่ 2' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent(
        '2',
      );
    });

    Object.defineProperty(window, 'scrollY', {
      configurable: true,
      value: 1232,
    });
    fireEvent.scroll(window);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Page' })).toHaveTextContent(
        '4',
      );
      expect(screen.getByRole('progressbar')).toHaveAttribute(
        'aria-valuenow',
        '4',
      );
    });
    expect(screen.getByRole('progressbar').firstElementChild).toHaveStyle(
      'width: 100%',
    );
  });
});
