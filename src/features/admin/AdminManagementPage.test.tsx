import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthContext, type AuthContextValue } from '../../lib/auth/authContext';
import type { AdminRepository } from './AdminRepository';
import { AdminManagementPage } from './AdminManagementPage';

const repository: AdminRepository = {
  async listAuditLogs() {
    return [];
  },
  async listProfiles() {
    return [
      {
        id: 'current-admin',
        role: 'super_admin',
        display_name: 'Current Admin',
        created_at: '',
        updated_at: '',
      },
      {
        id: 'content-user',
        role: null,
        display_name: 'Content User',
        created_at: '',
        updated_at: '',
      },
    ];
  },
  async updateProfileRole(profileId, role) {
    return {
      id: profileId,
      role,
      display_name: 'Content User',
      created_at: '',
      updated_at: '',
    };
  },
};

describe('AdminManagementPage', () => {
  it('assigns a role while protecting the current administrator', async () => {
    const updateProfileRole = vi.fn(repository.updateProfileRole);
    const auth = {
      status: 'ready',
      user: { id: 'current-admin' },
      profile: null,
      signInWithGoogle: async () => undefined,
      signOut: async () => undefined,
    } as AuthContextValue;
    render(
      <AuthContext.Provider value={auth}>
        <MemoryRouter>
          <AdminManagementPage
            repository={{ ...repository, updateProfileRole }}
          />
        </MemoryRouter>
      </AuthContext.Provider>,
    );

    expect(
      await screen.findByLabelText('สิทธิ์ของ Current Admin'),
    ).toBeDisabled();
    fireEvent.change(screen.getByLabelText('สิทธิ์ของ Content User'), {
      target: { value: 'content_admin' },
    });

    expect(updateProfileRole).toHaveBeenCalledWith(
      'content-user',
      'content_admin',
    );
    await waitFor(() =>
      expect(screen.getByLabelText('สิทธิ์ของ Content User')).toHaveValue(
        'content_admin',
      ),
    );
  });
});
