/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { useLocation } from 'react-router-dom';
import { getOrCreateAnonymousVisitorId } from './anonymousVisitor';

const sessionStorageKey = 'ecomic.analytics-session';
const retryStorageKey = 'ecomic.analytics-retry-queue';
const sessionIdleMilliseconds = 30 * 60 * 1_000;
const flushIntervalMilliseconds = 15_000;
const maximumRetryEvents = 200;

export type AnalyticsEventName =
  | 'page_view_started'
  | 'page_view_progress'
  | 'page_view_ended'
  | 'reader_content_linked'
  | 'reader_page_engaged'
  | 'reading_progress'
  | 'rating_submitted'
  | 'session_ended';

export type AnalyticsEvent = {
  id: string;
  name: AnalyticsEventName;
  version: number;
  occurredAt: string;
  properties: Record<string, unknown>;
};

export type AnalyticsRoute = {
  path: string;
  search?: string;
};

type StoredSession = {
  sessionId: string;
  visitorId: string;
  token: string;
  lastActivityAt: number;
};

export interface AnalyticsTransport {
  startSession(input: {
    session: {
      id: string;
      visitorId: string;
      path: string;
      routeGroup: 'public' | 'auth' | 'admin';
      referrerHost?: string;
      referrerPath?: string;
      source: string;
      screenBucket: string;
    };
  }): Promise<{ token: string }>;
  sendEvents(input: {
    sessionId: string;
    visitorId: string;
    token: string;
    events: AnalyticsEvent[];
    keepalive?: boolean;
  }): Promise<void>;
}

type ActivePageView = {
  id: string;
  route: AnalyticsRoute;
  startedAt: number;
  activeMilliseconds: number;
  activeStartedAt: number | null;
  scrollDepth: number;
};

export class SiteAnalyticsTracker {
  private session: StoredSession | null = null;
  private startPromise: Promise<StoredSession> | null = null;
  private pageView: ActivePageView | null = null;
  private pendingEvents: AnalyticsEvent[] = [];
  private flushTimer: number | null = null;
  private sessionActiveMilliseconds = 0;
  private sessionActiveStartedAt: number | null = null;
  private attached = false;

  constructor(
    private readonly transport: AnalyticsTransport,
    private readonly now: () => number = () => Date.now(),
  ) {}

  attach() {
    if (this.attached) return;
    this.attached = true;
    this.restoreSession();
    this.restoreRetryQueue();
    this.sessionActiveStartedAt = this.isActive() ? this.now() : null;
    document.addEventListener('visibilitychange', this.onActivityChange);
    window.addEventListener('focus', this.onActivityChange);
    window.addEventListener('blur', this.onActivityChange);
    window.addEventListener('scroll', this.onScroll, { passive: true });
    window.addEventListener('online', this.onOnline);
    window.addEventListener('pagehide', this.onPageHide);
    this.flushTimer = window.setInterval(() => {
      this.queuePageProgress();
      void this.flush();
    }, flushIntervalMilliseconds);
  }

  detach() {
    if (!this.attached) return;
    this.attached = false;
    document.removeEventListener('visibilitychange', this.onActivityChange);
    window.removeEventListener('focus', this.onActivityChange);
    window.removeEventListener('blur', this.onActivityChange);
    window.removeEventListener('scroll', this.onScroll);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('pagehide', this.onPageHide);
    if (this.flushTimer !== null) window.clearInterval(this.flushTimer);
    this.flushTimer = null;
    this.queuePageProgress();
    void this.flush();
  }

  trackRoute(route: AnalyticsRoute) {
    const normalizedRoute = {
      path: sanitizeAnalyticsPath(route.path),
      search: route.search ?? '',
    };
    if (this.pageView?.route.path === normalizedRoute.path) return;
    this.closePageView(false);
    const startedAt = this.now();
    this.pageView = {
      id: createIdentifier(),
      route: normalizedRoute,
      startedAt,
      activeMilliseconds: 0,
      activeStartedAt: this.isActive() ? startedAt : null,
      scrollDepth: calculateScrollDepth(),
    };
    this.queueEvent('page_view_started', {
      pageViewId: this.pageView.id,
      path: normalizedRoute.path,
      routeGroup: classifyRouteGroup(normalizedRoute.path),
      totalActiveSeconds: this.getSessionActiveSeconds(),
    });
  }

  trackEvent(
    name: Exclude<
      AnalyticsEventName,
      'page_view_started' | 'page_view_progress' | 'page_view_ended'
    >,
    properties: Record<string, unknown>,
  ) {
    this.queueEvent(name, {
      ...properties,
      path: this.pageView?.route.path ?? '/',
      totalActiveSeconds: this.getSessionActiveSeconds(),
    });
  }

  async flush(keepalive = false) {
    if (!this.pendingEvents.length) return;
    const events = this.pendingEvents.splice(0, 50);
    try {
      const session = await this.ensureSession();
      await this.transport.sendEvents({ ...session, events, keepalive });
      this.writeStoredSession({ ...session, lastActivityAt: this.now() });
      if (this.pendingEvents.length) await this.flush(keepalive);
    } catch {
      this.pendingEvents.unshift(...events);
      this.persistRetryQueue();
    }
  }

  private readonly onActivityChange = () => {
    const now = this.now();
    this.updateActiveClocks(now);
    const nextActive = this.isActive();
    this.sessionActiveStartedAt = nextActive ? now : null;
    if (this.pageView) this.pageView.activeStartedAt = nextActive ? now : null;
    if (!nextActive) {
      this.queuePageProgress();
      void this.flush();
    }
  };

  private readonly onScroll = () => {
    if (this.pageView) {
      this.pageView.scrollDepth = Math.max(
        this.pageView.scrollDepth,
        calculateScrollDepth(),
      );
    }
  };

  private readonly onOnline = () => {
    void this.flush();
  };

  private readonly onPageHide = () => {
    this.closePageView(true);
    this.queueEvent('session_ended', {
      path: this.pageView?.route.path ?? sanitizeAnalyticsPath(location.hash),
      totalActiveSeconds: this.getSessionActiveSeconds(),
    });
    void this.flush(true);
  };

  private queuePageProgress() {
    if (!this.pageView) return;
    this.updateActiveClocks(this.now());
    this.queueEvent('page_view_progress', {
      pageViewId: this.pageView.id,
      path: this.pageView.route.path,
      activeSeconds: millisecondsToSeconds(this.pageView.activeMilliseconds),
      scrollDepth: this.pageView.scrollDepth,
      totalActiveSeconds: this.getSessionActiveSeconds(),
    });
  }

  private closePageView(keepalive: boolean) {
    if (!this.pageView) return;
    this.updateActiveClocks(this.now());
    this.queueEvent('page_view_ended', {
      pageViewId: this.pageView.id,
      path: this.pageView.route.path,
      activeSeconds: millisecondsToSeconds(this.pageView.activeMilliseconds),
      scrollDepth: this.pageView.scrollDepth,
      totalActiveSeconds: this.getSessionActiveSeconds(),
    });
    this.pageView = null;
    void this.flush(keepalive);
  }

  private queueEvent(
    name: AnalyticsEventName,
    properties: Record<string, unknown>,
  ) {
    this.pendingEvents.push({
      id: createIdentifier(),
      name,
      version: 1,
      occurredAt: new Date(this.now()).toISOString(),
      properties,
    });
    if (this.pendingEvents.length >= 10) void this.flush();
  }

  private updateActiveClocks(now: number) {
    if (this.sessionActiveStartedAt !== null) {
      this.sessionActiveMilliseconds += now - this.sessionActiveStartedAt;
      this.sessionActiveStartedAt = now;
    }
    if (this.pageView?.activeStartedAt !== null && this.pageView) {
      this.pageView.activeMilliseconds += now - this.pageView.activeStartedAt;
      this.pageView.activeStartedAt = now;
    }
  }

  private getSessionActiveSeconds() {
    const now = this.now();
    const current =
      this.sessionActiveStartedAt === null
        ? 0
        : now - this.sessionActiveStartedAt;
    return millisecondsToSeconds(this.sessionActiveMilliseconds + current);
  }

  private isActive() {
    const focused =
      typeof document.hasFocus !== 'function' || document.hasFocus();
    return document.visibilityState === 'visible' && focused;
  }

  private async ensureSession(): Promise<StoredSession> {
    const now = this.now();
    if (
      this.session &&
      now - this.session.lastActivityAt < sessionIdleMilliseconds
    ) {
      return this.session;
    }
    if (this.startPromise) return this.startPromise;

    const previous = this.session;
    this.session = null;
    if (previous) window.sessionStorage.removeItem(sessionStorageKey);
    const visitorId = getOrCreateAnonymousVisitorId();
    const sessionId = createIdentifier();
    const route = this.pageView?.route ?? {
      path: sanitizeAnalyticsPath(window.location.hash),
      search: '',
    };
    const referrer = sanitizeReferrer(document.referrer);
    this.startPromise = this.transport
      .startSession({
        session: {
          id: sessionId,
          visitorId,
          path: route.path,
          routeGroup: classifyRouteGroup(route.path),
          referrerHost: referrer?.host,
          referrerPath: referrer?.path,
          source: readAcquisitionSource(route.search ?? ''),
          screenBucket: getScreenBucket(window.innerWidth),
        },
      })
      .then(({ token }) => {
        const session = { sessionId, visitorId, token, lastActivityAt: now };
        this.session = session;
        this.writeStoredSession(session);
        return session;
      })
      .finally(() => {
        this.startPromise = null;
      });

    return this.startPromise;
  }

  private restoreSession() {
    try {
      const stored = JSON.parse(
        window.sessionStorage.getItem(sessionStorageKey) ?? 'null',
      ) as StoredSession | null;
      if (
        stored &&
        this.now() - stored.lastActivityAt < sessionIdleMilliseconds
      ) {
        this.session = stored;
      }
    } catch {
      window.sessionStorage.removeItem(sessionStorageKey);
    }
  }

  private writeStoredSession(session: StoredSession) {
    this.session = session;
    window.sessionStorage.setItem(sessionStorageKey, JSON.stringify(session));
  }

  private restoreRetryQueue() {
    try {
      const stored = JSON.parse(
        window.localStorage.getItem(retryStorageKey) ?? 'null',
      ) as { session: StoredSession; events: AnalyticsEvent[] } | null;
      if (
        stored &&
        this.now() - stored.session.lastActivityAt < sessionIdleMilliseconds
      ) {
        this.session ??= stored.session;
        this.pendingEvents.push(...stored.events.slice(-maximumRetryEvents));
      }
      window.localStorage.removeItem(retryStorageKey);
    } catch {
      window.localStorage.removeItem(retryStorageKey);
    }
  }

  private persistRetryQueue() {
    if (!this.session) return;
    window.localStorage.setItem(
      retryStorageKey,
      JSON.stringify({
        session: this.session,
        events: this.pendingEvents.slice(-maximumRetryEvents),
      }),
    );
  }
}

class EdgeAnalyticsTransport implements AnalyticsTransport {
  constructor(private readonly endpoint: string) {}

  async startSession(input: Parameters<AnalyticsTransport['startSession']>[0]) {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'start', ...input }),
    });
    if (!response.ok) throw new Error('analytics session could not start');
    return (await response.json()) as { token: string };
  }

  async sendEvents(input: Parameters<AnalyticsTransport['sendEvents']>[0]) {
    const response = await fetch(this.endpoint, {
      method: 'POST',
      keepalive: input.keepalive,
      headers: {
        'Content-Type': 'application/json',
        'X-Analytics-Session': input.token,
      },
      body: JSON.stringify({
        action: 'events',
        sessionId: input.sessionId,
        visitorId: input.visitorId,
        events: input.events,
      }),
    });
    if (!response.ok) throw new Error('analytics events could not be sent');
  }
}

type SiteAnalyticsContextValue = {
  trackEvent: SiteAnalyticsTracker['trackEvent'];
};

const SiteAnalyticsContext = createContext<SiteAnalyticsContextValue>({
  trackEvent: () => undefined,
});

export function SiteAnalyticsProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const tracker = useMemo(() => createDefaultTracker(), []);

  useEffect(() => {
    tracker?.attach();
    return () => tracker?.detach();
  }, [tracker]);

  useEffect(() => {
    tracker?.trackRoute({ path: location.pathname, search: location.search });
  }, [location.pathname, location.search, tracker]);

  const trackEvent = useCallback<SiteAnalyticsContextValue['trackEvent']>(
    (name, properties) => tracker?.trackEvent(name, properties),
    [tracker],
  );
  const value = useMemo(() => ({ trackEvent }), [trackEvent]);
  return (
    <SiteAnalyticsContext.Provider value={value}>
      {children}
    </SiteAnalyticsContext.Provider>
  );
}

export function useSiteAnalytics() {
  return useContext(SiteAnalyticsContext);
}

export function useReaderPageEngagement({
  episodeId,
  pageId,
  pageNumber,
  visibleRatio,
  enabled = true,
}: {
  episodeId: string;
  pageId?: string;
  pageNumber: number;
  visibleRatio: number;
  enabled?: boolean;
}) {
  const { trackEvent } = useSiteAnalytics();
  const activeRef = useRef<{
    episodeId: string;
    pageId?: string;
    pageNumber: number;
    visibleRatio: number;
    startedAt: number | null;
  } | null>(null);
  const visibleRatioRef = useRef(visibleRatio);
  visibleRatioRef.current = visibleRatio;

  const flush = useCallback(() => {
    const active = activeRef.current;
    if (!active) return;
    const now = Date.now();
    const startedAt = active.startedAt;
    active.startedAt = isReaderPageActive(active.visibleRatio) ? now : null;
    if (startedAt === null) return;
    const activeSeconds = millisecondsToSeconds(now - startedAt);
    if (activeSeconds < 1) return;
    trackEvent('reader_page_engaged', {
      episodeId: active.episodeId,
      pageId: active.pageId,
      pageNumber: active.pageNumber,
      activeSeconds,
      visibleRatio: active.visibleRatio,
    });
  }, [trackEvent]);

  useEffect(() => {
    trackEvent('reader_content_linked', { episodeId });
  }, [episodeId, trackEvent]);

  useEffect(() => {
    if (!enabled) {
      activeRef.current = null;
      return;
    }
    activeRef.current = {
      episodeId,
      pageId,
      pageNumber,
      visibleRatio: visibleRatioRef.current,
      startedAt: isReaderPageActive(visibleRatioRef.current)
        ? Date.now()
        : null,
    };
    const timer = window.setInterval(flush, flushIntervalMilliseconds);
    const onVisibilityChange = () => flush();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flush();
      activeRef.current = null;
    };
  }, [enabled, episodeId, flush, pageId, pageNumber]);

  useEffect(() => {
    const active = activeRef.current;
    if (!active) return;
    const wasActive = isReaderPageActive(active.visibleRatio);
    const isActive = isReaderPageActive(visibleRatio);
    if (wasActive && !isActive) flush();
    active.visibleRatio = visibleRatio;
    if (!wasActive && isActive) active.startedAt = Date.now();
  }, [flush, visibleRatio]);
}

export function sanitizeAnalyticsPath(value: string) {
  const raw = value.startsWith('#') ? value.slice(1) : value;
  const path = raw.split('?')[0]?.split('#')[0] || '/';
  return `/${path.replace(/^\/+/, '')}`.slice(0, 512);
}

export function classifyRouteGroup(path: string): 'public' | 'auth' | 'admin' {
  if (path.startsWith('/admin')) return 'admin';
  if (path === '/login' || path === '/access-denied') return 'auth';
  return 'public';
}

export function readAcquisitionSource(search: string) {
  const query = new URLSearchParams(search);
  return (
    query.get('source') ||
    query.get('utm_source') ||
    query.get('utm_medium') ||
    query.get('utm_campaign') ||
    'direct'
  ).slice(0, 128);
}

export function calculateVisibleRatio(
  bounds: Pick<DOMRect, 'top' | 'bottom' | 'height'>,
  viewportHeight: number,
) {
  const visiblePixels = Math.max(
    0,
    Math.min(bounds.bottom, viewportHeight) - Math.max(bounds.top, 0),
  );
  const denominator = Math.max(1, Math.min(bounds.height, viewportHeight));
  return Math.min(1, visiblePixels / denominator);
}

function createDefaultTracker() {
  if (import.meta.env.VITE_ANALYTICS_ENABLED !== 'true') return null;
  const configuredEndpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT;
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
  const endpoint =
    configuredEndpoint ||
    (supabaseUrl ? `${supabaseUrl}/functions/v1/analytics-ingest` : '');
  return endpoint
    ? new SiteAnalyticsTracker(new EdgeAnalyticsTransport(endpoint))
    : null;
}

function sanitizeReferrer(value: string) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return {
      host: url.host.slice(0, 255),
      path: sanitizeAnalyticsPath(url.pathname),
    };
  } catch {
    return null;
  }
}

function getScreenBucket(width: number) {
  return width < 700 ? 'small' : width < 1_024 ? 'medium' : 'large';
}

function calculateScrollDepth() {
  const root = document.documentElement;
  const available = Math.max(1, root.scrollHeight - window.innerHeight);
  return Math.min(
    100,
    Math.max(0, Math.round((window.scrollY / available) * 100)),
  );
}

function isReaderPageActive(visibleRatio: number) {
  return document.visibilityState === 'visible' && visibleRatio >= 0.5;
}

function millisecondsToSeconds(value: number) {
  return Math.max(0, Math.floor(value / 1_000));
}

function createIdentifier() {
  return typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `00000000-0000-4000-8000-${Math.random()
        .toString(16)
        .slice(2)
        .padEnd(12, '0')
        .slice(0, 12)}`;
}
