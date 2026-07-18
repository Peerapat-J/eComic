import { Navigate, Route, Routes } from 'react-router-dom';
import { CatalogPage } from '../features/home/CatalogPage';
import { ReaderPage } from '../features/reader/ReaderPage';
import {
  AccessDeniedPage,
  AdminPage,
  LoginPage,
  RequirePermission,
} from '../features/admin/AdminPages';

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
      <Route
        path="/admin"
        element={
          <RequirePermission permission="access_admin">
            <AdminPage />
          </RequirePermission>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
