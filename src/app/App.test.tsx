import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../lib/auth/authContext';
import App from './App';

vi.mock('../features/home/contentSource', async () => {
  const { demoContentRepository } =
    await import('../features/home/demoContentRepository');

  return {
    getHomeContentRepository: () => demoContentRepository,
  };
});

const unauthenticated: AuthContextValue = {
  status: 'ready',
  user: null,
  profile: null,
  async signInWithGoogle() {},
  async signOut() {},
};

describe('App', () => {
  it('renders the eComic landing page', async () => {
    render(
      <AuthContext.Provider value={unauthenticated}>
        <MemoryRouter>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      await screen.findByRole('heading', {
        name: 'ห้องเรียนประหยัดพลังงาน',
      }),
    ).toBeInTheDocument();
  });

  it('denies an unauthenticated visitor from the admin route', async () => {
    render(
      <AuthContext.Provider value={unauthenticated}>
        <MemoryRouter initialEntries={['/admin']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      await screen.findByRole('heading', {
        name: 'คุณไม่มีสิทธิ์เข้าถึงหน้านี้',
      }),
    ).toBeInTheDocument();
  });

  it('shows only the allowed menu for a content administrator', async () => {
    render(
      <AuthContext.Provider
        value={{
          ...unauthenticated,
          profile: {
            id: 'content-admin',
            role: 'content_admin',
            display_name: 'Content Admin',
            created_at: '',
            updated_at: '',
          },
        }}
      >
        <MemoryRouter initialEntries={['/admin']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'จัดการเนื้อหาการ์ตูน' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'รายงานโครงการ' }),
    ).not.toBeInTheDocument();
  });

  it('sends an authenticated administrator from login to the requested admin route', async () => {
    render(
      <AuthContext.Provider
        value={{
          ...unauthenticated,
          user: { id: 'content-admin' } as AuthContextValue['user'],
          profile: {
            id: 'content-admin',
            role: 'content_admin',
            display_name: 'Content Admin',
            created_at: '',
            updated_at: '',
          },
        }}
      >
        <MemoryRouter
          initialEntries={[
            { pathname: '/login', state: { from: { pathname: '/admin' } } },
          ]}
        >
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'ศูนย์ควบคุม' }),
    ).toBeInTheDocument();
  });

  it('does not advertise the out-of-scope certificate module', async () => {
    render(
      <AuthContext.Provider
        value={{
          ...unauthenticated,
          profile: {
            id: 'super-admin',
            role: 'super_admin',
            display_name: 'Super Admin',
            created_at: '',
            updated_at: '',
          },
        }}
      >
        <MemoryRouter initialEntries={['/admin']}>
          <App />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      await screen.findByRole('heading', { name: 'ศูนย์ควบคุม' }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'ตรวจใบประกาศ' }),
    ).not.toBeInTheDocument();
  });
});
