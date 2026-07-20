import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { useEffect, useRef, useState } from 'react';
import type { Database } from '../../lib/content/database.types';
import { getOrCreateAnonymousVisitorId } from '../analytics/anonymousVisitor';
import { useSiteAnalytics } from '../analytics/siteAnalytics';

const ratingStorageKey = 'ecomic.episode-ratings';

export type ReadingMode = 'page' | 'scroll' | 'slide' | 'flip';

export type ReaderEnvironment = {
  deviceType: 'desktop' | 'mobile' | 'tablet';
  operatingSystem: string;
  browser: string;
  screenBucket: string;
  entrySource: 'direct' | 'line' | 'qr' | 'school-site';
};

export type ReaderSessionSnapshot = {
  id: string;
  visitorId: string;
  episodeId: string;
  activeSeconds: number;
  maxPageNumber: number;
  completed: boolean;
  mode: ReadingMode;
  environment: ReaderEnvironment;
};

export type EpisodeRatingSummary = {
  averageRating: number;
  ratingCount: number;
};

export interface ReaderAnalyticsRepository {
  startSession(session: ReaderSessionSnapshot): Promise<void>;
  recordProgress(session: ReaderSessionSnapshot): Promise<void>;
  endSession(session: ReaderSessionSnapshot): Promise<void>;
  endSessionOnPageExit(session: ReaderSessionSnapshot): void;
  getRatingSummary(episodeId: string): Promise<EpisodeRatingSummary>;
  upsertRating(input: {
    episodeId: string;
    visitorId: string;
    rating: number;
  }): Promise<void>;
}

export function calculateActiveSeconds(activeMilliseconds: number): number {
  return Math.max(0, Math.floor(activeMilliseconds / 1_000));
}

export function isReadingComplete(
  maxPageNumber: number,
  pageCount: number,
): boolean {
  return pageCount > 0 && maxPageNumber >= pageCount;
}

export function calculateRatingSummary(
  ratings: number[],
): EpisodeRatingSummary {
  if (!ratings.length) {
    return { averageRating: 0, ratingCount: 0 };
  }

  const averageRating =
    ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length;

  return {
    averageRating: Math.round(averageRating * 10) / 10,
    ratingCount: ratings.length,
  };
}

export function detectReaderEnvironment(): ReaderEnvironment {
  const userAgent = navigator.userAgent;
  const width = window.innerWidth;
  const source = getReaderEntrySource();

  return {
    deviceType: /iPad|Tablet/i.test(userAgent)
      ? 'tablet'
      : /Mobi|Android|iPhone/i.test(userAgent)
        ? 'mobile'
        : 'desktop',
    operatingSystem: /Android/i.test(userAgent)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(userAgent)
        ? 'iOS'
        : /Windows/i.test(userAgent)
          ? 'Windows'
          : /Mac OS X/i.test(userAgent)
            ? 'macOS'
            : /Linux/i.test(userAgent)
              ? 'Linux'
              : 'Other',
    browser: /Edg/i.test(userAgent)
      ? 'Edge'
      : /Firefox/i.test(userAgent)
        ? 'Firefox'
        : /Chrome|CriOS/i.test(userAgent)
          ? 'Chrome'
          : /Safari/i.test(userAgent)
            ? 'Safari'
            : 'Other',
    screenBucket: width < 700 ? 'small' : width < 1_024 ? 'medium' : 'large',
    entrySource:
      source === 'line' || source === 'qr' || source === 'school-site'
        ? source
        : 'direct',
  };
}

function getReaderEntrySource(): string | null {
  const { hash, search } = window.location;
  const queryStart = hash.indexOf('?');
  const query = queryStart === -1 ? search : hash.slice(queryStart + 1);

  return new URLSearchParams(query).get('source');
}

export function createReaderAnalyticsRepository(): ReaderAnalyticsRepository {
  const url = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return new LocalReaderAnalyticsRepository();
  }

  return new SupabaseReaderAnalyticsRepository(
    createClient<Database>(url, anonKey, {
      auth: {
        persistSession: false,
        storageKey: 'ecomic.reader-analytics',
      },
    }),
    url,
    anonKey,
  );
}

export function useReadingAnalytics({
  repository,
  episodeId,
  pageCount,
  pageNumber,
  mode,
}: {
  repository: ReaderAnalyticsRepository;
  episodeId: string;
  pageCount: number;
  pageNumber: number;
  mode: ReadingMode;
}) {
  const { trackEvent } = useSiteAnalytics();
  const snapshotRef = useRef<ReaderSessionSnapshot | null>(null);
  const activeStartedAtRef = useRef<number | null>(null);
  const activeMillisecondsRef = useRef(0);
  const readerStateRef = useRef({ mode, pageCount, pageNumber });
  readerStateRef.current = { mode, pageCount, pageNumber };

  useEffect(() => {
    const startedAt = Date.now();
    const readerState = readerStateRef.current;
    const session: ReaderSessionSnapshot = {
      id: createIdentifier(),
      visitorId: getOrCreateAnonymousVisitorId(),
      episodeId,
      activeSeconds: 0,
      maxPageNumber: readerState.pageNumber,
      completed: isReadingComplete(
        readerState.pageNumber,
        readerState.pageCount,
      ),
      mode: readerState.mode,
      environment: detectReaderEnvironment(),
    };
    snapshotRef.current = session;
    activeStartedAtRef.current =
      document.visibilityState === 'visible' ? startedAt : null;
    activeMillisecondsRef.current = 0;
    void repository.startSession(session).catch(() => undefined);

    let sessionEnded = false;
    const createProgressSnapshot = (): ReaderSessionSnapshot | null => {
      const snapshot = snapshotRef.current;
      if (!snapshot) {
        return null;
      }

      if (activeStartedAtRef.current !== null) {
        activeMillisecondsRef.current +=
          Date.now() - activeStartedAtRef.current;
        activeStartedAtRef.current = Date.now();
      }

      const nextSnapshot = {
        ...snapshot,
        activeSeconds: calculateActiveSeconds(activeMillisecondsRef.current),
      };
      snapshotRef.current = nextSnapshot;

      return nextSnapshot;
    };

    const flushProgress = (event: 'progress' | 'ended') => {
      if (event === 'ended' && sessionEnded) {
        return;
      }

      const nextSnapshot = createProgressSnapshot();
      if (!nextSnapshot) {
        return;
      }

      if (event === 'ended') {
        sessionEnded = true;
      }

      trackEvent('reading_progress', {
        episodeId,
        activeSeconds: nextSnapshot.activeSeconds,
        maxPageNumber: nextSnapshot.maxPageNumber,
        completed: nextSnapshot.completed,
        readingMode: nextSnapshot.mode,
        lifecycle: event,
      });

      const request =
        event === 'ended'
          ? repository.endSession(nextSnapshot)
          : repository.recordProgress(nextSnapshot);
      void request.catch(() => undefined);
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushProgress('progress');
        activeStartedAtRef.current = null;
        return;
      }

      activeStartedAtRef.current = Date.now();
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    const timer = window.setInterval(() => flushProgress('progress'), 30_000);

    const onPageHide = () => {
      if (sessionEnded) {
        return;
      }

      const snapshot = createProgressSnapshot();
      if (snapshot) {
        sessionEnded = true;
        repository.endSessionOnPageExit(snapshot);
      }
    };

    window.addEventListener('pagehide', onPageHide);

    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pagehide', onPageHide);
      flushProgress('ended');
      snapshotRef.current = null;
      activeStartedAtRef.current = null;
    };
  }, [episodeId, repository, trackEvent]);

  useEffect(() => {
    const snapshot = snapshotRef.current;
    if (!snapshot) {
      return;
    }

    const nextSnapshot = {
      ...snapshot,
      mode,
      maxPageNumber: Math.max(snapshot.maxPageNumber, pageNumber),
      completed: snapshot.completed || isReadingComplete(pageNumber, pageCount),
    };
    snapshotRef.current = nextSnapshot;
    void repository.recordProgress(nextSnapshot).catch(() => undefined);
  }, [mode, pageCount, pageNumber, repository]);
}

export function useEpisodeRating({
  repository,
  episodeId,
}: {
  repository: ReaderAnalyticsRepository;
  episodeId: string;
}) {
  const { trackEvent } = useSiteAnalytics();
  const [summary, setSummary] = useState<EpisodeRatingSummary>({
    averageRating: 0,
    ratingCount: 0,
  });
  const [rating, setRating] = useState<number | null>(() =>
    readLocalRating(episodeId),
  );
  const [ratingError, setRatingError] = useState<string | null>(null);

  useEffect(() => {
    let isCurrent = true;
    setRating(readLocalRating(episodeId));
    setRatingError(null);
    void repository
      .getRatingSummary(episodeId)
      .then((nextSummary) => {
        if (isCurrent) {
          setSummary(nextSummary);
        }
      })
      .catch(() => undefined);

    return () => {
      isCurrent = false;
    };
  }, [episodeId, repository]);

  const submitRating = async (nextRating: number) => {
    const previousRating = rating;
    const visitorId = getOrCreateAnonymousVisitorId();
    setRatingError(null);
    writeLocalRating(episodeId, nextRating);
    setRating(nextRating);

    try {
      await repository.upsertRating({
        episodeId,
        visitorId,
        rating: nextRating,
      });
      trackEvent('rating_submitted', { episodeId, rating: nextRating });
      setSummary(await repository.getRatingSummary(episodeId));
    } catch {
      if (previousRating === null) {
        removeLocalRating(episodeId);
      } else {
        writeLocalRating(episodeId, previousRating);
      }
      setRating(previousRating);
      setRatingError('ส่งคะแนนไม่สำเร็จ กรุณาลองอีกครั้ง');
    }
  };

  return { rating, ratingError, summary, submitRating };
}

class SupabaseReaderAnalyticsRepository implements ReaderAnalyticsRepository {
  constructor(
    private readonly client: SupabaseClient<Database>,
    private readonly url: string,
    private readonly anonKey: string,
  ) {}

  async startSession(session: ReaderSessionSnapshot) {
    const { error } = await this.client.from('reader_sessions').insert({
      id: session.id,
      visitor_id: session.visitorId,
      episode_id: session.episodeId,
      active_seconds: session.activeSeconds,
      max_page_number: session.maxPageNumber,
      completed_at: session.completed ? new Date().toISOString() : null,
      reading_mode: session.mode,
      device_type: session.environment.deviceType,
      operating_system: session.environment.operatingSystem,
      browser: session.environment.browser,
      screen_bucket: session.environment.screenBucket,
      entry_source: session.environment.entrySource,
    });
    if (error) throw error;

    await this.insertEvent(session, 'started');
  }

  async recordProgress(session: ReaderSessionSnapshot) {
    const { error } = await this.client.rpc('record_reader_session_progress', {
      p_session_id: session.id,
      p_visitor_id: session.visitorId,
      p_active_seconds: session.activeSeconds,
      p_max_page_number: session.maxPageNumber,
      p_completed: session.completed,
      p_reading_mode: session.mode,
    });
    if (error) throw error;

    await this.insertEvent(session, 'progress');
  }

  async endSession(session: ReaderSessionSnapshot) {
    const { error } = await this.client.rpc('finalize_reader_session', {
      p_session_id: session.id,
      p_visitor_id: session.visitorId,
      p_active_seconds: session.activeSeconds,
      p_max_page_number: session.maxPageNumber,
      p_completed: session.completed,
      p_reading_mode: session.mode,
    });
    if (error) throw error;
  }

  endSessionOnPageExit(session: ReaderSessionSnapshot) {
    void fetch(`${this.url}/rest/v1/rpc/finalize_reader_session`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: this.anonKey,
        Authorization: `Bearer ${this.anonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_session_id: session.id,
        p_visitor_id: session.visitorId,
        p_active_seconds: session.activeSeconds,
        p_max_page_number: session.maxPageNumber,
        p_completed: session.completed,
        p_reading_mode: session.mode,
      }),
    }).catch(() => undefined);
  }

  async getRatingSummary(episodeId: string): Promise<EpisodeRatingSummary> {
    const { data, error } = await this.client
      .from('episode_rating_summaries')
      .select('average_rating, rating_count')
      .eq('episode_id', episodeId)
      .maybeSingle();
    if (error) throw error;

    return {
      averageRating: data?.average_rating ?? 0,
      ratingCount: data?.rating_count ?? 0,
    };
  }

  async upsertRating({
    episodeId,
    visitorId,
    rating,
  }: {
    episodeId: string;
    visitorId: string;
    rating: number;
  }) {
    const { error } = await this.client.rpc('submit_episode_rating', {
      p_episode_id: episodeId,
      p_visitor_id: visitorId,
      p_rating: rating,
    });
    if (error) throw error;
  }

  private async insertEvent(
    session: ReaderSessionSnapshot,
    eventType: 'started' | 'progress',
  ) {
    const { error } = await this.client.rpc('record_reading_event', {
      p_session_id: session.id,
      p_visitor_id: session.visitorId,
      p_event_type: eventType,
      p_active_seconds: session.activeSeconds,
      p_max_page_number: session.maxPageNumber,
      p_completed: session.completed,
    });
    if (error) throw error;
  }
}

class LocalReaderAnalyticsRepository implements ReaderAnalyticsRepository {
  async startSession() {}
  async recordProgress() {}
  async endSession() {}
  endSessionOnPageExit() {}

  async getRatingSummary(episodeId: string): Promise<EpisodeRatingSummary> {
    const rating = readLocalRating(episodeId);
    return rating === null
      ? { averageRating: 0, ratingCount: 0 }
      : { averageRating: rating, ratingCount: 1 };
  }

  async upsertRating() {}
}

function createIdentifier(): string {
  if (typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `00000000-0000-4000-8000-${Math.random()
    .toString(16)
    .slice(2)
    .padEnd(12, '0')
    .slice(0, 12)}`;
}

function readLocalRating(episodeId: string): number | null {
  const ratings = JSON.parse(
    window.localStorage.getItem(ratingStorageKey) ?? '{}',
  ) as Record<string, number>;
  const rating = ratings[episodeId];
  return rating && rating >= 1 && rating <= 5 ? rating : null;
}

function writeLocalRating(episodeId: string, rating: number) {
  const ratings = JSON.parse(
    window.localStorage.getItem(ratingStorageKey) ?? '{}',
  ) as Record<string, number>;
  ratings[episodeId] = rating;
  window.localStorage.setItem(ratingStorageKey, JSON.stringify(ratings));
}

function removeLocalRating(episodeId: string) {
  const ratings = JSON.parse(
    window.localStorage.getItem(ratingStorageKey) ?? '{}',
  ) as Record<string, number>;
  delete ratings[episodeId];
  window.localStorage.setItem(ratingStorageKey, JSON.stringify(ratings));
}
