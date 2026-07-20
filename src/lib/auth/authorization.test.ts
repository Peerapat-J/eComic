import { describe, expect, it } from 'vitest';
import { hasPermission, isAdminRole } from './authorization';

describe('admin authorization rules', () => {
  it('only recognizes the four assigned administrator roles', () => {
    expect(isAdminRole('super_admin')).toBe(true);
    expect(isAdminRole('student')).toBe(false);
    expect(isAdminRole(null)).toBe(false);
  });

  it('keeps each role within its assigned responsibilities', () => {
    expect(hasPermission('super_admin', 'manage_admins')).toBe(true);
    expect(hasPermission('super_admin', 'view_sensitive_analytics')).toBe(true);
    expect(hasPermission('content_admin', 'manage_content')).toBe(true);
    expect(hasPermission('content_admin', 'view_reports')).toBe(false);
    expect(hasPermission('certificate_reviewer', 'review_certificates')).toBe(
      true,
    );
    expect(hasPermission('report_viewer', 'view_reports')).toBe(true);
    expect(hasPermission('report_viewer', 'manage_content')).toBe(false);
    expect(hasPermission('report_viewer', 'view_sensitive_analytics')).toBe(
      false,
    );
  });
});
