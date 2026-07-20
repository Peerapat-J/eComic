import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildAnalyticsReportRows,
  downloadAnalyticsCsv,
  downloadAnalyticsXlsx,
} from './analyticsExports';
import type {
  AnalyticsBreakdowns,
  AnalyticsOverview,
  DashboardFilters,
} from './dashboardRepository';

const overview: AnalyticsOverview = {
  summary: {
    approximateVisitors: 2,
    sessions: 3,
    pageViews: 7,
    activeSeconds: 180,
    averageActiveSeconds: 60,
    completionRate: 50,
    averageRating: 4,
    ratingCount: 1,
    bounceRate: 20,
  },
  comparison: {
    approximateVisitors: 0,
    sessions: 0,
    pageViews: 0,
    activeSeconds: 0,
    averageActiveSeconds: 0,
    completionRate: 0,
    averageRating: 0,
    ratingCount: 0,
    bounceRate: 0,
  },
  granularity: 'day',
  trend: [
    {
      bucket: '2026-07-20T00:00:00+07:00',
      visitors: 2,
      sessions: 3,
      pageViews: 7,
      activeSeconds: 180,
      completionRate: 50,
      averageRating: 4,
    },
  ],
  comparisonTrend: [],
  newReturning: [],
  funnel: [],
  heatmap: [],
  topContent: [],
};

const breakdowns: AnalyticsBreakdowns = {
  paths: [{ name: '/comic', count: 7 }],
  landingPages: [],
  exitPages: [],
  referrers: [],
  devices: [{ name: 'mobile', count: 3 }],
  operatingSystems: [],
  browsers: [],
  screens: [],
  countries: [{ name: 'TH', count: 3 }],
  readingModes: [],
  ratingDistribution: [],
  pageEngagement: [],
  dropOff: [],
};

const filters: DashboardFilters = {
  from: '2026-07-20T00:00:00.000Z',
  to: '2026-07-21T00:00:00.000Z',
  granularity: 'day',
  comparison: 'previous',
  seriesId: null,
  episodeId: null,
  routeGroup: 'public',
  country: null,
  device: null,
  operatingSystem: null,
  browser: null,
  source: null,
  path: null,
  readingMode: null,
  returning: null,
  completed: null,
  includeBots: false,
};

afterEach(() => vi.restoreAllMocks());

function readBlob(blob: Blob) {
  return new Promise<ArrayBuffer>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe('analytics report exports', () => {
  it('uses the same overview and breakdown values for report rows', () => {
    const rows = buildAnalyticsReportRows(overview, breakdowns);
    expect(rows).toContainEqual({
      section: 'KPI',
      label: 'Sessions',
      value: 3,
    });
    expect(rows).toContainEqual({
      section: 'Route',
      label: '/comic',
      value: 7,
    });
    expect(rows).toContainEqual({
      section: 'Trend',
      period: '2026-07-20T00:00:00+07:00',
      label: 'Page Views',
      value: 7,
    });
  });

  it('creates a UTF-8 CSV and a valid XLSX zip with report and filter sheets', async () => {
    const blobs: Blob[] = [];
    vi.stubGlobal('URL', {
      createObjectURL: (blob: Blob) => {
        blobs.push(blob);
        return 'blob:test';
      },
      revokeObjectURL: vi.fn(),
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const rows = buildAnalyticsReportRows(overview, breakdowns);

    downloadAnalyticsCsv(rows, 'report.csv');
    await downloadAnalyticsXlsx(rows, filters, 'report.xlsx');

    expect(new TextDecoder().decode(await readBlob(blobs[0]))).toContain(
      '"KPI","","Sessions","3"',
    );
    const archive = unzipSync(new Uint8Array(await readBlob(blobs[1])));
    expect(Object.keys(archive)).toContain('xl/worksheets/sheet1.xml');
    expect(Object.keys(archive)).toContain('xl/worksheets/sheet2.xml');
    expect(
      new TextDecoder().decode(archive['xl/worksheets/sheet1.xml']),
    ).toContain('<t>Sessions</t>');
    expect(new TextDecoder().decode(archive['xl/workbook.xml'])).toContain(
      'name="Analytics Report"',
    );
    vi.unstubAllGlobals();
  });
});
