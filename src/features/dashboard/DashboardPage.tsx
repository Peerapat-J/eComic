import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  createDashboardRepository,
  type DashboardEpisodeMetric,
  type DashboardRepository,
} from './dashboardRepository';

type DashboardState =
  | { status: 'loading' }
  | { status: 'ready'; metrics: DashboardEpisodeMetric[] }
  | { status: 'error'; message: string };

function formatMinutes(seconds: number) {
  return `${Math.round(seconds / 60).toLocaleString('th-TH')} นาที`;
}

export function DashboardPage({
  repository,
}: {
  repository?: DashboardRepository;
}) {
  const storedRepository = useRef<DashboardRepository | null>(null);
  const dashboardRepository =
    repository ?? (storedRepository.current ??= createDashboardRepository());
  const [series, setSeries] = useState<{ id: string; title: string }[]>([]);
  const [seriesId, setSeriesId] = useState<string | null>(null);
  const [state, setState] = useState<DashboardState>({ status: 'loading' });

  useEffect(() => {
    let cancelled = false;
    void dashboardRepository
      .listSeries()
      .then((nextSeries) => !cancelled && setSeries(nextSeries))
      .catch(() => !cancelled && setSeries([]));
    return () => {
      cancelled = true;
    };
  }, [dashboardRepository]);

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    void dashboardRepository
      .listMetrics(seriesId)
      .then((metrics) => !cancelled && setState({ status: 'ready', metrics }))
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
  }, [dashboardRepository, seriesId]);

  const summary = useMemo(() => {
    const metrics = state.status === 'ready' ? state.metrics : [];
    const reads = metrics.reduce(
      (total, metric) => total + metric.read_sessions,
      0,
    );
    const completed = metrics.reduce(
      (total, metric) => total + metric.completed_sessions,
      0,
    );
    const activeSeconds = metrics.reduce(
      (total, metric) => total + metric.total_active_seconds,
      0,
    );
    const ratings = metrics.reduce(
      (total, metric) => total + metric.rating_count,
      0,
    );
    const weightedRating = metrics.reduce(
      (total, metric) => total + metric.average_rating * metric.rating_count,
      0,
    );
    return {
      reads,
      completed,
      activeSeconds,
      ratings,
      completionRate: reads ? Math.round((completed / reads) * 100) : 0,
      averageRating: ratings ? weightedRating / ratings : 0,
    };
  }, [state]);

  return (
    <main className="dashboard-page app-shell">
      <header className="dashboard-page__header app-page-header">
        <div>
          <p className="admin-eyebrow app-eyebrow">Project Dashboard</p>
          <h1>สรุปผลการอ่าน</h1>
          <p>ข้อมูลไม่ระบุตัวตนจากตอนการ์ตูนที่เผยแพร่แล้ว</p>
        </div>
        <Link className="secondary-button app-button" to="/admin">
          กลับศูนย์ควบคุม
        </Link>
      </header>

      <label className="dashboard-filter">
        กรองตามเรื่องการ์ตูน
        <select
          className="app-control"
          value={seriesId ?? ''}
          onChange={(event) => setSeriesId(event.target.value || null)}
        >
          <option value="">ทุกเรื่อง</option>
          {series.map((item) => (
            <option key={item.id} value={item.id}>
              {item.title}
            </option>
          ))}
        </select>
      </label>

      <section aria-label="สรุปตัวเลขการอ่าน" className="dashboard-summary">
        <Metric
          label="เริ่มอ่าน"
          value={summary.reads.toLocaleString('th-TH')}
        />
        <Metric
          label="อ่านจบ"
          value={summary.completed.toLocaleString('th-TH')}
        />
        <Metric label="อัตราอ่านจบ" value={`${summary.completionRate}%`} />
        <Metric
          label="เวลาอ่านรวม"
          value={formatMinutes(summary.activeSeconds)}
        />
        <Metric
          label="คะแนนเฉลี่ย"
          value={
            summary.ratings ? `${summary.averageRating.toFixed(1)} / 5` : '-'
          }
          detail={`${summary.ratings.toLocaleString('th-TH')} คะแนน`}
        />
      </section>

      {state.status === 'loading' && (
        <p className="dashboard-status app-status">กำลังโหลดสถิติ…</p>
      )}
      {state.status === 'error' && (
        <p
          className="dashboard-status dashboard-status--error app-status app-status--error"
          role="alert"
        >
          {state.message}
        </p>
      )}
      {state.status === 'ready' && !state.metrics.length && (
        <p className="dashboard-status app-status">
          ยังไม่มีตอนที่เผยแพร่หรือสถิติการอ่าน
        </p>
      )}
      {state.status === 'ready' && state.metrics.length > 0 && (
        <section
          className="dashboard-table-wrap app-table-wrap"
          aria-label="สถิติแยกตามตอน"
        >
          <table className="dashboard-table app-table">
            <thead>
              <tr>
                <th>เรื่อง / ตอน</th>
                <th>เริ่มอ่าน</th>
                <th>อ่านจบ</th>
                <th>เวลาเฉลี่ย</th>
                <th>คะแนน</th>
              </tr>
            </thead>
            <tbody>
              {state.metrics.map((metric) => (
                <tr key={metric.episode_id}>
                  <td data-label="เรื่อง / ตอน">
                    <strong>{metric.series_title}</strong>
                    <span>
                      EP. {String(metric.episode_number).padStart(2, '0')} ·{' '}
                      {metric.episode_title}
                    </span>
                  </td>
                  <td data-label="เริ่มอ่าน">
                    {metric.read_sessions.toLocaleString('th-TH')}
                  </td>
                  <td data-label="อ่านจบ">
                    {metric.completed_sessions.toLocaleString('th-TH')}
                  </td>
                  <td data-label="เวลาเฉลี่ย">
                    {formatMinutes(metric.average_active_seconds)}
                  </td>
                  <td data-label="คะแนน">
                    {metric.rating_count
                      ? `${metric.average_rating.toFixed(1)} / 5 (${metric.rating_count})`
                      : '-'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </main>
  );
}

function Metric({
  label,
  value,
  detail,
}: {
  label: string;
  value: string;
  detail?: string;
}) {
  return (
    <article className="app-panel">
      <span>{label}</span>
      <strong>{value}</strong>
      {detail && <small>{detail}</small>}
    </article>
  );
}
