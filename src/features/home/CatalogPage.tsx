import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ContentRepository } from '../../lib/content/contentRepository';
import type { ComicEpisode, ComicSeries } from '../../lib/content/types';
import { getHomeContentRepository } from './contentSource';
import { episodePath } from '../reader/readerState';

type CatalogState =
  | { status: 'loading' }
  | { status: 'empty' }
  | { status: 'error'; message: string }
  | {
      status: 'ready';
      catalog: Array<{ series: ComicSeries; episodes: ComicEpisode[] }>;
    };

type CatalogPageProps = {
  repository?: ContentRepository;
};

const pageTitle = 'ห้องเรียนประหยัดพลังงาน';

export function CatalogPage({ repository }: CatalogPageProps) {
  const defaultRepository = useRef<ContentRepository | null>(null);
  const resolvedRepository =
    repository ?? (defaultRepository.current ??= getHomeContentRepository());
  const [state, setState] = useState<CatalogState>({ status: 'loading' });
  const publishedEpisodeCount =
    state.status === 'ready'
      ? state.catalog.reduce((total, item) => total + item.episodes.length, 0)
      : null;

  useEffect(() => {
    let cancelled = false;

    async function loadCatalog() {
      try {
        const seriesList = await resolvedRepository.listPublishedSeries();
        if (!seriesList.length) {
          if (!cancelled) {
            setState({ status: 'empty' });
          }
          return;
        }

        const catalog = await Promise.all(
          seriesList.map(async (series) => ({
            series,
            episodes: await resolvedRepository.listPublishedEpisodes(
              series.slug,
            ),
          })),
        );
        if (!cancelled) {
          setState({ status: 'ready', catalog });
        }
      } catch (error) {
        if (!cancelled) {
          setState({
            status: 'error',
            message:
              error instanceof Error
                ? error.message
                : 'ไม่สามารถโหลดเนื้อหาได้',
          });
        }
      }
    }

    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [resolvedRepository]);

  return (
    <main className="catalog-page app-shell">
      <header className="site-header">
        <a className="wordmark" href="#/" aria-label="eComic หน้าหลัก">
          <span>e</span>Comic
        </a>
        <p>การ์ตูนความรู้พลังงานและสิ่งแวดล้อม</p>
        <span className="header-status">
          {publishedEpisodeCount === null
            ? 'PUBLIC LIBRARY'
            : `${publishedEpisodeCount} ตอน`}
        </span>
      </header>

      {state.status === 'loading' && <LoadingState />}
      {state.status === 'empty' && <EmptyState />}
      {state.status === 'error' && <ErrorState message={state.message} />}
      {state.status === 'ready' && (
        <div className="series-catalog">
          {state.catalog.map(({ series, episodes }, index) => (
            <SeriesLaunch
              key={series.id}
              series={series}
              episodes={episodes}
              seriesNumber={index + 1}
            />
          ))}
        </div>
      )}
      <footer className="catalog-footer">
        <Link to="/privacy">Privacy Notice และข้อมูล Analytics</Link>
      </footer>
    </main>
  );
}

function SeriesLaunch({
  series,
  episodes,
  seriesNumber,
}: {
  series: ComicSeries;
  episodes: ComicEpisode[];
  seriesNumber: number;
}) {
  const coverImagePath =
    series.cover_image_path ??
    episodes.find((episode) => episode.cover_image_path)?.cover_image_path ??
    null;

  return (
    <div className="series-launch">
      <section
        className="series-intro"
        aria-labelledby={`series-title-${series.id}`}
      >
        <div className="cover-frame app-panel">
          {coverImagePath ? (
            <img src={coverImagePath} alt={`ปก ${series.title}`} />
          ) : (
            <div className="cover-empty" aria-hidden="true" />
          )}
        </div>

        <div className="series-copy">
          <p className="series-kicker">
            {series.slug.replaceAll('-', ' ').toUpperCase()} / SERIES{' '}
            {String(seriesNumber).padStart(2, '0')}
          </p>
          <h1 id={`series-title-${series.id}`}>{series.title}</h1>
          <p className="series-deck">{series.description}</p>
          <dl className="series-meta">
            <div>
              <dt>รูปแบบ</dt>
              <dd>การ์ตูนความรู้</dd>
            </div>
            <div>
              <dt>สถานะ</dt>
              <dd>เผยแพร่แล้ว</dd>
            </div>
            <div>
              <dt>ตอนที่อ่านได้</dt>
              <dd>{episodes.length} ตอน</dd>
            </div>
          </dl>
        </div>
      </section>

      <section
        className="episode-section"
        aria-labelledby={`episodes-title-${series.id}`}
      >
        <div className="section-heading">
          <div>
            <p>เริ่มต้นที่นี่</p>
            <h2 id={`episodes-title-${series.id}`}>ตอนที่เผยแพร่</h2>
          </div>
          <span>{episodes.length} ตอน</span>
        </div>

        {episodes.length ? (
          <div className="episode-list">
            {episodes.map((episode) => (
              <EpisodeCard
                key={episode.id}
                episode={episode}
                seriesSlug={series.slug}
              />
            ))}
          </div>
        ) : (
          <EpisodeEmptyState />
        )}
        <p className="future-note">
          เรื่องนี้จะค่อย ๆ เพิ่มตอนใหม่ในอนาคต — ทุกตอนยังอยู่ในที่เดียวกัน
        </p>
      </section>
    </div>
  );
}

function EpisodeCard({
  episode,
  seriesSlug,
}: {
  episode: ComicEpisode;
  seriesSlug: string;
}) {
  return (
    <Link className="episode-card" to={episodePath(seriesSlug, episode.slug)}>
      <span
        className="episode-number"
        aria-label={`ตอนที่ ${episode.episode_number}`}
      >
        {String(episode.episode_number).padStart(2, '0')}
      </span>
      <div>
        <p className="episode-label">ตอนที่ {episode.episode_number}</p>
        <h3>{episode.title}</h3>
        <p>{episode.description}</p>
      </div>
      <div className="episode-action">
        <span>เปิดอ่าน</span>
        <span className="published-mark">เผยแพร่แล้ว</span>
      </div>
    </Link>
  );
}

function LoadingState() {
  return (
    <section className="status-panel app-status" aria-live="polite">
      <p>กำลังโหลด {pageTitle}</p>
    </section>
  );
}

function EmptyState() {
  return (
    <section className="status-panel app-status">
      <p>ยังไม่มีตอนที่เผยแพร่</p>
      <span>โปรดกลับมาติดตามอีกครั้ง</span>
    </section>
  );
}

function EpisodeEmptyState() {
  return <div className="episode-empty">กำลังเตรียมตอนแรก</div>;
}

function ErrorState({ message }: { message: string }) {
  return (
    <section
      className="status-panel status-panel--error app-status app-status--error"
      role="alert"
    >
      <p>ยังโหลดเนื้อหาไม่ได้</p>
      <span>{message}</span>
    </section>
  );
}
