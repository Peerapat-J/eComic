import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext } from '../../lib/auth/authContext';
import type {
  AnalyticsBreakdowns,
  AnalyticsOverview,
  DashboardRepository,
} from './dashboardRepository';
import { DashboardPage } from './DashboardPage';

vi.mock('echarts-for-react', () => ({
  default: ({ option }: { option: unknown }) => (
    <div data-testid="echarts" data-option={JSON.stringify(option)} />
  ),
}));

const overview: AnalyticsOverview = {
  summary: {
    approximateVisitors: 8,
    sessions: 10,
    pageViews: 24,
    activeSeconds: 600,
    averageActiveSeconds: 60,
    completionRate: 70,
    averageRating: 4.5,
    ratingCount: 2,
    bounceRate: 10,
  },
  comparison: {
    approximateVisitors: 4,
    sessions: 5,
    pageViews: 12,
    activeSeconds: 300,
    averageActiveSeconds: 60,
    completionRate: 50,
    averageRating: 4,
    ratingCount: 1,
    bounceRate: 20,
  },
  granularity: 'day',
  trend: [
    {
      bucket: '2026-07-19T00:00:00+07:00',
      visitors: 8,
      sessions: 10,
      pageViews: 24,
      activeSeconds: 600,
      completionRate: 70,
      averageRating: 4.5,
    },
  ],
  comparisonTrend: [],
  newReturning: [
    {
      bucket: '2026-07-19T00:00:00+07:00',
      newVisitors: 6,
      returningVisitors: 2,
    },
  ],
  funnel: [
    { stage: 'started', value: 10 },
    { stage: 'quarter', value: 9 },
    { stage: 'half', value: 8 },
    { stage: 'threeQuarters', value: 7 },
    { stage: 'completed', value: 7 },
  ],
  heatmap: [{ day: 1, hour: 10, value: 4 }],
  topContent: [
    {
      series_id: 'series-1',
      series_title: 'พลังงาน',
      episode_id: 'episode-1',
      episode_title: 'ตอนแรก',
      episode_number: 1,
      sessions: 10,
      completed: 7,
      active_seconds: 600,
      average_rating: 4.5,
    },
  ],
};

const breakdowns: AnalyticsBreakdowns = {
  paths: [{ name: '/series/test', count: 10 }],
  landingPages: [{ name: '/', count: 8 }],
  exitPages: [{ name: '/series/test', count: 7 }],
  referrers: [{ name: 'direct', count: 8 }],
  devices: [{ name: 'mobile', count: 8 }],
  operatingSystems: [{ name: 'Android', count: 8 }],
  browsers: [{ name: 'Chrome', count: 8 }],
  screens: [{ name: 'small', count: 8 }],
  countries: [{ name: 'TH', count: 8 }],
  readingModes: [{ name: 'scroll', count: 8 }],
  ratingDistribution: [{ rating: 5, count: 2 }],
  pageEngagement: [
    {
      series_title: 'พลังงาน',
      episode_title: 'ตอนแรก',
      episode_number: 1,
      page_number: 1,
      active_seconds: 300,
      sessions: 8,
      visible_ratio: 1,
    },
  ],
  dropOff: [
    {
      series_title: 'พลังงาน',
      episode_title: 'ตอนแรก',
      episode_number: 1,
      page_number: 2,
      sessions: 3,
    },
  ],
};

const repository: DashboardRepository = {
  async listSeries() {
    return [
      { id: 'series-1', title: 'พลังงาน' },
      { id: 'series-2', title: 'น้ำ' },
    ];
  },
  async listEpisodes() {
    return [{ id: 'episode-1', title: 'ตอนแรก', episode_number: 1 }];
  },
  async getOverview(filters) {
    return filters.seriesId === 'series-2'
      ? { ...overview, trend: [], funnel: [], heatmap: [], topContent: [] }
      : overview;
  },
  async getBreakdowns() {
    return breakdowns;
  },
  async listSessions() {
    return [];
  },
  async getSessionDetail() {
    throw new Error('not used');
  },
  async revealIp() {
    return null;
  },
  async logExport() {},
};

describe('DashboardPage', () => {
  it('renders KPI trends, five overview charts, and shared filters', async () => {
    render(
      <MemoryRouter>
        <DashboardPage repository={repository} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('70%')).toBeInTheDocument();
    expect(screen.getByText('4.5 / 5')).toBeInTheDocument();
    expect(screen.getByText('Traffic Over Time')).toBeInTheDocument();
    expect(screen.getByText('Reading Funnel')).toBeInTheDocument();
    expect(screen.getByText('Traffic by Time')).toBeInTheDocument();
    expect(screen.getByText('Top Content')).toBeInTheDocument();
    expect(screen.getByText('New vs Returning')).toBeInTheDocument();
    expect(screen.getAllByTestId('echarts').length).toBeGreaterThanOrEqual(11);

    fireEvent.change(screen.getByLabelText('เรื่อง'), {
      target: { value: 'series-2' },
    });
    await waitFor(() =>
      expect(
        screen.getAllByText('ยังไม่มีข้อมูลเพียงพอสำหรับกราฟนี้').length,
      ).toBeGreaterThan(0),
    );
  });

  it('renders meaningful visual charts in traffic, reading, and technology tabs', async () => {
    render(
      <MemoryRouter>
        <DashboardPage repository={repository} />
      </MemoryRouter>,
    );
    await screen.findByText('Traffic Over Time');
    const navigation = screen.getByRole('navigation', {
      name: 'หมวด Dashboard',
    });

    fireEvent.click(
      within(navigation).getByRole('button', { name: 'Traffic' }),
    );
    expect(await screen.findByText('Top Routes')).toBeInTheDocument();
    expect(screen.getByText('Top Landing Pages')).toBeInTheDocument();

    fireEvent.click(
      within(navigation).getByRole('button', { name: 'Reading' }),
    );
    expect(await screen.findByText('Drop-off Curve')).toBeInTheDocument();
    expect(screen.getByText('Rating Distribution')).toBeInTheDocument();

    fireEvent.click(
      within(navigation).getByRole('button', { name: 'Technology' }),
    );
    expect(await screen.findByText('Device Types')).toBeInTheDocument();
    expect(screen.getByText('Countries')).toBeInTheDocument();
  });

  it('opens a session timeline and audits a super-admin raw IP reveal', async () => {
    const revealIp = vi.fn(async () => '203.0.113.42');
    const sessionRepository: DashboardRepository = {
      ...repository,
      async listSessions() {
        return [
          {
            session_id: 'session-12345678',
            visitor_id: 'visitor-1',
            started_at: '2026-07-20T10:00:00Z',
            ended_at: '2026-07-20T10:05:00Z',
            active_seconds: 240,
            page_views: 3,
            landing_path: '/',
            exit_path: '/series/test',
            source: 'direct',
            country_code: 'TH',
            device_type: 'mobile',
            operating_system: 'Android',
            browser: 'Chrome',
            series_title: 'พลังงาน',
            episode_title: 'ตอนแรก',
            completed: true,
            network_observation_id: 'network-1',
            masked_ip: '203.0.113.xxx',
            raw_ip_available: true,
          },
        ];
      },
      async getSessionDetail() {
        return {
          session: {
            id: 'session-12345678',
            startedAt: '2026-07-20T10:00:00Z',
            endedAt: '2026-07-20T10:05:00Z',
            activeSeconds: 240,
            landingPath: '/',
            exitPath: '/series/test',
            countryCode: 'TH',
            deviceType: 'mobile',
            operatingSystem: 'Android',
            browser: 'Chrome',
            source: 'direct',
          },
          timeline: [
            {
              id: 'view-1',
              path: '/series/test',
              startedAt: '2026-07-20T10:01:00Z',
              endedAt: '2026-07-20T10:05:00Z',
              activeSeconds: 180,
              scrollDepth: 100,
            },
          ],
          readerPages: [
            {
              episodeId: 'episode-1',
              pageNumber: 1,
              activeSeconds: 120,
              viewCount: 1,
              visibleRatio: 1,
            },
          ],
        };
      },
      revealIp,
    };
    render(
      <AuthContext.Provider
        value={{
          status: 'ready',
          user: null,
          profile: {
            id: 'admin-1',
            role: 'super_admin',
            display_name: 'Admin',
            created_at: '2026-07-20T00:00:00Z',
            updated_at: '2026-07-20T00:00:00Z',
          },
          signInWithGoogle: vi.fn(),
          signOut: vi.fn(),
        }}
      >
        <MemoryRouter initialEntries={['/?tab=sessions']}>
          <DashboardPage repository={sessionRepository} />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    fireEvent.click(await screen.findByRole('button', { name: 'ดู Timeline' }));
    expect(await screen.findByText('/series/test')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', {
        name: 'เปิดดู IP เต็ม — จะบันทึก Audit Log',
      }),
    );
    expect(await screen.findByText('203.0.113.42')).toBeInTheDocument();
    expect(revealIp).toHaveBeenCalledWith(
      'network-1',
      'เปิดดูจาก Session Explorer',
    );
  });
});
