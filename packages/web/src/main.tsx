import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import { App } from './App';
import { resumeSignIn } from './auth/sessionActions';
import { AuthProvider } from './auth/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ToastProvider } from './components/Toast';
import { ConfirmProvider } from './components/Confirm';
import './index.css';
import './design-system.css';
import './shell.css';
import './dashboard.css';
import './calculator.css';
import './groups.css';
import './components/insights/spending.css';
import './components/insights/category-chart.css';
import './settled-recap.css';
import './shared.css';
import './forms.css';
import './group-sheets.css';
import './members.css';
import './itemized.css';
import './expense-detail.css';
import './payment-receipt.css';
import './offline-edit.css';
import { initTheme } from './lib/theme';

// Initialize the app's theme controls after the shell has applied the early palette.
initTheme();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

resumeSignIn();
const router = createBrowserRouter([{ path: '*', element: <App /> }]);

createRoot(rootEl).render(
  <StrictMode>
    <ErrorBoundary>
      <AuthProvider>
        <ToastProvider>
          <ConfirmProvider>
            <RouterProvider router={router} />
          </ConfirmProvider>
        </ToastProvider>
      </AuthProvider>
    </ErrorBoundary>
  </StrictMode>,
);

// Register the service worker for installability + offline shell — production only. In dev a
// cache-first worker serves stale bundles, so instead we unregister any that's lingering.
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((registration) => {
          const check = (): void => {
            if (document.visibilityState === 'visible' && navigator.onLine)
              void registration.update().catch(() => undefined);
          };
          document.addEventListener('visibilitychange', check);
          window.addEventListener('online', check);
        })
        .catch(() => {
          // Non-fatal: the app works fine without it.
        });
    });
  } else {
    void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()));
  }
}
