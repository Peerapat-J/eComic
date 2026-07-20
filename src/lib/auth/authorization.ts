export const adminRoles = [
  'super_admin',
  'content_admin',
  'certificate_reviewer',
  'report_viewer',
] as const;

export type AdminRole = (typeof adminRoles)[number];

export type Permission =
  | 'access_admin'
  | 'manage_content'
  | 'review_certificates'
  | 'view_reports'
  | 'view_sensitive_analytics'
  | 'manage_admins'
  | 'view_audit_log';

const permissionsByRole: Record<AdminRole, readonly Permission[]> = {
  super_admin: [
    'access_admin',
    'manage_content',
    'review_certificates',
    'view_reports',
    'view_sensitive_analytics',
    'manage_admins',
    'view_audit_log',
  ],
  content_admin: ['access_admin', 'manage_content'],
  certificate_reviewer: ['access_admin', 'review_certificates'],
  report_viewer: ['access_admin', 'view_reports'],
};

export function isAdminRole(
  role: string | null | undefined,
): role is AdminRole {
  return adminRoles.some((adminRole) => adminRole === role);
}

export function hasPermission(
  role: string | null | undefined,
  permission: Permission,
) {
  return isAdminRole(role) && permissionsByRole[role].includes(permission);
}
