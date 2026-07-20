import { createClient } from 'jsr:@supabase/supabase-js@2';

type AnalyticsSessionInput = {
  id: string;
  visitorId: string;
  path: string;
  routeGroup: 'public' | 'auth' | 'admin';
  referrerHost?: string;
  referrerPath?: string;
  source?: string;
  screenBucket?: string;
};

type AnalyticsEventInput = {
  id: string;
  name: string;
  version?: number;
  occurredAt?: string;
  properties?: Record<string, unknown>;
};

type SessionTokenPayload = {
  sessionId: string;
  visitorId: string;
  expiresAt: number;
};

const allowedEventNames = new Set([
  'page_view_started',
  'page_view_progress',
  'page_view_ended',
  'reader_content_linked',
  'reader_page_engaged',
  'reading_progress',
  'rating_submitted',
  'session_ended',
]);
const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const localOriginPattern = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
const encoder = new TextEncoder();

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const signingSecret = Deno.env.get('ANALYTICS_SESSION_SIGNING_SECRET') ?? '';
const ipHashSecret = Deno.env.get('ANALYTICS_IP_HASH_SECRET') ?? '';
const configuredOrigins = new Set(
  (Deno.env.get('ANALYTICS_ALLOWED_ORIGINS') ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
);

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (request) => {
  const origin = request.headers.get('origin') ?? '';
  const corsHeaders = createCorsHeaders(origin);

  if (!isAllowedOrigin(origin)) {
    return jsonResponse({ error: 'origin not allowed' }, 403, corsHeaders);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  if (request.method !== 'POST') {
    return jsonResponse({ error: 'method not allowed' }, 405, corsHeaders);
  }
  if (!supabaseUrl || !serviceRoleKey || !signingSecret || !ipHashSecret) {
    return jsonResponse(
      { error: 'analytics service is not configured' },
      503,
      corsHeaders,
    );
  }

  try {
    const rawBody = await request.text();
    if (encoder.encode(rawBody).byteLength > 64 * 1024) {
      return jsonResponse({ error: 'request is too large' }, 413, corsHeaders);
    }

    const body = JSON.parse(rawBody) as Record<string, unknown>;
    const network = await getNetworkMetadata(request);
    const rateKey = await hmacHex(
      network.ipAddress ||
        `${origin}|${request.headers.get('user-agent') ?? 'unknown'}`,
      ipHashSecret,
    );
    const { data: rateAllowed, error: rateError } = await supabase.rpc(
      'consume_analytics_rate_limit',
      { p_key_hash: rateKey, p_limit: 120 },
    );
    if (rateError) throw rateError;
    if (!rateAllowed) {
      return jsonResponse({ error: 'rate limit exceeded' }, 429, corsHeaders);
    }

    if (body.action === 'start') {
      const session = sanitizeSession(body.session, request);
      const ipHash = await hmacHex(network.ipAddress || rateKey, ipHashSecret);
      const { error } = await supabase.rpc('ingest_analytics_session', {
        p_session: session,
        p_network: {
          ipAddress: network.ipAddress,
          ipHash,
          countryCode: network.countryCode,
        },
      });
      if (error) throw error;

      const token = await signSessionToken({
        sessionId: session.id,
        visitorId: session.visitorId,
        expiresAt: Date.now() + 24 * 60 * 60 * 1_000,
      });

      if (Math.random() < 0.01) {
        void supabase.rpc('purge_expired_analytics');
      }

      return jsonResponse(
        { sessionId: session.id, token, countryCode: network.countryCode },
        201,
        corsHeaders,
      );
    }

    if (body.action === 'events') {
      const sessionId = requireUuid(body.sessionId, 'sessionId');
      const visitorId = requireUuid(body.visitorId, 'visitorId');
      const token = request.headers.get('x-analytics-session') ?? '';
      const tokenPayload = await verifySessionToken(token);
      if (
        !tokenPayload ||
        tokenPayload.sessionId !== sessionId ||
        tokenPayload.visitorId !== visitorId
      ) {
        return jsonResponse(
          { error: 'invalid analytics session' },
          401,
          corsHeaders,
        );
      }

      const events = sanitizeEvents(body.events);
      const { data: ingestedCount, error } = await supabase.rpc(
        'ingest_analytics_events',
        {
          p_session_id: sessionId,
          p_visitor_id: visitorId,
          p_events: events,
        },
      );
      if (error) throw error;

      return jsonResponse({ ingestedCount }, 200, corsHeaders);
    }

    return jsonResponse({ error: 'unknown action' }, 400, corsHeaders);
  } catch (error) {
    console.error('analytics-ingest failed', error);
    return jsonResponse(
      {
        error:
          error instanceof TypeError || error instanceof SyntaxError
            ? error.message
            : 'analytics request failed',
      },
      error instanceof TypeError || error instanceof SyntaxError ? 400 : 500,
      corsHeaders,
    );
  }
});

function sanitizeSession(value: unknown, request: Request) {
  if (!isRecord(value)) throw new TypeError('session is required');
  const path = sanitizePath(value.path);
  const routeGroup =
    value.routeGroup === 'admin' || value.routeGroup === 'auth'
      ? value.routeGroup
      : 'public';
  const userAgent = request.headers.get('user-agent') ?? '';
  const environment = detectEnvironment(userAgent);

  return {
    id: requireUuid(value.id, 'session.id'),
    visitorId: requireUuid(value.visitorId, 'session.visitorId'),
    path,
    routeGroup,
    referrerHost: sanitizeText(value.referrerHost, 255),
    referrerPath: sanitizeOptionalPath(value.referrerPath),
    source: sanitizeText(value.source, 128) || 'direct',
    screenBucket: sanitizeText(value.screenBucket, 64) || 'unknown',
    ...environment,
  } satisfies AnalyticsSessionInput & ReturnType<typeof detectEnvironment>;
}

function sanitizeEvents(value: unknown): AnalyticsEventInput[] {
  if (!Array.isArray(value) || !value.length || value.length > 50) {
    throw new TypeError('events must contain between 1 and 50 items');
  }

  return value.map((event) => {
    if (!isRecord(event)) throw new TypeError('invalid event');
    const name = typeof event.name === 'string' ? event.name : '';
    if (!allowedEventNames.has(name)) throw new TypeError('unsupported event');
    const properties = sanitizeProperties(event.properties);

    return {
      id: requireUuid(event.id, 'event.id'),
      name,
      version: clampInteger(event.version, 1, 100, 1),
      occurredAt: sanitizeDate(event.occurredAt),
      properties,
    };
  });
}

function sanitizeProperties(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) return {};
  const properties = { ...value };

  for (const key of ['path']) {
    if (key in properties) properties[key] = sanitizePath(properties[key]);
  }
  if ('routeGroup' in properties) {
    properties.routeGroup =
      properties.routeGroup === 'admin' || properties.routeGroup === 'auth'
        ? properties.routeGroup
        : 'public';
  }
  for (const key of ['pageViewId', 'seriesId', 'episodeId', 'pageId']) {
    if (properties[key] !== undefined && properties[key] !== '') {
      properties[key] = requireUuid(properties[key], key);
    }
  }
  for (const key of [
    'totalActiveSeconds',
    'activeSeconds',
    'pageNumber',
    'maxPageNumber',
  ]) {
    if (properties[key] !== undefined) {
      properties[key] = clampInteger(properties[key], 0, 31_536_000, 0);
    }
  }
  if (properties.scrollDepth !== undefined) {
    properties.scrollDepth = clampInteger(properties.scrollDepth, 0, 100, 0);
  }
  if (properties.visibleRatio !== undefined) {
    const ratio = Number(properties.visibleRatio);
    properties.visibleRatio = Number.isFinite(ratio)
      ? Math.min(1, Math.max(0, ratio))
      : 0;
  }

  if (encoder.encode(JSON.stringify(properties)).byteLength > 8 * 1024) {
    throw new TypeError('event properties are too large');
  }
  return properties;
}

function detectEnvironment(userAgent: string) {
  const deviceType = /iPad|Tablet/i.test(userAgent)
    ? 'tablet'
    : /Mobi|Android|iPhone/i.test(userAgent)
      ? 'mobile'
      : 'desktop';
  const operatingSystem = /Android/i.test(userAgent)
    ? 'Android'
    : /iPhone|iPad|iPod/i.test(userAgent)
      ? 'iOS'
      : /Windows/i.test(userAgent)
        ? 'Windows'
        : /Mac OS X/i.test(userAgent)
          ? 'macOS'
          : /Linux/i.test(userAgent)
            ? 'Linux'
            : 'Other';
  const browser = /Edg/i.test(userAgent)
    ? 'Edge'
    : /Firefox/i.test(userAgent)
      ? 'Firefox'
      : /Chrome|CriOS/i.test(userAgent)
        ? 'Chrome'
        : /Safari/i.test(userAgent)
          ? 'Safari'
          : 'Other';
  const isBot = /bot|crawler|spider|headless|preview/i.test(userAgent);

  return { deviceType, operatingSystem, browser, isBot };
}

async function getNetworkMetadata(request: Request) {
  const forwarded = request.headers
    .get('x-forwarded-for')
    ?.split(',')[0]
    ?.trim();
  const candidate =
    request.headers.get('cf-connecting-ip') ||
    forwarded ||
    request.headers.get('x-real-ip') ||
    '';
  const ipAddress = ['127.0.0.1', '::1'].includes(candidate) ? '' : candidate;
  const rawCountry = request.headers.get('cf-ipcountry')?.toUpperCase() ?? '';
  const countryCode = /^[A-Z]{2}$/.test(rawCountry) ? rawCountry : 'ZZ';
  return { ipAddress, countryCode };
}

async function signSessionToken(payload: SessionTokenPayload) {
  const encodedPayload = toBase64Url(encoder.encode(JSON.stringify(payload)));
  const signature = await hmacBytes(encodedPayload, signingSecret);
  return `${encodedPayload}.${toBase64Url(signature)}`;
}

async function verifySessionToken(
  token: string,
): Promise<SessionTokenPayload | null> {
  const [payloadPart, signaturePart] = token.split('.');
  if (!payloadPart || !signaturePart) return null;
  const expected = await hmacBytes(payloadPart, signingSecret);
  const supplied = fromBase64Url(signaturePart);
  if (expected.byteLength !== supplied.byteLength) return null;
  let mismatch = 0;
  expected.forEach((byte, index) => {
    mismatch |= byte ^ supplied[index];
  });
  if (mismatch !== 0) return null;

  const payload = JSON.parse(
    new TextDecoder().decode(fromBase64Url(payloadPart)),
  ) as SessionTokenPayload;
  if (
    !uuidPattern.test(payload.sessionId) ||
    !uuidPattern.test(payload.visitorId) ||
    payload.expiresAt < Date.now()
  ) {
    return null;
  }
  return payload;
}

async function hmacHex(value: string, secret: string) {
  const bytes = await hmacBytes(value, secret);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join(
    '',
  );
}

async function hmacBytes(value: string, secret: string) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(
    await crypto.subtle.sign('HMAC', key, encoder.encode(value)),
  );
}

function isAllowedOrigin(origin: string) {
  return Boolean(
    origin &&
    (configuredOrigins.has(origin) || localOriginPattern.test(origin)),
  );
}

function createCorsHeaders(origin: string) {
  return {
    'Access-Control-Allow-Origin': isAllowedOrigin(origin) ? origin : 'null',
    'Access-Control-Allow-Headers': 'content-type, x-analytics-session',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(
  body: unknown,
  status: number,
  headers: Record<string, string>,
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8' },
  });
}

function sanitizePath(value: unknown) {
  if (typeof value !== 'string') return '/';
  const path = value.split('?')[0]?.split('#')[0] || '/';
  return `/${path.replace(/^\/+/, '')}`.slice(0, 512);
}

function sanitizeOptionalPath(value: unknown) {
  if (typeof value !== 'string' || !value) return undefined;
  return sanitizePath(value);
}

function sanitizeText(value: unknown, maxLength: number) {
  return typeof value === 'string'
    ? value.trim().slice(0, maxLength)
    : undefined;
}

function sanitizeDate(value: unknown) {
  if (typeof value !== 'string') return new Date().toISOString();
  const date = new Date(value);
  return Number.isNaN(date.valueOf())
    ? new Date().toISOString()
    : date.toISOString();
}

function requireUuid(value: unknown, name: string) {
  if (typeof value !== 'string' || !uuidPattern.test(value)) {
    throw new TypeError(`${name} must be a UUID`);
  }
  return value;
}

function clampInteger(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
) {
  const number = Number(value);
  return Number.isFinite(number)
    ? Math.min(max, Math.max(min, Math.round(number)))
    : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toBase64Url(value: Uint8Array) {
  return btoa(String.fromCharCode(...value))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function fromBase64Url(value: string) {
  const normalized = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}
