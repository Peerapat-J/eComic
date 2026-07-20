const visitorStorageKey = 'ecomic.anonymous-visitor-id';

export function getOrCreateAnonymousVisitorId(): string {
  const storedVisitorId = window.localStorage.getItem(visitorStorageKey);
  if (storedVisitorId) return storedVisitorId;

  const visitorId = createIdentifier();
  window.localStorage.setItem(visitorStorageKey, visitorId);
  return visitorId;
}

function createIdentifier(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `00000000-0000-4000-8000-${Math.random()
    .toString(16)
    .slice(2)
    .padEnd(12, '0')
    .slice(0, 12)}`;
}
