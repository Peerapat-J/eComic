import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './app/App';
import { AuthProvider } from './lib/auth/AuthProvider';
import { SiteAnalyticsProvider } from './features/analytics/siteAnalytics';
import './styles/global.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AuthProvider>
      <HashRouter>
        <SiteAnalyticsProvider>
          <App />
        </SiteAnalyticsProvider>
      </HashRouter>
    </AuthProvider>
  </StrictMode>,
);
