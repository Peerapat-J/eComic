import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { AdminRepository } from './AdminRepository';
import { AuditLogPage } from './AuditLogPage';

const repository: AdminRepository = {
  async listAuditLogs() {
    return [
      {
        id: 'log-1',
        actor_id: 'admin-1',
        action: 'update',
        entity_type: 'episodes',
        entity_id: 'episode-1',
        before_data: { status: 'draft' },
        after_data: { status: 'published' },
        created_at: '2026-07-19T00:00:00Z',
      },
    ];
  },
  async listProfiles() {
    return [];
  },
  async updateProfileRole() {
    throw new Error('not used');
  },
};

describe('AuditLogPage', () => {
  it('shows actor, action, entity and before/after data', async () => {
    render(
      <MemoryRouter>
        <AuditLogPage repository={repository} />
      </MemoryRouter>,
    );

    expect(await screen.findByText('แก้ไข')).toBeInTheDocument();
    expect(screen.getByText('episodes')).toBeInTheDocument();
    expect(screen.getByText('admin-1')).toBeInTheDocument();
    expect(screen.getByText('ดูข้อมูลก่อน/หลัง')).toBeInTheDocument();
  });
});
