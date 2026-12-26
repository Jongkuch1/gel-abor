import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { I18nProvider } from '../i18n';
import { AuthProvider } from '../lib/auth';
import { ToastProvider } from '../lib/toast';

vi.mock('../lib/demo', () => ({ DEMO_MODE: true }));

it.each(['/', '/login', '/register', '/verify', '/help', '/nope'])('warns that %s is a demo', (path) => {
  globalThis.fetch = vi.fn(() => Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
  render(
    <MemoryRouter initialEntries={[path]}>
      <I18nProvider lang="en">
        <AuthProvider>
          <ToastProvider>
            <App />
          </ToastProvider>
        </AuthProvider>
      </I18nProvider>
    </MemoryRouter>
  );
  expect(screen.getByText('Demo only.')).toBeInTheDocument();
});
