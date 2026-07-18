import { useContext } from 'react';
import type { AdminRole } from './authorization';
import { AuthContext } from './authContext';

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  return value;
}

export function roleName(role: AdminRole | null | undefined) {
  const names: Record<AdminRole, string> = {
    super_admin: 'Super Admin',
    content_admin: 'Content Admin',
    certificate_reviewer: 'Certificate Reviewer',
    report_viewer: 'Report Viewer',
  };

  return role ? names[role] : 'ไม่มีสิทธิ์ผู้ดูแล';
}
