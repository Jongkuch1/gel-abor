import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from './App';
import { I18nProvider } from './i18n';
import { AuthProvider } from './lib/auth';
import { ToastProvider } from './lib/toast';

function renderAt(path) {
  return render(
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
}

describe('App routes', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response('{}', { headers: { 'Content-Type': 'application/json' } })));
  });

  it('shows the home page', () => {
    renderAt('/');
    expect(screen.getByText('How a report travels')).toBeInTheDocument();
  });

  it('sends signed-out visitors from a dashboard to sign in', () => {
    renderAt('/county/queue');
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
  });

  it('shows a not found page', () => {
    renderAt('/nope');
    expect(screen.getByText('Page not found')).toBeInTheDocument();
  });
});

describe('Public pages', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(() => Promise.resolve(new Response('{"match":false}', { headers: { 'Content-Type': 'application/json' } })));
  });

  it.each([
    ['/help', 'Send a flood report'],
    ['/privacy', 'What we collect'],
    ['/terms', 'Not an emergency service'],
  ])('shows %s', (path, text) => {
    renderAt(path);
    expect(screen.getByText(text)).toBeInTheDocument();
  });

  it('shows the public receipt check', () => {
    renderAt('/verify');
    expect(screen.getByText('Check a flood report receipt')).toBeInTheDocument();
  });
});
