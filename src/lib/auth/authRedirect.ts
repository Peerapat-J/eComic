export function buildOAuthRedirectUrl(origin: string, baseUrl: string) {
  return new URL(baseUrl, origin).href;
}
