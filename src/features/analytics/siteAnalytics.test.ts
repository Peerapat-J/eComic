import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calculateVisibleRatio,
  classifyRouteGroup,
  readAcquisitionSource,
  sanitizeAnalyticsPath,
  SiteAnalyticsTracker,
  type AnalyticsEvent,
  type AnalyticsTransport,
} from './siteAnalytics';

describe('site analytics', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    vi.spyOn(document, 'hasFocus').mockReturnValue(true);
  });

  it('sanitizes routes without retaining arbitrary query data', () => {
    expect(sanitizeAnalyticsPath('/admin/dashboard?student=secret')).toBe(
      '/admin/dashboard',
    );
    expect(sanitizeAnalyticsPath('#/series/demo?utm_source=qr')).toBe(
      '/series/demo',
    );
    expect(classifyRouteGroup('/admin/dashboard')).toBe('admin');
    expect(classifyRouteGroup('/login')).toBe('auth');
    expect(classifyRouteGroup('/series/demo')).toBe('public');
  });

  it('keeps only an approved acquisition value', () => {
    expect(readAcquisitionSource('?source=qr&student=secret')).toBe('qr');
    expect(readAcquisitionSource('?utm_source=school')).toBe('school');
    expect(readAcquisitionSource('?anything=else')).toBe('direct');
  });

  it('calculates visibility against the available viewport', () => {
    expect(
      calculateVisibleRatio(
        { top: 100, bottom: 600, height: 500 } as DOMRect,
        800,
      ),
    ).toBe(1);
    expect(
      calculateVisibleRatio(
        { top: 600, bottom: 1_100, height: 500 } as DOMRect,
        800,
      ),
    ).toBe(0.4);
  });

  it('records active route time and closes the previous page view', async () => {
    let now = Date.parse('2026-07-20T00:00:00.000Z');
    const sentBatches: AnalyticsEvent[][] = [];
    const transport: AnalyticsTransport = {
      async startSession() {
        return { token: 'signed-token' };
      },
      async sendEvents({ events }) {
        sentBatches.push(events);
      },
    };
    const tracker = new SiteAnalyticsTracker(transport, () => now);
    tracker.attach();
    tracker.trackRoute({ path: '/series/energy' });
    now += 5_000;
    tracker.trackRoute({ path: '/series/water' });
    await tracker.flush();
    tracker.detach();

    const events = sentBatches.flat();
    expect(events.map((event) => event.name)).toContain('page_view_started');
    expect(events).toContainEqual(
      expect.objectContaining({
        name: 'page_view_ended',
        properties: expect.objectContaining({
          path: '/series/energy',
          activeSeconds: 5,
        }),
      }),
    );
  });
});
