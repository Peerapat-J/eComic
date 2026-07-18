import { describe, expect, it } from 'vitest';
import { buildOAuthRedirectUrl } from './authRedirect';

describe('buildOAuthRedirectUrl', () => {
  it('keeps the GitHub Pages repository base path', () => {
    expect(
      buildOAuthRedirectUrl('https://peerapat-j.github.io', '/eComic/'),
    ).toBe('https://peerapat-j.github.io/eComic/');
  });

  it('keeps local development at the site root', () => {
    expect(buildOAuthRedirectUrl('http://127.0.0.1:5173', '/')).toBe(
      'http://127.0.0.1:5173/',
    );
  });
});
