import { useEffect, useMemo, useState } from 'react';
import type { EChartsOption } from 'echarts';
import { hasPermission } from '../../lib/auth/authorization';
import { useAuth } from '../../lib/auth/useAuth';
import { AnalyticsChart } from './AnalyticsChart';
import {
  buildAnalyticsReportRows,
  downloadAnalyticsCsv,
  downloadAnalyticsXlsx,
} from './analyticsExports';
import { chartColors, sharedChartStyle } from './dashboardChartTheme';
import type {
  AnalyticsBreakdowns,
  AnalyticsOverview,
  AnalyticsSession,
  AnalyticsSessionDetail,
  DashboardFilters,
  DashboardRepository,
} from './dashboardRepository';

function formatDateTime(value: string) {
  return new Intl.DateTimeFormat('th-TH', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(value));
}

function formatDuration(seconds: number) {
  if (seconds < 60) return `${seconds} วินาที`;
  return `${(seconds / 60).toLocaleString('th-TH', { maximumFractionDigits: 1 })} นาที`;
}

export function SessionExplorerTab({
  repository,
  filters,
}: {
  repository: DashboardRepository;
  filters: DashboardFilters;
}) {
  const { profile } = useAuth();
  const canRevealIp = hasPermission(profile?.role, 'view_sensitive_analytics');
  const [sessions, setSessions] = useState<AnalyticsSession[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  );
  const [message, setMessage] = useState('');
  const [hasMore, setHasMore] = useState(false);
  const [selected, setSelected] = useState<AnalyticsSession | null>(null);
  const [detail, setDetail] = useState<AnalyticsSessionDetail | null>(null);
  const [detailStatus, setDetailStatus] = useState<
    'idle' | 'loading' | 'ready' | 'error'
  >('idle');
  const [rawIp, setRawIp] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setSessions([]);
    void repository
      .listSessions(filters)
      .then((items) => {
        if (cancelled) return;
        setSessions(items);
        setHasMore(items.length === 50);
        setStatus('ready');
      })
      .catch((error) => {
        if (cancelled) return;
        setMessage(
          error instanceof Error ? error.message : 'โหลด session ไม่สำเร็จ',
        );
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [filters, repository]);

  async function loadMore() {
    const cursor = sessions.at(-1)?.started_at;
    if (!cursor) return;
    try {
      const items = await repository.listSessions(filters, cursor);
      setSessions((current) => [...current, ...items]);
      setHasMore(items.length === 50);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'โหลดหน้าถัดไปไม่สำเร็จ',
      );
    }
  }

  async function openSession(session: AnalyticsSession) {
    setSelected(session);
    setDetail(null);
    setRawIp(null);
    setDetailStatus('loading');
    try {
      setDetail(await repository.getSessionDetail(session.session_id));
      setDetailStatus('ready');
    } catch {
      setDetailStatus('error');
    }
  }

  async function revealIp() {
    if (!selected?.network_observation_id) return;
    try {
      setRawIp(
        await repository.revealIp(
          selected.network_observation_id,
          'เปิดดูจาก Session Explorer',
        ),
      );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : 'เปิดดู IP ไม่สำเร็จ',
      );
    }
  }

  return (
    <section className="analytics-tab-content">
      <header className="analytics-section-header">
        <div>
          <h2>Session Explorer</h2>
          <p>กด session เพื่อดู route timeline และเวลาที่ใช้ในหน้าการ์ตูน</p>
        </div>
        <span>
          {sessions.length.toLocaleString('th-TH')} sessions ในหน้านี้
        </span>
      </header>

      {status === 'loading' && (
        <p className="dashboard-status">กำลังโหลด sessions…</p>
      )}
      {status === 'error' && (
        <p className="dashboard-status dashboard-status--error" role="alert">
          {message}
        </p>
      )}
      {status === 'ready' && sessions.length === 0 && (
        <p className="dashboard-status">ไม่พบ session ที่ตรงกับตัวกรอง</p>
      )}
      {status === 'ready' && sessions.length > 0 && (
        <div className="app-table-wrap analytics-session-table-wrap">
          <table className="app-table analytics-session-table">
            <thead>
              <tr>
                <th>เริ่มเมื่อ</th>
                <th>Session</th>
                <th>Entry → Exit</th>
                <th>เวลา / Views</th>
                <th>ประเทศ / อุปกรณ์</th>
                <th>Source</th>
                <th>IP</th>
                <th>
                  <span className="sr-only">เปิดรายละเอียด</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.session_id}>
                  <td data-label="เริ่มเมื่อ">
                    {formatDateTime(session.started_at)}
                  </td>
                  <td data-label="Session">
                    <code>{session.session_id.slice(0, 8)}</code>
                    {session.completed && (
                      <span className="analytics-session-complete">อ่านจบ</span>
                    )}
                  </td>
                  <td data-label="Entry → Exit">
                    <strong>{session.landing_path}</strong>
                    <span>→ {session.exit_path ?? 'ยังใช้งานอยู่'}</span>
                  </td>
                  <td data-label="เวลา / Views">
                    {formatDuration(session.active_seconds)}
                    <span>{session.page_views} views</span>
                  </td>
                  <td data-label="ประเทศ / อุปกรณ์">
                    {session.country_code}
                    <span>
                      {session.device_type} · {session.operating_system}
                    </span>
                  </td>
                  <td data-label="Source">{session.source}</td>
                  <td data-label="IP">
                    {session.masked_ip ?? 'หมดอายุ/ไม่มีข้อมูล'}
                  </td>
                  <td data-label="รายละเอียด">
                    <button
                      type="button"
                      onClick={() => void openSession(session)}
                    >
                      ดู Timeline
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hasMore && (
        <button
          className="app-button secondary-button analytics-load-more"
          type="button"
          onClick={() => void loadMore()}
        >
          โหลดอีก 50 sessions
        </button>
      )}
      {message && status !== 'error' && (
        <p className="dashboard-status dashboard-status--error">{message}</p>
      )}

      {selected && (
        <div
          className="analytics-session-dialog"
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-dialog-title"
        >
          <div
            className="analytics-session-dialog__backdrop"
            onClick={() => setSelected(null)}
          />
          <section className="analytics-session-dialog__panel app-panel">
            <header>
              <div>
                <p className="app-eyebrow">Session detail</p>
                <h2 id="session-dialog-title">{selected.session_id}</h2>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="ปิดรายละเอียด"
              >
                ×
              </button>
            </header>
            <dl className="analytics-session-meta">
              <div>
                <dt>เริ่ม</dt>
                <dd>{formatDateTime(selected.started_at)}</dd>
              </div>
              <div>
                <dt>Active time</dt>
                <dd>{formatDuration(selected.active_seconds)}</dd>
              </div>
              <div>
                <dt>Technology</dt>
                <dd>
                  {selected.device_type} · {selected.operating_system} ·{' '}
                  {selected.browser}
                </dd>
              </div>
              <div>
                <dt>Network</dt>
                <dd>{rawIp ?? selected.masked_ip ?? 'ไม่มีข้อมูล'}</dd>
              </div>
            </dl>
            {canRevealIp && selected.raw_ip_available && (
              <button
                className="app-button secondary-button"
                type="button"
                onClick={() => void revealIp()}
                disabled={Boolean(rawIp)}
              >
                {rawIp
                  ? 'เปิดดู IP แล้ว (บันทึก audit แล้ว)'
                  : 'เปิดดู IP เต็ม — จะบันทึก Audit Log'}
              </button>
            )}
            {!canRevealIp && selected.raw_ip_available && (
              <p className="analytics-sensitive-note">
                เฉพาะ Super Admin ที่มีสิทธิ์ view_sensitive_analytics
                เท่านั้นที่เปิด IP เต็มได้
              </p>
            )}
            {detailStatus === 'loading' && <p>กำลังโหลด Timeline…</p>}
            {detailStatus === 'error' && (
              <p role="alert">โหลด Timeline ไม่สำเร็จ</p>
            )}
            {detailStatus === 'ready' && detail && (
              <>
                <h3>Route timeline</h3>
                {detail.timeline.length ? (
                  <ol className="analytics-timeline">
                    {detail.timeline.map((item) => (
                      <li key={item.id}>
                        <span>{formatDateTime(item.startedAt)}</span>
                        <strong>{item.path}</strong>
                        <span>
                          {formatDuration(item.activeSeconds)} · scroll{' '}
                          {item.scrollDepth}%
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p>ไม่มีข้อมูล route ย้อนหลังสำหรับ session นี้</p>
                )}
                <h3>เวลารายหน้าการ์ตูน</h3>
                {detail.readerPages.length ? (
                  <div className="analytics-page-bars">
                    {detail.readerPages.map((item) => (
                      <div key={`${item.episodeId}-${item.pageNumber}`}>
                        <span>หน้า {item.pageNumber}</span>
                        <i
                          style={{
                            width: `${Math.min(100, Math.max(3, item.activeSeconds))}%`,
                          }}
                        />
                        <strong>{formatDuration(item.activeSeconds)}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p>ไม่มีข้อมูลเวลารายหน้าย้อนหลังสำหรับ session นี้</p>
                )}
              </>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

export function ReportsAnalyticsTab({
  repository,
  filters,
  overview,
  breakdowns,
  onGranularity,
}: {
  repository: DashboardRepository;
  filters: DashboardFilters;
  overview: AnalyticsOverview;
  breakdowns: AnalyticsBreakdowns;
  onGranularity: (value: 'day' | 'week' | 'month') => void;
}) {
  const [exportStatus, setExportStatus] = useState('');
  const rows = useMemo(
    () => buildAnalyticsReportRows(overview, breakdowns),
    [breakdowns, overview],
  );
  const filename = `ecomic-analytics-${filters.from.slice(0, 10)}-${filters.to.slice(0, 10)}`;
  const option: EChartsOption = {
    ...sharedChartStyle,
    color: [chartColors.accent, chartColors.blue],
    legend: { top: 0, textStyle: { color: chartColors.muted } },
    grid: { left: 58, right: 58, top: 46, bottom: 55 },
    xAxis: {
      type: 'category',
      data: overview.trend.map((item) => item.bucket.slice(0, 10)),
      axisLabel: { color: chartColors.muted },
    },
    yAxis: [
      {
        type: 'value',
        name: 'Sessions',
        axisLabel: { color: chartColors.muted },
      },
      { type: 'value', name: 'นาที', axisLabel: { color: chartColors.muted } },
    ],
    dataZoom: [{ type: 'inside' }, { type: 'slider', bottom: 8, height: 20 }],
    series: [
      {
        name: 'Sessions',
        type: 'bar',
        data: overview.trend.map((item) => item.sessions),
      },
      {
        name: 'Active minutes',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        data: overview.trend.map((item) => Math.round(item.activeSeconds / 60)),
      },
    ],
  };

  async function exportCsv() {
    setExportStatus('กำลังสร้าง CSV…');
    try {
      downloadAnalyticsCsv(rows, `${filename}.csv`);
      await repository.logExport('csv', filters);
      setExportStatus('ดาวน์โหลด CSV แล้ว');
    } catch (error) {
      setExportStatus(
        error instanceof Error ? error.message : 'สร้าง CSV ไม่สำเร็จ',
      );
    }
  }

  async function exportXlsx() {
    setExportStatus('กำลังสร้าง XLSX…');
    try {
      await downloadAnalyticsXlsx(rows, filters, `${filename}.xlsx`);
      await repository.logExport('xlsx', filters);
      setExportStatus('ดาวน์โหลด XLSX แล้ว');
    } catch (error) {
      setExportStatus(
        error instanceof Error ? error.message : 'สร้าง XLSX ไม่สำเร็จ',
      );
    }
  }

  async function printReport() {
    await repository.logExport('pdf', filters);
    setExportStatus('เปิดหน้าพิมพ์แล้ว เลือก Save as PDF ได้');
    window.print();
  }

  return (
    <section
      className="analytics-tab-content analytics-report"
      id="analytics-print-report"
    >
      <header className="analytics-section-header">
        <div>
          <h2>Reports & Export</h2>
          <p>ทุกไฟล์ใช้ตัวกรองเดียวกับ KPI กราฟ และตารางบนหน้าจอ</p>
        </div>
        <div className="analytics-report-granularity">
          <button type="button" onClick={() => onGranularity('day')}>
            รายวัน
          </button>
          <button type="button" onClick={() => onGranularity('week')}>
            รายสัปดาห์
          </button>
          <button type="button" onClick={() => onGranularity('month')}>
            รายเดือน
          </button>
        </div>
      </header>
      <section
        className="analytics-report-actions"
        aria-label="ดาวน์โหลดรายงาน"
      >
        <button type="button" onClick={() => void exportCsv()}>
          <strong>CSV</strong>
          <span>ข้อมูลกราฟและ breakdown ตาม filter</span>
        </button>
        <button type="button" onClick={() => void exportXlsx()}>
          <strong>XLSX</strong>
          <span>Workbook พร้อม sheet รายงานและ filter</span>
        </button>
        <button type="button" onClick={() => void printReport()}>
          <strong>Print / PDF</strong>
          <span>KPI กราฟ ช่วงเวลา และคำอธิบาย metric</span>
        </button>
      </section>
      {exportStatus && (
        <p className="dashboard-status" aria-live="polite">
          {exportStatus}
        </p>
      )}
      <section className="analytics-print-context app-panel">
        <h3>ช่วงรายงาน</h3>
        <p>
          {formatDateTime(filters.from)} – {formatDateTime(filters.to)}
        </p>
        <p>
          Granularity: {filters.granularity} · Comparison: {filters.comparison}{' '}
          · Timezone: Asia/Bangkok
        </p>
      </section>
      <AnalyticsChart
        title="Report Trend"
        description="Sessions และเวลาใช้งานจริงตามช่วงรายงาน"
        option={option}
        table={{
          columns: [
            { key: 'period', label: 'ช่วงเวลา' },
            { key: 'sessions', label: 'Sessions' },
            { key: 'minutes', label: 'Active minutes' },
          ],
          rows: overview.trend.map((item) => ({
            period: item.bucket,
            sessions: item.sessions,
            minutes: Math.round(item.activeSeconds / 60),
          })),
        }}
        height={420}
        onExport={() => repository.logExport('png', filters)}
      />
    </section>
  );
}
