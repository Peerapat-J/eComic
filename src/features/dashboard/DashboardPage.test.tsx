import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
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
  paths: [],
  landingPages: [],
  exitPages: [],
  referrers: [],
  devices: [{ name: 'mobile', count: 8 }],
  operatingSystems: [],
  browsers: [],
  screens: [],
  countries: [{ name: 'TH', count: 8 }],
  readingModes: [],
  ratingDistribution: [],
  pageEngagement: [],
  dropOff: [],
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
});
