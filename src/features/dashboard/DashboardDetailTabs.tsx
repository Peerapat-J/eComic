import * as echarts from 'echarts';
import type { EChartsOption } from 'echarts';
import { feature } from 'topojson-client';
import type {
  GeometryCollection,
  Objects,
  Topology,
} from 'topojson-specification';
import worldData from 'world-atlas/countries-110m.json';
import { AnalyticsChart } from './AnalyticsChart';
import { chartColors, sharedChartStyle } from './dashboardChartTheme';
import type {
  AnalyticsBreakdowns,
  AnalyticsOverview,
  DimensionMetric,
} from './dashboardRepository';

type WorldObjects = Objects & { countries: GeometryCollection };
const topology = worldData as unknown as Topology<WorldObjects>;
echarts.registerMap(
  'analytics-world',
  feature(topology, topology.objects.countries) as never,
);

const countryNames = new Intl.DisplayNames(['th', 'en'], { type: 'region' });

function axisStyle() {
  return {
    axisLine: { lineStyle: { color: chartColors.grid } },
    axisTick: { show: false },
    axisLabel: { color: chartColors.muted },
    splitLine: { lineStyle: { color: chartColors.grid, opacity: 0.65 } },
  };
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${Math.round(seconds)} วินาที`;
  return `${(seconds / 60).toLocaleString('th-TH', { maximumFractionDigits: 1 })} นาที`;
}

export function TrafficAnalyticsTab({
  overview,
  breakdowns,
  onFilter,
  onExport,
}: {
  overview: AnalyticsOverview;
  breakdowns: AnalyticsBreakdowns;
  onFilter: (key: string, value: string | null) => void;
  onExport: () => Promise<void>;
}) {
  const trendOption: EChartsOption = {
    ...sharedChartStyle,
    color: [chartColors.accent, chartColors.teal],
    legend: { top: 0, textStyle: { color: chartColors.muted } },
    grid: { left: 55, right: 20, top: 48, bottom: 58 },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: overview.trend.map((item) =>
        new Date(item.bucket).toLocaleDateString('th-TH', {
          timeZone: 'Asia/Bangkok',
          day: 'numeric',
          month: 'short',
        }),
      ),
      ...axisStyle(),
    },
    yAxis: { type: 'value', ...axisStyle() },
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 8, height: 20 }],
    series: [
      {
        name: 'Sessions',
        type: 'line',
        data: overview.trend.map((item) => item.sessions),
        smooth: true,
        showSymbol: false,
        areaStyle: { opacity: 0.18 },
      },
      {
        name: 'Page Views',
        type: 'line',
        data: overview.trend.map((item) => item.pageViews),
        smooth: true,
        showSymbol: false,
      },
    ],
  };

  return (
    <div className="analytics-tab-content">
      <section className="analytics-insight-strip">
        <Insight
          label="Bounce rate"
          value={`${overview.summary.bounceRate.toFixed(1)}%`}
          description="session ที่มี page view เดียวและ active time ต่ำกว่า 10 วินาที"
        />
        <Insight
          label="Average active time"
          value={formatDuration(overview.summary.averageActiveSeconds)}
          description="เวลา active เฉลี่ยต่อ session"
        />
        <Insight
          label="Pages / session"
          value={
            overview.summary.sessions
              ? (
                  overview.summary.pageViews / overview.summary.sessions
                ).toFixed(2)
              : '0'
          }
          description="page views หารด้วย sessions"
        />
      </section>
      <AnalyticsChart
        title="Sessions & Page Views"
        description="แนวโน้ม traffic ตามช่วงเวลาที่เลือก"
        option={trendOption}
        table={{
          columns: [
            { key: 'period', label: 'ช่วงเวลา' },
            { key: 'sessions', label: 'Sessions' },
            { key: 'views', label: 'Page Views' },
          ],
          rows: overview.trend.map((item) => ({
            period: item.bucket,
            sessions: item.sessions,
            views: item.pageViews,
          })),
        }}
        height={420}
        onExport={onExport}
      />
      <section className="analytics-chart-grid">
        <DimensionBarChart
          title="Top Routes"
          description="route ที่ถูกเปิดบ่อยที่สุด"
          data={breakdowns.paths}
          onSelect={(value) => onFilter('path', value)}
          onExport={onExport}
        />
        <DimensionBarChart
          title="Top Landing Pages"
          description="หน้าแรกของแต่ละ session"
          data={breakdowns.landingPages}
          onSelect={(value) => onFilter('path', value)}
          onExport={onExport}
        />
        <DimensionBarChart
          title="Top Exit Pages"
          description="หน้าสุดท้ายก่อน session จบ"
          data={breakdowns.exitPages}
          onSelect={(value) => onFilter('path', value)}
          onExport={onExport}
        />
        <DimensionBarChart
          title="Referrer & Source"
          description="แหล่งที่มาของผู้เข้าชม"
          data={breakdowns.referrers}
          color={chartColors.purple}
          onSelect={(value) => onFilter('source', value)}
          onExport={onExport}
        />
      </section>
    </div>
  );
}

export function ReadingAnalyticsTab({
  overview,
  breakdowns,
  onFilter,
  onExport,
}: {
  overview: AnalyticsOverview;
  breakdowns: AnalyticsBreakdowns;
  onFilter: (key: string, value: string | null) => void;
  onExport: () => Promise<void>;
}) {
  const completionData = overview.topContent.map((item) => ({
    name: `EP.${item.episode_number} ${item.episode_title}`,
    value: item.sessions ? (item.completed / item.sessions) * 100 : 0,
  }));
  const timeData = overview.topContent.map((item) => ({
    name: `EP.${item.episode_number} ${item.episode_title}`,
    value: item.sessions ? item.active_seconds / item.sessions : 0,
  }));
  const pageData = breakdowns.pageEngagement.slice(0, 80);
  const dropOff = breakdowns.dropOff.slice(0, 80);

  const pageOption: EChartsOption = {
    ...sharedChartStyle,
    color: [chartColors.teal, chartColors.accent],
    legend: { top: 0, textStyle: { color: chartColors.muted } },
    grid: { left: 55, right: 20, top: 44, bottom: 54 },
    xAxis: {
      type: 'category',
      data: pageData.map((item) => `หน้า ${item.page_number}`),
      ...axisStyle(),
    },
    yAxis: [
      { type: 'value', name: 'วินาที', ...axisStyle() },
      { type: 'value', name: 'Sessions', ...axisStyle() },
    ],
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 8, height: 20 }],
    series: [
      {
        name: 'เวลาใช้งาน',
        type: 'bar',
        data: pageData.map((item) => item.active_seconds),
      },
      {
        name: 'Sessions',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        data: pageData.map((item) => item.sessions),
      },
    ],
  };

  const dropOffOption: EChartsOption = {
    ...sharedChartStyle,
    color: [chartColors.accent],
    grid: { left: 50, right: 20, top: 25, bottom: 50 },
    xAxis: {
      type: 'category',
      data: dropOff.map((item) => `หน้า ${item.page_number}`),
      ...axisStyle(),
    },
    yAxis: { type: 'value', ...axisStyle() },
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 5, height: 20 }],
    series: [
      {
        type: 'line',
        data: dropOff.map((item) => item.sessions),
        step: 'end',
        symbolSize: 7,
        areaStyle: { opacity: 0.15 },
      },
    ],
  };

  const ratingOption: EChartsOption = {
    ...sharedChartStyle,
    grid: { left: 42, right: 16, top: 20, bottom: 35 },
    xAxis: {
      type: 'category',
      data: ['1★', '2★', '3★', '4★', '5★'],
      ...axisStyle(),
    },
    yAxis: { type: 'value', ...axisStyle() },
    series: [
      {
        type: 'bar',
        data: [1, 2, 3, 4, 5].map(
          (rating) =>
            breakdowns.ratingDistribution.find((item) => item.rating === rating)
              ?.count ?? 0,
        ),
        itemStyle: { color: chartColors.yellow, borderRadius: [4, 4, 0, 0] },
      },
    ],
  };

  return (
    <div className="analytics-tab-content">
      <section className="analytics-chart-grid">
        <SimpleNamedBarChart
          title="Completion Rate by Content"
          description="อัตราอ่านจบรายตอน"
          data={completionData}
          suffix="%"
          color={chartColors.green}
          onExport={onExport}
        />
        <SimpleNamedBarChart
          title="Average Reading Time"
          description="เวลา active เฉลี่ยต่อ session รายตอน"
          data={timeData}
          formatter={formatDuration}
          color={chartColors.blue}
          onExport={onExport}
        />
      </section>
      <AnalyticsChart
        title="Time Spent on Comic Pages"
        description="เวลาที่ใช้และจำนวน session ในแต่ละหน้าการ์ตูน"
        option={pageOption}
        table={{
          columns: [
            { key: 'page', label: 'หน้า' },
            { key: 'time', label: 'เวลาใช้งาน' },
            { key: 'sessions', label: 'Sessions' },
            { key: 'visible', label: 'สัดส่วนที่มองเห็นสูงสุด' },
          ],
          rows: pageData.map((item) => ({
            page: item.page_number,
            time: formatDuration(item.active_seconds),
            sessions: item.sessions,
            visible: `${Math.round(item.visible_ratio * 100)}%`,
          })),
        }}
        height={390}
        onExport={onExport}
      />
      <section className="analytics-chart-grid">
        <AnalyticsChart
          title="Drop-off Curve"
          description="หน้าสุดท้ายของ session ที่ยังอ่านไม่จบ"
          option={dropOffOption}
          table={{
            columns: [
              { key: 'page', label: 'หน้าที่ออก' },
              { key: 'sessions', label: 'Sessions' },
            ],
            rows: dropOff.map((item) => ({
              page: item.page_number,
              sessions: item.sessions,
            })),
          }}
          onExport={onExport}
        />
        <DonutChart
          title="Reading Modes"
          description="Page, Long Strip, Slide และ Flip"
          data={breakdowns.readingModes}
          onSelect={(value) => onFilter('mode', value)}
          onExport={onExport}
        />
        <AnalyticsChart
          title="Rating Distribution"
          description="การกระจายคะแนน 1–5 ดาว"
          option={ratingOption}
          table={{
            columns: [
              { key: 'rating', label: 'คะแนน' },
              { key: 'count', label: 'จำนวน' },
            ],
            rows: [1, 2, 3, 4, 5].map((rating) => ({
              rating: `${rating} ดาว`,
              count:
                breakdowns.ratingDistribution.find(
                  (item) => item.rating === rating,
                )?.count ?? 0,
            })),
          }}
          onExport={onExport}
        />
      </section>
    </div>
  );
}

export function TechnologyAnalyticsTab({
  breakdowns,
  onFilter,
  onExport,
}: {
  breakdowns: AnalyticsBreakdowns;
  onFilter: (key: string, value: string | null) => void;
  onExport: () => Promise<void>;
}) {
  const countries = breakdowns.countries.map((item) => ({
    ...item,
    label:
      item.name === 'ZZ'
        ? 'ไม่ทราบประเทศ'
        : (countryNames.of(item.name) ?? item.name),
  }));
  const mapMax = Math.max(1, ...countries.map((item) => item.count));
  const mapOption: EChartsOption = {
    ...sharedChartStyle,
    tooltip: {
      trigger: 'item',
      formatter: (params: unknown) => {
        const item = params as { name?: string; value?: number };
        return `${item.name ?? 'ไม่ทราบ'} · ${item.value ?? 0} sessions`;
      },
    },
    visualMap: {
      min: 0,
      max: mapMax,
      calculable: true,
      orient: 'horizontal',
      left: 'center',
      bottom: 0,
      inRange: { color: ['#252830', '#a95443', chartColors.accent] },
      textStyle: { color: chartColors.muted },
    },
    series: [
      {
        type: 'map',
        map: 'analytics-world',
        roam: true,
        itemStyle: {
          areaColor: '#24262d',
          borderColor: '#454851',
        },
        emphasis: { label: { color: chartColors.text } },
        data: countries.map((item) => ({
          name: item.label,
          value: item.count,
          code: item.name,
        })),
      },
    ],
  };

  return (
    <div className="analytics-tab-content">
      <section className="analytics-chart-grid analytics-chart-grid--technology">
        <DonutChart
          title="Device Types"
          description="Mobile, Desktop, Tablet และอุปกรณ์อื่น"
          data={breakdowns.devices}
          onSelect={(value) => onFilter('device', value)}
          onExport={onExport}
        />
        <DimensionBarChart
          title="Operating Systems"
          description="ระบบปฏิบัติการที่ตรวจจาก user agent"
          data={breakdowns.operatingSystems}
          onSelect={(value) => onFilter('os', value)}
          onExport={onExport}
        />
        <DimensionBarChart
          title="Browsers"
          description="browser ที่ใช้เปิดเว็บไซต์"
          data={breakdowns.browsers}
          color={chartColors.blue}
          onSelect={(value) => onFilter('browser', value)}
          onExport={onExport}
        />
        <DimensionBarChart
          title="Screen Sizes"
          description="ช่วงขนาดหน้าจอ ไม่เก็บความละเอียดแบบระบุตัวตน"
          data={breakdowns.screens}
          color={chartColors.purple}
          onExport={onExport}
        />
      </section>
      <AnalyticsChart
        title="Countries"
        description="ประเทศจากข้อมูลเครือข่าย · เลื่อน/ซูมแผนที่และกดประเทศเพื่อกรอง"
        option={mapOption}
        table={{
          columns: [
            { key: 'country', label: 'ประเทศ' },
            { key: 'sessions', label: 'Sessions' },
            { key: 'share', label: 'สัดส่วน' },
          ],
          rows: countries.map((item) => ({
            country: item.label,
            sessions: item.count,
            share: `${(
              (item.count /
                Math.max(
                  1,
                  countries.reduce((total, row) => total + row.count, 0),
                )) *
              100
            ).toFixed(1)}%`,
          })),
        }}
        height={480}
        onChartClick={(params) => {
          const data = (params as { data?: { code?: string } }).data;
          if (data?.code) onFilter('country', data.code);
        }}
        onExport={onExport}
      />
    </div>
  );
}

function Insight({
  label,
  value,
  description,
}: {
  label: string;
  value: string;
  description: string;
}) {
  return (
    <article className="analytics-insight app-panel">
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{description}</small>
    </article>
  );
}

function DimensionBarChart({
  title,
  description,
  data,
  color = chartColors.teal,
  onSelect,
  onExport,
}: {
  title: string;
  description: string;
  data: DimensionMetric[];
  color?: string;
  onSelect?: (value: string) => void;
  onExport: () => Promise<void>;
}) {
  const rows = data.slice(0, 12);
  const option: EChartsOption = {
    ...sharedChartStyle,
    grid: { left: 130, right: 28, top: 12, bottom: 28 },
    xAxis: { type: 'value', ...axisStyle() },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axisStyle(),
      axisLabel: {
        color: chartColors.muted,
        width: 112,
        overflow: 'truncate',
      },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((item) => item.count),
        itemStyle: { color, borderRadius: [0, 4, 4, 0] },
        label: { show: true, position: 'right', color: chartColors.text },
      },
    ],
  };
  return (
    <AnalyticsChart
      title={title}
      description={description}
      option={option}
      table={{
        columns: [
          { key: 'name', label: 'รายการ' },
          { key: 'count', label: 'Sessions / Views' },
          { key: 'time', label: 'เวลาเฉลี่ย' },
        ],
        rows: rows.map((item) => ({
          name: item.name,
          count: item.count,
          time: item.average_active_seconds
            ? formatDuration(item.average_active_seconds)
            : '—',
        })),
      }}
      onChartClick={(params) => {
        const index = (params as { dataIndex?: number }).dataIndex;
        if (typeof index === 'number' && rows[index] && onSelect)
          onSelect(rows[index].name);
      }}
      onExport={onExport}
    />
  );
}

function SimpleNamedBarChart({
  title,
  description,
  data,
  suffix = '',
  formatter,
  color,
  onExport,
}: {
  title: string;
  description: string;
  data: Array<{ name: string; value: number }>;
  suffix?: string;
  formatter?: (value: number) => string;
  color: string;
  onExport: () => Promise<void>;
}) {
  const rows = [...data].sort((a, b) => b.value - a.value).slice(0, 12);
  const option: EChartsOption = {
    ...sharedChartStyle,
    grid: { left: 130, right: 35, top: 12, bottom: 28 },
    xAxis: { type: 'value', ...axisStyle() },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((item) => item.name),
      ...axisStyle(),
      axisLabel: { color: chartColors.muted, width: 112, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((item) => item.value),
        itemStyle: { color, borderRadius: [0, 4, 4, 0] },
        label: {
          show: true,
          position: 'right',
          color: chartColors.text,
          formatter: (params: unknown) => {
            const value = Number((params as { value?: number }).value ?? 0);
            return formatter
              ? formatter(value)
              : `${value.toFixed(1)}${suffix}`;
          },
        },
      },
    ],
  };
  return (
    <AnalyticsChart
      title={title}
      description={description}
      option={option}
      table={{
        columns: [
          { key: 'name', label: 'ตอน' },
          { key: 'value', label: 'ค่า' },
        ],
        rows: rows.map((item) => ({
          name: item.name,
          value: formatter
            ? formatter(item.value)
            : `${item.value.toFixed(1)}${suffix}`,
        })),
      }}
      onExport={onExport}
    />
  );
}

function DonutChart({
  title,
  description,
  data,
  onSelect,
  onExport,
}: {
  title: string;
  description: string;
  data: DimensionMetric[];
  onSelect?: (value: string) => void;
  onExport: () => Promise<void>;
}) {
  const option: EChartsOption = {
    ...sharedChartStyle,
    color: [
      chartColors.accent,
      chartColors.teal,
      chartColors.blue,
      chartColors.purple,
      chartColors.green,
      chartColors.yellow,
    ],
    legend: {
      type: 'scroll',
      bottom: 0,
      textStyle: { color: chartColors.muted },
    },
    tooltip: { trigger: 'item', formatter: '{b}<br/>{c} · {d}%' },
    series: [
      {
        type: 'pie',
        radius: ['42%', '68%'],
        center: ['50%', '44%'],
        label: { color: chartColors.text, formatter: '{b}\n{d}%' },
        data: data.map((item) => ({ name: item.name, value: item.count })),
      },
    ],
  };
  return (
    <AnalyticsChart
      title={title}
      description={description}
      option={option}
      table={{
        columns: [
          { key: 'name', label: 'ประเภท' },
          { key: 'count', label: 'Sessions' },
        ],
        rows: data.map((item) => ({ name: item.name, count: item.count })),
      }}
      onChartClick={(params) => {
        const name = (params as { name?: string }).name;
        if (name && onSelect) onSelect(name);
      }}
      onExport={onExport}
    />
  );
}
