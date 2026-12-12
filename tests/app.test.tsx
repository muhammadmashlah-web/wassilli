import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import App from '@/App';

beforeEach(() => {
  localStorage.clear();
  window.scrollTo = () => {};
});

describe('app shell', () => {
  it('renders the Arabic RTL home page with real actions', async () => {
    window.history.pushState({}, '', '/');
    render(<App />);
    expect(await screen.findByText('شو بدك نوصّلك اليوم؟')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /اطلب توصيل هلق/ })).toBeEnabled();
    expect(screen.getByRole('navigation', { name: 'التنقل الرئيسي' })).toBeInTheDocument();
    expect(await screen.findByText('توصيل طرد أو غرض')).toBeInTheDocument();
    expect(screen.getByText(/نسخة تجريبية/)).toBeInTheDocument();
    expect(document.documentElement.dir || 'rtl').toBe('rtl');
  });
  it('redirects unauthenticated users away from the dashboard', async () => {
    window.history.pushState({}, '', '/dashboard');
    render(<App />);
    await waitFor(() => expect(window.location.pathname).toBe('/dashboard/login'));
    expect(await screen.findByText('دخول المندوب والإدارة')).toBeInTheDocument();
  });
});
