import { createRoot } from 'react-dom/client';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { App } from '../../../packages/web/src/App';
import { AuthProvider } from '../../../packages/web/src/auth/AuthContext';
import { ToastProvider } from '../../../packages/web/src/components/Toast';
import { ConfirmProvider } from '../../../packages/web/src/components/Confirm';
import { ErrorBoundary } from '../../../packages/web/src/components/ErrorBoundary';
import { screens, fixture } from './fixtures.mjs';

const screen = window.reviewScreen;
const storage = new Map();
const memoryStorage = {
  getItem: (key) => storage.get(key) ?? null,
  setItem: (key, value) => storage.set(key, String(value)),
  removeItem: (key) => storage.delete(key),
  clear: () => storage.clear(),
  key: (index) => [...storage.keys()][index] ?? null,
  get length() {
    return storage.size;
  },
};
Object.defineProperty(window, 'localStorage', { value: memoryStorage });
Object.defineProperty(window, 'sessionStorage', { value: memoryStorage });
window.fetch = async (input, options) => {
  const path = new URL(String(input), 'https://review.owewell.test').pathname;
  const data = fixture(path, screen);
  const allowed = (!options?.method || options.method === 'GET') && data;
  return new Response(JSON.stringify(allowed ? data : { message: 'This is a visual review.' }), {
    status: allowed ? 200 : 400,
    headers: { 'content-type': 'application/json' },
  });
};

const router = createMemoryRouter([{ path: '*', element: <App /> }], {
  initialEntries: [screens.find((entry) => entry.id === screen).route],
});
createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <AuthProvider>
      <ToastProvider>
        <ConfirmProvider>
          <RouterProvider router={router} />
        </ConfirmProvider>
      </ToastProvider>
    </AuthProvider>
  </ErrorBoundary>,
);

const stages = {
  result: ['Try a $48 example ↗'],
  expense: ['Add expense'],
  payment: ['Record a different amount'],
};
const actions = [...(stages[screen] ?? [])];
const observer = new MutationObserver(() => {
  if (actions.length) {
    const action = [...document.querySelectorAll('button')].find(
      (button) => button.textContent.trim() === actions[0],
    );
    if (action && !action.disabled) {
      actions.shift();
      action.click();
    }
  }
  const ready =
    !actions.length &&
    document.querySelector(
      {
        split: '.split-receipt',
        result: '.split-result',
        dashboard: '.dashboard-groups',
        group: '.balance-hero',
        balances: '#group-balances:not([hidden]) .settlement-plan',
        expense: '[role="dialog"]',
        payment: '[role="dialog"]',
        shared: '#shared-people',
        empty: '.empty-state',
        settled: '#group-balances:not([hidden]) .settled-recap',
      }[screen],
    );
  if (ready) {
    observer.disconnect();
    requestAnimationFrame(async () => {
      await document.fonts.ready;
      const result = screen === 'result' && innerWidth < 760 && document.getElementById('split-summary');
      window.scrollTo(0, result ? window.scrollY + result.getBoundingClientRect().top - 72 : 0);
      document.documentElement.dataset.ready = 'true';
      parent.postMessage({ type: 'owewell-ready', screen }, '*');
    });
  }
});
observer.observe(document.getElementById('root'), { childList: true, subtree: true });
document.addEventListener(
  'click',
  (event) => {
    if (event.target.closest('a[href^="http"]')) event.preventDefault();
  },
  true,
);
