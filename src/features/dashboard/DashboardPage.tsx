import { useEffect, useMemo, useRef, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { Link, useSearchParams } from 'react-router-dom';
import { AnalyticsChart, type ChartTable } from './AnalyticsChart';
import { chartColors, sharedChartStyle } from './dashboardChartTheme';
import {
  ReadingAnalyticsTab,
  TechnologyAnalyticsTab,
  TrafficAnalyticsTab,
} from './DashboardDetailTabs';
import {
  ReportsAnalyticsTab,
  SessionExplorerTab,
} from './DashboardSessionsReports';
import {
  createDashboardRepository,
  type AnalyticsBreakdowns,
  type AnalyticsOverview,
  type DashboardFilters,
  type DashboardRepository,
  type TopContentMetric,
} from './dashboardRepository';

type DashboardState =
  | { status: 'loading' }
  | {
      status: 'ready';
      overview: AnalyticsOverview;
      breakdowns: AnalyticsBreakdowns;
    }
  | { status: 'error'; message: string };

type TrafficMetric = 'visitors' | 'sessions' | 'pageViews' | 'activeSeconds';
type ContentMetric =
  'sessions' | 'completed' | 'active_seconds' | 'average_rating';

const tabs = [
  ['overview', 'Overview'],
  ['traffic', 'Traffic'],
  ['reading', 'Reading'],
  ['technology', 'Technology'],
  ['sessions', 'Sessions'],
  ['reports', 'Reports'],
] as const;

function formatInputDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDays(value: string, days: number) {
  const date = new Date(`${value}T12:00:00+07:00`);
  date.setDate(date.getDate() + days);
  return formatInputDate(date);
}

function defaultDateRange() {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 29);
  return { from: formatInputDate(start), to: formatInputDate(end) };
}

function formatDuration(seconds: number) {
  if (seconds < 60)
    return `${Math.round(seconds).toLocaleString('th-TH')} วินาที`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes.toLocaleString('th-TH')} นาที`;
  return `${(minutes / 60).toLocaleString('th-TH', { maximumFractionDigits: 1 })} ชม.`;
}

function formatBucket(value: string, granularity: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    ...(granularity === 'hour' ? { hour: '2-digit' as const } : {}),
    ...(granularity === 'month' ? { year: '2-digit' as const } : {}),
  }).format(date);
}

function percentChange(current: number, comparison: number) {
  if (!comparison) return current ? null : 0;
  return ((current - comparison) / Math.abs(comparison)) * 100;
}

function axisStyle() {
  return {
    axisLine: { lineStyle: { color: chartColors.grid } },
    axisTick: { show: false },
    axisLabel: { color: chartColors.muted },
    splitLine: { lineStyle: { color: chartColors.grid, opacity: 0.65 } },
  };
}

function toRpcFilters(
  values: ReturnType<typeof readFilterValues>,
): DashboardFilters {
  return {
    from: new Date(`${values.from}T00:00:00+07:00`).toISOString(),
    to: new Date(`${addDays(values.to, 1)}T00:00:00+07:00`).toISOString(),
    granularity: values.granularity,
    comparison: values.comparison,
    seriesId: values.seriesId,
    episodeId: values.episodeId,
    routeGroup: values.routeGroup,
    country: values.country,
    device: values.device,
    operatingSystem: values.operatingSystem,
    browser: values.browser,
    source: values.source,
    path: values.path,
    readingMode: values.readingMode,
    returning: values.returning,
    completed: values.completed,
    includeBots: values.includeBots,
  };
}

function readFilterValues(searchParams: URLSearchParams) {
  const defaults = defaultDateRange();
  const booleanFilter = (name: string) => {
    const value = searchParams.get(name);
    return value === 'true' ? true : value === 'false' ? false : null;
  };
  return {
    from: searchParams.get('from') ?? defaults.from,
    to: searchParams.get('to') ?? defaults.to,
    granularity: (searchParams.get('granularity') ??
      'auto') as DashboardFilters['granularity'],
    comparison: (searchParams.get('comparison') ??
      'previous') as DashboardFilters['comparison'],
    seriesId: searchParams.get('series'),
    episodeId: searchParams.get('episode'),
    routeGroup: (searchParams.get('routes') ??
      'public') as DashboardFilters['routeGroup'],
    country: searchParams.get('country'),
    device: searchParams.get('device'),
    operatingSystem: searchParams.get('os'),
    browser: searchParams.get('browser'),
    source: searchParams.get('source'),
    path: searchParams.get('path'),
    readingMode: searchParams.get('mode'),
    returning: booleanFilter('returning'),
    completed: booleanFilter('completed'),
    includeBots: searchParams.get('bots') === 'true',
    tab: searchParams.get('tab') ?? 'overview',
  };
}

export function DashboardPage({
  repository,
}: {
  repository?: DashboardRepository;
}) {
  const storedRepository = useRef<DashboardRepository | null>(null);
  const dashboardRepository =
    repository ?? (storedRepository.current ??= createDashboardRepository());
  const [searchParams, setSearchParams] = useSearchParams();
  const values = useMemo(() => readFilterValues(searchParams), [searchParams]);
  const filters = useMemo(() => toRpcFilters(values), [values]);
  const [series, setSeries] = useState<{ id: string; title: string }[]>([]);
  const [episodes, setEpisodes] = useState<
    Array<{ id: string; title: string; episode_number: number }>
  >([]);
  const [state, setState] = useState<DashboardState>({ status: 'loading' });
  const [reloadKey, setReloadKey] = useState(0);
  const [trafficMetric, setTrafficMetric] = useState<TrafficMetric>('sessions');
  const [contentMetric, setContentMetric] = useState<ContentMetric>('sessions');

  function updateParams(updates: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (!value) next.delete(key);
      else next.set(key, value);
    });
    setSearchParams(next, { replace: true });
  }

  useEffect(() => {
    let cancelled = false;
    void dashboardRepository
      .listSeries()
      .then((items) => !cancelled && setSeries(items))
      .catch(() => !cancelled && setSeries([]));
    return () => {
      cancelled = true;
    };
  }, [dashboardRepository]);

  useEffect(() => {
    let cancelled = false;
    void dashboardRepository
      .listEpisodes(values.seriesId)
      .then((items) => !cancelled && setEpisodes(items))
      .catch(() => !cancelled && setEpisodes([]));
    return () => {
      cancelled = true;
    };
  }, [dashboardRepository, values.seriesId]);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    void Promise.all([
      dashboardRepository.getOverview(filters),
      dashboardRepository.getBreakdowns(filters),
    ])
      .then(
        ([overview, breakdowns]) =>
          !cancelled && setState({ status: 'ready', overview, breakdowns }),
      )
      .catch(
        (error) =>
          !cancelled &&
          setState({
            status: 'error',
            message:
              error instanceof Error ? error.message : 'โหลดข้อมูลไม่สำเร็จ',
          }),
      );
    return () => {
      cancelled = true;
    };
  }, [dashboardRepository, filters, reloadKey]);

  const breakdowns = state.status === 'ready' ? state.breakdowns : null;
  function applyPreset(
    preset: 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'fiscal',
  ) {
    const today = new Date();
    let from = new Date(today);
    let to = new Date(today);
    if (preset === 'yesterday') {
      from.setDate(from.getDate() - 1);
      to = new Date(from);
    } else if (preset === '7d') {
      from.setDate(from.getDate() - 6);
    } else if (preset === '30d') {
      from.setDate(from.getDate() - 29);
    } else if (preset === 'month') {
      from = new Date(today.getFullYear(), today.getMonth(), 1);
    } else if (preset === 'fiscal') {
      const startYear =
        today.getMonth() >= 9 ? today.getFullYear() : today.getFullYear() - 1;
      from = new Date(startYear, 9, 1);
    }
    updateParams({ from: formatInputDate(from), to: formatInputDate(to) });
  }

  return (
    <main className="dashboard-page app-shell">
      <header className="dashboard-page__header app-page-header">
        <div>
          <p className="admin-eyebrow app-eyebrow">Visual Analytics</p>
          <h1>ภาพรวมการใช้งาน</h1>
          <p>
            วิเคราะห์ผู้เข้าชมโดยประมาณ เส้นทาง และพฤติกรรมการอ่าน · เวลา
            Asia/Bangkok
          </p>
        </div>
        <Link className="secondary-button app-button" to="/admin">
          กลับศูนย์ควบคุม
        </Link>
      </header>

      <section className="analytics-filter-bar" aria-label="ตัวกรองรายงาน">
        <div className="analytics-presets" aria-label="ช่วงเวลาที่ใช้บ่อย">
          {[
            ['today', 'วันนี้'],
            ['yesterday', 'เมื่อวาน'],
            ['7d', '7 วัน'],
            ['30d', '30 วัน'],
            ['month', 'เดือนนี้'],
            ['fiscal', 'ปีงบประมาณ'],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() =>
                applyPreset(key as Parameters<typeof applyPreset>[0])
              }
            >
              {label}
            </button>
          ))}
        </div>

        <div className="analytics-filter-grid">
          <Filter label="เริ่มวันที่">
            <input
              className="app-control"
              type="date"
              value={values.from}
              max={values.to}
              onChange={(event) => updateParams({ from: event.target.value })}
            />
          </Filter>
          <Filter label="สิ้นสุดวันที่">
            <input
              className="app-control"
              type="date"
              value={values.to}
              min={values.from}
              onChange={(event) => updateParams({ to: event.target.value })}
            />
          </Filter>
          <Filter label="ความละเอียด">
            <select
              className="app-control"
              value={values.granularity}
              onChange={(event) =>
                updateParams({ granularity: event.target.value })
              }
            >
              <option value="auto">Auto</option>
              <option value="hour">Hour</option>
              <option value="day">Day</option>
              <option value="week">Week</option>
              <option value="month">Month</option>
            </select>
          </Filter>
          <Filter label="เปรียบเทียบกับ">
            <select
              className="app-control"
              value={values.comparison}
              onChange={(event) =>
                updateParams({ comparison: event.target.value })
              }
            >
              <option value="previous">ช่วงก่อนหน้า</option>
              <option value="year">ปีก่อน</option>
              <option value="none">ไม่เปรียบเทียบ</option>
            </select>
          </Filter>
          <Filter label="เรื่อง">
            <select
              className="app-control"
              value={values.seriesId ?? ''}
              onChange={(event) =>
                updateParams({ series: event.target.value, episode: null })
              }
            >
              <option value="">ทุกเรื่อง</option>
              {series.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
          </Filter>
          <Filter label="ตอน">
            <select
              className="app-control"
              value={values.episodeId ?? ''}
              onChange={(event) =>
                updateParams({ episode: event.target.value })
              }
            >
              <option value="">ทุกตอน</option>
              {episodes.map((item) => (
                <option key={item.id} value={item.id}>
                  EP. {item.episode_number} · {item.title}
                </option>
              ))}
            </select>
          </Filter>
          <Filter label="อุปกรณ์">
            <select
              className="app-control"
              value={values.device ?? ''}
              onChange={(event) => updateParams({ device: event.target.value })}
            >
              <option value="">ทุกอุปกรณ์</option>
              {breakdowns?.devices.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </Filter>
          <Filter label="ประเทศ">
            <select
              className="app-control"
              value={values.country ?? ''}
              onChange={(event) =>
                updateParams({ country: event.target.value })
              }
            >
              <option value="">ทุกประเทศ</option>
              {breakdowns?.countries.map((item) => (
                <option key={item.name} value={item.name}>
                  {item.name}
                </option>
              ))}
            </select>
          </Filter>
        </div>
        <details className="analytics-advanced-filters">
          <summary>ตัวกรองเพิ่มเติม</summary>
          <div className="analytics-filter-grid">
            <Filter label="Route">
              <select
                className="app-control"
                value={values.path ?? ''}
                onChange={(event) => updateParams({ path: event.target.value })}
              >
                <option value="">ทุก route</option>
                {breakdowns?.paths.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Filter>
            <Filter label="กลุ่ม Route">
              <select
                className="app-control"
                value={values.routeGroup}
                onChange={(event) =>
                  updateParams({ routes: event.target.value })
                }
              >
                <option value="public">Public</option>
                <option value="admin">Admin</option>
                <option value="auth">Auth</option>
                <option value="all">ทั้งหมด</option>
              </select>
            </Filter>
            <Filter label="ระบบปฏิบัติการ">
              <select
                className="app-control"
                value={values.operatingSystem ?? ''}
                onChange={(event) => updateParams({ os: event.target.value })}
              >
                <option value="">ทุกระบบ</option>
                {breakdowns?.operatingSystems.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Filter>
            <Filter label="Browser">
              <select
                className="app-control"
                value={values.browser ?? ''}
                onChange={(event) =>
                  updateParams({ browser: event.target.value })
                }
              >
                <option value="">ทุก browser</option>
                {breakdowns?.browsers.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Filter>
            <Filter label="Source">
              <select
                className="app-control"
                value={values.source ?? ''}
                onChange={(event) =>
                  updateParams({ source: event.target.value })
                }
              >
                <option value="">ทุกแหล่งที่มา</option>
                {breakdowns?.referrers.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Filter>
            <Filter label="รูปแบบการอ่าน">
              <select
                className="app-control"
                value={values.readingMode ?? ''}
                onChange={(event) => updateParams({ mode: event.target.value })}
              >
                <option value="">ทุกรูปแบบ</option>
                {breakdowns?.readingModes.map((item) => (
                  <option key={item.name} value={item.name}>
                    {item.name}
                  </option>
                ))}
              </select>
            </Filter>
            <Filter label="ผู้เข้าชม">
              <select
                className="app-control"
                value={
                  values.returning === null ? '' : String(values.returning)
                }
                onChange={(event) =>
                  updateParams({ returning: event.target.value })
                }
              >
                <option value="">ใหม่และกลับมา</option>
                <option value="false">ผู้เข้าชมใหม่</option>
                <option value="true">กลับมาอ่าน</option>
              </select>
            </Filter>
            <Filter label="สถานะการอ่าน">
              <select
                className="app-control"
                value={
                  values.completed === null ? '' : String(values.completed)
                }
                onChange={(event) =>
                  updateParams({ completed: event.target.value })
                }
              >
                <option value="">ทั้งหมด</option>
                <option value="true">อ่านจบ</option>
                <option value="false">ยังไม่จบ</option>
              </select>
            </Filter>
          </div>
          <button
            className="analytics-clear-filters"
            type="button"
            onClick={() =>
              updateParams({
                path: null,
                routes: null,
                series: null,
                episode: null,
                device: null,
                country: null,
                os: null,
                browser: null,
                source: null,
                mode: null,
                returning: null,
                completed: null,
                bots: null,
              })
            }
          >
            ล้างตัวกรองมิติ
          </button>
        </details>
        <label className="analytics-bot-filter">
          <input
            type="checkbox"
            checked={values.includeBots}
            onChange={(event) =>
              updateParams({ bots: String(event.target.checked) })
            }
          />
          รวม traffic ที่ตรวจพบว่าเป็น bot
        </label>
      </section>

      <nav className="analytics-tabs" aria-label="หมวด Dashboard">
        {tabs.map(([key, label]) => (
          <button
            key={key}
            type="button"
            className={values.tab === key ? 'is-active' : ''}
            aria-current={values.tab === key ? 'page' : undefined}
            onClick={() =>
              updateParams({ tab: key === 'overview' ? null : key })
            }
          >
            {label}
          </button>
        ))}
      </nav>

      {state.status === 'loading' && <DashboardLoading />}
      {state.status === 'error' && (
        <div
          className="dashboard-status dashboard-status--error app-status app-status--error"
          role="alert"
        >
          <strong>โหลด Dashboard ไม่สำเร็จ</strong>
          <span>{state.message}</span>
          <button type="button" onClick={() => setReloadKey((key) => key + 1)}>
            ลองใหม่
          </button>
        </div>
      )}
      {state.status === 'ready' && values.tab === 'overview' && (
        <OverviewTab
          overview={state.overview}
          trafficMetric={trafficMetric}
          setTrafficMetric={setTrafficMetric}
          contentMetric={contentMetric}
          setContentMetric={setContentMetric}
          comparisonEnabled={values.comparison !== 'none'}
          onSelectContent={(item) =>
            updateParams({ series: item.series_id, episode: item.episode_id })
          }
          onExport={() => dashboardRepository.logExport('png', filters)}
        />
      )}
      {state.status === 'ready' && values.tab === 'traffic' && (
        <TrafficAnalyticsTab
          overview={state.overview}
          breakdowns={state.breakdowns}
          onFilter={(key, value) => updateParams({ [key]: value })}
          onExport={() => dashboardRepository.logExport('png', filters)}
        />
      )}
      {state.status === 'ready' && values.tab === 'reading' && (
        <ReadingAnalyticsTab
          overview={state.overview}
          breakdowns={state.breakdowns}
          onFilter={(key, value) => updateParams({ [key]: value })}
          onExport={() => dashboardRepository.logExport('png', filters)}
        />
      )}
      {state.status === 'ready' && values.tab === 'technology' && (
        <TechnologyAnalyticsTab
          breakdowns={state.breakdowns}
          onFilter={(key, value) => updateParams({ [key]: value })}
          onExport={() => dashboardRepository.logExport('png', filters)}
        />
      )}
      {state.status === 'ready' && values.tab === 'sessions' && (
        <SessionExplorerTab
          repository={dashboardRepository}
          filters={filters}
        />
      )}
      {state.status === 'ready' && values.tab === 'reports' && (
        <ReportsAnalyticsTab
          repository={dashboardRepository}
          filters={filters}
          overview={state.overview}
          breakdowns={state.breakdowns}
          onGranularity={(granularity) => updateParams({ granularity })}
        />
      )}
      {state.status === 'ready' &&
        ![
          'overview',
          'traffic',
          'reading',
          'technology',
          'sessions',
          'reports',
        ].includes(values.tab) && (
          <section className="analytics-coming-soon app-panel">
            <p className="app-eyebrow">{values.tab}</p>
            <h2>กำลังเตรียมกราฟหมวดนี้</h2>
            <p>
              ข้อมูลและตัวกรองพร้อมแล้ว กราฟเฉพาะหมวดจะถูกเพิ่มใน commit ถัดไป
            </p>
          </section>
        )}

      <p className="analytics-disclaimer">
        “ผู้เข้าชม” คือ browser โดยประมาณ
        ไม่ใช่จำนวนบุคคลหรือนักเรียนที่ยืนยันตัวตน
      </p>
    </main>
  );
}

function Filter({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="analytics-filter">
      <span>{label}</span>
      {children}
    </label>
  );
}

function DashboardLoading() {
  return (
    <section
      className="analytics-loading"
      aria-label="กำลังโหลดข้อมูล"
      aria-busy="true"
    >
      {Array.from({ length: 6 }, (_, index) => (
        <span key={index} className="analytics-loading__block" />
      ))}
      <span className="analytics-loading__chart" />
    </section>
  );
}

function OverviewTab({
  overview,
  trafficMetric,
  setTrafficMetric,
  contentMetric,
  setContentMetric,
  comparisonEnabled,
  onSelectContent,
  onExport,
}: {
  overview: AnalyticsOverview;
  trafficMetric: TrafficMetric;
  setTrafficMetric: (metric: TrafficMetric) => void;
  contentMetric: ContentMetric;
  setContentMetric: (metric: ContentMetric) => void;
  comparisonEnabled: boolean;
  onSelectContent: (item: TopContentMetric) => void;
  onExport: () => Promise<void>;
}) {
  const kpis = [
    {
      label: 'ผู้เข้าชมโดยประมาณ',
      key: 'approximateVisitors' as const,
      value: overview.summary.approximateVisitors.toLocaleString('th-TH'),
      trend: overview.trend.map((item) => item.visitors),
      description: 'นับ browser visitor ID ที่ไม่ซ้ำในช่วงเวลาที่เลือก',
    },
    {
      label: 'Sessions',
      key: 'sessions' as const,
      value: overview.summary.sessions.toLocaleString('th-TH'),
      trend: overview.trend.map((item) => item.sessions),
      description: 'หนึ่งช่วงการใช้งาน สิ้นสุดหลังไม่ทำงาน 30 นาที',
    },
    {
      label: 'Page Views',
      key: 'pageViews' as const,
      value: overview.summary.pageViews.toLocaleString('th-TH'),
      trend: overview.trend.map((item) => item.pageViews),
      description: 'จำนวนครั้งที่เปิด route ในเว็บ รวมการเปลี่ยนหน้าภายในแอป',
    },
    {
      label: 'เวลาใช้งานจริง',
      key: 'activeSeconds' as const,
      value: formatDuration(overview.summary.activeSeconds),
      trend: overview.trend.map((item) => item.activeSeconds),
      description: 'นับเฉพาะเวลาที่หน้าเว็บมองเห็นและผู้ใช้กำลังใช้งาน',
    },
    {
      label: 'อัตราอ่านจบ',
      key: 'completionRate' as const,
      value: `${overview.summary.completionRate.toLocaleString('th-TH')}%`,
      trend: overview.trend.map((item) => item.completionRate),
      description:
        'Reader sessions ที่บันทึก completion หารด้วย reader sessions ทั้งหมด',
    },
    {
      label: 'คะแนนเฉลี่ย',
      key: 'averageRating' as const,
      value: overview.summary.ratingCount
        ? `${overview.summary.averageRating.toFixed(1)} / 5`
        : '—',
      detail: `${overview.summary.ratingCount.toLocaleString('th-TH')} คะแนน`,
      trend: overview.trend.map((item) => item.averageRating),
      description:
        'ค่าเฉลี่ยของคะแนนล่าสุดต่อ browser และตอนในช่วงเวลาที่เลือก',
    },
  ];

  return (
    <div className="analytics-overview">
      <section className="analytics-kpis" aria-label="ตัวเลขสรุป">
        {kpis.map(({ key, ...kpi }) => (
          <KpiCard
            key={key}
            {...kpi}
            current={overview.summary[key]}
            comparison={overview.comparison[key]}
            comparisonEnabled={comparisonEnabled}
          />
        ))}
      </section>

      <TrafficChart
        overview={overview}
        metric={trafficMetric}
        onMetricChange={setTrafficMetric}
        comparisonEnabled={comparisonEnabled}
        onExport={onExport}
      />

      <section className="analytics-chart-grid">
        <FunnelChart overview={overview} onExport={onExport} />
        <HeatmapChart overview={overview} onExport={onExport} />
        <TopContentChart
          overview={overview}
          metric={contentMetric}
          onMetricChange={setContentMetric}
          onSelect={onSelectContent}
          onExport={onExport}
        />
        <NewReturningChart overview={overview} onExport={onExport} />
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  detail,
  trend,
  description,
  current,
  comparison,
  comparisonEnabled,
}: {
  label: string;
  value: string;
  detail?: string;
  trend: number[];
  description: string;
  current: number;
  comparison: number;
  comparisonEnabled: boolean;
}) {
  const change = percentChange(current, comparison);
  const option: EChartsOption = {
    animation: false,
    grid: { left: 0, right: 0, top: 3, bottom: 3 },
    xAxis: {
      type: 'category',
      show: false,
      data: trend.map((_, index) => index),
    },
    yAxis: { type: 'value', show: false, scale: true },
    series: [
      {
        type: 'line',
        data: trend,
        showSymbol: false,
        smooth: 0.35,
        lineStyle: { color: chartColors.accent, width: 2 },
        areaStyle: { color: 'rgba(239, 118, 88, 0.16)' },
      },
    ],
  };
  return (
    <article className="analytics-kpi app-panel">
      <span className="analytics-kpi__label">
        {label}
        <span
          className="analytics-info"
          title={description}
          aria-label={description}
        >
          ?
        </span>
      </span>
      <strong>{value}</strong>
      <div className="analytics-kpi__meta">
        {comparisonEnabled ? (
          change === null ? (
            <span>ช่วงเปรียบเทียบไม่มีข้อมูล</span>
          ) : (
            <span className={change >= 0 ? 'is-positive' : 'is-negative'}>
              {change >= 0 ? '↑' : '↓'} {Math.abs(change).toFixed(1)}%
            </span>
          )
        ) : (
          <span>ไม่เปรียบเทียบ</span>
        )}
        {detail && <span>{detail}</span>}
      </div>
      <AnalyticsChart
        compact
        title={label}
        option={option}
        table={{
          columns: [{ key: 'value', label }],
          rows: trend.map((item) => ({ value: item })),
        }}
        height={42}
      />
    </article>
  );
}

function TrafficChart({
  overview,
  metric,
  onMetricChange,
  comparisonEnabled,
  onExport,
}: {
  overview: AnalyticsOverview;
  metric: TrafficMetric;
  onMetricChange: (metric: TrafficMetric) => void;
  comparisonEnabled: boolean;
  onExport: () => Promise<void>;
}) {
  const labels: Record<TrafficMetric, string> = {
    visitors: 'Visitors',
    sessions: 'Sessions',
    pageViews: 'Page Views',
    activeSeconds: 'Active Time',
  };
  const formatValue = (value: number) =>
    metric === 'activeSeconds'
      ? formatDuration(value)
      : value.toLocaleString('th-TH');
  const buckets = overview.trend.map((item) =>
    formatBucket(item.bucket, overview.granularity),
  );
  const current = overview.trend.map((item) => item[metric]);
  const previous = overview.comparisonTrend.map((item) => item[metric]);
  const option: EChartsOption = {
    ...sharedChartStyle,
    color: [chartColors.accent, chartColors.muted],
    legend: { top: 0, right: 0, textStyle: { color: chartColors.muted } },
    grid: { left: 58, right: 20, top: 48, bottom: 62 },
    xAxis: {
      type: 'category',
      data: buckets,
      boundaryGap: false,
      ...axisStyle(),
    },
    yAxis: { type: 'value', ...axisStyle() },
    dataZoom: [
      { type: 'inside', start: 0, end: 100 },
      {
        type: 'slider',
        height: 20,
        bottom: 8,
        borderColor: chartColors.grid,
        textStyle: { color: chartColors.muted },
      },
    ],
    tooltip: {
      ...sharedChartStyle.tooltip,
      valueFormatter: (raw) => formatValue(Number(raw ?? 0)),
    },
    series: [
      {
        name: 'ช่วงปัจจุบัน',
        type: 'line',
        data: current,
        smooth: 0.25,
        showSymbol: false,
        lineStyle: { width: 3 },
        areaStyle: { color: 'rgba(239, 118, 88, 0.18)' },
      },
      ...(comparisonEnabled
        ? [
            {
              name: 'ช่วงเปรียบเทียบ',
              type: 'line' as const,
              data: previous,
              smooth: 0.25,
              showSymbol: false,
              lineStyle: { width: 2, type: 'dashed' as const },
            },
          ]
        : []),
    ],
  };
  const table: ChartTable = {
    columns: [
      { key: 'period', label: 'ช่วงเวลา' },
      { key: 'current', label: 'ปัจจุบัน' },
      ...(comparisonEnabled
        ? [{ key: 'comparison', label: 'ช่วงเปรียบเทียบ' }]
        : []),
    ],
    rows: buckets.map((bucket, index) => ({
      period: bucket,
      current: formatValue(current[index] ?? 0),
      ...(comparisonEnabled
        ? { comparison: formatValue(previous[index] ?? 0) }
        : {}),
    })),
  };
  return (
    <div className="analytics-main-chart">
      <MetricSwitch
        value={metric}
        options={Object.entries(labels) as Array<[TrafficMetric, string]>}
        onChange={onMetricChange}
      />
      <AnalyticsChart
        title="Traffic Over Time"
        description={`${labels[metric]} ตามเวลา · เลื่อนหรือ pinch เพื่อซูมช่วงข้อมูล`}
        option={option}
        table={table}
        height={430}
        onExport={onExport}
      />
    </div>
  );
}

function FunnelChart({
  overview,
  onExport,
}: {
  overview: AnalyticsOverview;
  onExport: () => Promise<void>;
}) {
  const names: Record<string, string> = {
    started: 'เริ่มอ่าน',
    quarter: 'เกิน 25%',
    half: 'เกิน 50%',
    threeQuarters: 'เกิน 75%',
    completed: 'อ่านจบ',
  };
  const started = overview.funnel[0]?.value ?? 0;
  const data = overview.funnel.map((item) => ({
    name: names[item.stage] ?? item.stage,
    value: item.value,
  }));
  const option: EChartsOption = {
    ...sharedChartStyle,
    tooltip: { trigger: 'item', formatter: '{b}<br/>{c} sessions · {d}%' },
    series: [
      {
        type: 'funnel',
        top: 15,
        bottom: 15,
        left: '6%',
        width: '88%',
        minSize: '18%',
        label: { color: chartColors.text, formatter: '{b}\n{c}' },
        itemStyle: { borderColor: '#121318', borderWidth: 2 },
        data,
      },
    ],
  };
  return (
    <AnalyticsChart
      title="Reading Funnel"
      description="จำนวนที่ผ่านแต่ละระดับและจุดที่ผู้อ่านหลุดออก"
      option={option}
      table={{
        columns: [
          { key: 'stage', label: 'ขั้น' },
          { key: 'value', label: 'Sessions' },
          { key: 'rate', label: 'จากจุดเริ่ม' },
        ],
        rows: data.map((item) => ({
          stage: item.name,
          value: item.value,
          rate: started
            ? `${((item.value / started) * 100).toFixed(1)}%`
            : '0%',
        })),
      }}
      onExport={onExport}
    />
  );
}

function HeatmapChart({
  overview,
  onExport,
}: {
  overview: AnalyticsOverview;
  onExport: () => Promise<void>;
}) {
  const days = ['จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.', 'อา.'];
  const max = Math.max(1, ...overview.heatmap.map((item) => item.value));
  const option: EChartsOption = {
    ...sharedChartStyle,
    tooltip: {
      position: 'top',
      formatter: (params: unknown) => {
        const value = (params as { value?: number[] }).value ?? [0, 0, 0];
        return `${days[value[1]]} ${String(value[0]).padStart(2, '0')}:00 · ${value[2]} sessions`;
      },
    },
    grid: { left: 44, right: 18, top: 20, bottom: 52 },
    xAxis: {
      type: 'category',
      data: Array.from({ length: 24 }, (_, index) =>
        String(index).padStart(2, '0'),
      ),
      ...axisStyle(),
    },
    yAxis: { type: 'category', data: days, ...axisStyle() },
    visualMap: {
      min: 0,
      max,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      inRange: { color: ['#24262d', '#813f34', chartColors.accent] },
      textStyle: { color: chartColors.muted },
    },
    series: [
      {
        type: 'heatmap',
        data: overview.heatmap.map((item) => [
          item.hour,
          item.day - 1,
          item.value,
        ]),
        emphasis: {
          itemStyle: { borderColor: chartColors.text, borderWidth: 1 },
        },
      },
    ],
  };
  return (
    <AnalyticsChart
      title="Traffic by Time"
      description="วันในสัปดาห์ × ชั่วโมง · Asia/Bangkok"
      option={option}
      table={{
        columns: [
          { key: 'day', label: 'วัน' },
          { key: 'hour', label: 'เวลา' },
          { key: 'value', label: 'Sessions' },
        ],
        rows: overview.heatmap.map((item) => ({
          day: days[item.day - 1],
          hour: `${String(item.hour).padStart(2, '0')}:00`,
          value: item.value,
        })),
      }}
      onExport={onExport}
    />
  );
}

function TopContentChart({
  overview,
  metric,
  onMetricChange,
  onSelect,
  onExport,
}: {
  overview: AnalyticsOverview;
  metric: ContentMetric;
  onMetricChange: (metric: ContentMetric) => void;
  onSelect: (item: TopContentMetric) => void;
  onExport: () => Promise<void>;
}) {
  const labels: Record<ContentMetric, string> = {
    sessions: 'เริ่มอ่าน',
    completed: 'อ่านจบ',
    active_seconds: 'เวลาอ่าน',
    average_rating: 'คะแนน',
  };
  const data = [...overview.topContent]
    .sort((a, b) => b[metric] - a[metric])
    .slice(0, 10);
  const value = (item: TopContentMetric) =>
    metric === 'active_seconds' ? Math.round(item[metric] / 60) : item[metric];
  const option: EChartsOption = {
    ...sharedChartStyle,
    grid: { left: 150, right: 28, top: 14, bottom: 35 },
    xAxis: { type: 'value', ...axisStyle() },
    yAxis: {
      type: 'category',
      inverse: true,
      data: data.map(
        (item) => `EP.${item.episode_number} ${item.episode_title}`,
      ),
      ...axisStyle(),
      axisLabel: { color: chartColors.muted, width: 130, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        data: data.map(value),
        itemStyle: { color: chartColors.teal, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: chartColors.text },
      },
    ],
  };
  return (
    <div className="analytics-chart-with-switch">
      <MetricSwitch
        value={metric}
        options={Object.entries(labels) as Array<[ContentMetric, string]>}
        onChange={onMetricChange}
      />
      <AnalyticsChart
        title="Top Content"
        description="กดแท่งเพื่อกรอง Dashboard ทั้งหน้าตามตอน"
        option={option}
        table={{
          columns: [
            { key: 'content', label: 'เรื่อง / ตอน' },
            { key: 'value', label: labels[metric] },
          ],
          rows: data.map((item) => ({
            content: `${item.series_title} · EP.${item.episode_number} ${item.episode_title}`,
            value:
              metric === 'active_seconds'
                ? formatDuration(item[metric])
                : item[metric],
          })),
        }}
        onChartClick={(params) => {
          const index = (params as { dataIndex?: number }).dataIndex;
          if (typeof index === 'number' && data[index]) onSelect(data[index]);
        }}
        onExport={onExport}
      />
    </div>
  );
}

function NewReturningChart({
  overview,
  onExport,
}: {
  overview: AnalyticsOverview;
  onExport: () => Promise<void>;
}) {
  const buckets = overview.newReturning.map((item) =>
    formatBucket(item.bucket, overview.granularity),
  );
  const option: EChartsOption = {
    ...sharedChartStyle,
    color: [chartColors.blue, chartColors.purple],
    legend: { top: 0, textStyle: { color: chartColors.muted } },
    grid: { left: 50, right: 18, top: 44, bottom: 34 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: buckets,
      ...axisStyle(),
    },
    yAxis: { type: 'value', ...axisStyle() },
    series: [
      {
        name: 'ผู้เข้าชมใหม่',
        type: 'line',
        stack: 'visitors',
        smooth: true,
        showSymbol: false,
        areaStyle: {},
        data: overview.newReturning.map((item) => item.newVisitors),
      },
      {
        name: 'กลับมาอ่าน',
        type: 'line',
        stack: 'visitors',
        smooth: true,
        showSymbol: false,
        areaStyle: {},
        data: overview.newReturning.map((item) => item.returningVisitors),
      },
    ],
  };
  return (
    <AnalyticsChart
      title="New vs Returning"
      description="browser ใหม่เทียบกับ browser ที่เคยมี session ก่อนหน้า"
      option={option}
      table={{
        columns: [
          { key: 'period', label: 'ช่วงเวลา' },
          { key: 'new', label: 'ใหม่' },
          { key: 'returning', label: 'กลับมา' },
        ],
        rows: overview.newReturning.map((item, index) => ({
          period: buckets[index],
          new: item.newVisitors,
          returning: item.returningVisitors,
        })),
      }}
      onExport={onExport}
    />
  );
}

function MetricSwitch<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <div className="analytics-metric-switch" aria-label="เลือกตัวชี้วัด">
      {options.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={value === key ? 'is-active' : ''}
          aria-pressed={value === key}
          onClick={() => onChange(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
