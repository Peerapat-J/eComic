import { Navigate, Route, Routes } from 'react-router-dom';
import { CatalogPage } from '../features/home/CatalogPage';
import { ReaderPage } from '../features/reader/ReaderPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<CatalogPage />} />
      <Route
        path="/series/:seriesSlug/episodes/:episodeSlug"
        element={<ReaderPage />}
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
