import { Navigate, Route, Routes } from 'react-router-dom';
import { CatalogPage } from '../features/home/CatalogPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CatalogPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
