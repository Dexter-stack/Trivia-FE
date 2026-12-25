// Global styles first, so page stylesheets (e.g. the landing page's) can build on them.
import '@fontsource/lilita-one';
import '@fontsource/nunito/600.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import '@fontsource/nunito/900.css';
import './styles.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { AuthProvider } from './auth/AuthContext';
import ErrorBoundary from './components/ErrorBoundary';
import { sound } from './sound/sound';
import { captureInstallPrompt } from './pwa/install';

// Audio unlocks on the first tap or key press (browser autoplay rules).
sound.install();
// Keep Chrome's install prompt for the "Install the app" button.
captureInstallPrompt();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
);
