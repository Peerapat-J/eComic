import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { CatalogPage } from '../features/home/CatalogPage';
import { ReaderPage } from '../features/reader/ReaderPage';
import { ContentManagerPage } from '../features/admin/ContentManagerPage';
import { AdminManagementPage } from '../features/admin/AdminManagementPage';
import { AuditLogPage } from '../features/admin/AuditLogPage';
import { PrivacyPage } from '../features/privacy/PrivacyPage';
import {
  AccessDeniedPage,
  AdminPage,
  LoginPage,
  RequirePermission,
} from '../features/admin/AdminPages';

const DashboardPage = lazy(() =>
  import('../features/dashboard/DashboardPage').then((module) => ({
    default: module.DashboardPage,
  })),
);

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CatalogPage />} />
      <Route
        path="/series/:seriesSlug/episodes/:episodeSlug"
        element={<ReaderPage />}
      />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/access-denied" element={<AccessDeniedPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route
        path="/admin"
        element={
          <RequirePermission permission="access_admin">
            <AdminPage />
          </RequirePermission>
        }
      />
      <Route
        path="/admin/content"
        element={
          <RequirePermission permission="manage_content">
            <ContentManagerPage />
          </RequirePermission>
        }
      />
      <Route
        path="/admin/dashboard"
        element={
          <RequirePermission permission="view_reports">
            <Suspense
              fallback={
                <p className="app-status">กำลังโหลด Visual Analytics…</p>
              }
            >
              <DashboardPage />
            </Suspense>
          </RequirePermission>
        }
      />
      <Route
        path="/admin/users"
        element={
          <RequirePermission permission="manage_admins">
            <AdminManagementPage />
          </RequirePermission>
        }
      />
      <Route
        path="/admin/audit-log"
        element={
          <RequirePermission permission="view_audit_log">
            <AuditLogPage />
          </RequirePermission>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
