import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NAV_GROUPS, QUIZ_ITEM } from './components/AppShell';
import { renderApp } from './test/renderApp';
import { reply } from './test/fetchMock';

// Each menu item and the heading its page must show. Routing test: no backend, every call is mocked.
const PAGES: { label: string; path: string; heading: RegExp }[] = [
  { label: 'Overview', path: '/', heading: /Agent Runtime SDK with Budgets and Cancellation/ },
  { label: 'API reference', path: '/api', heading: /^API reference$/ },
  { label: 'Term glossary', path: '/knowledge/glossary', heading: /^Term glossary$/ },
  { label: 'About this Project', path: '/knowledge/about', heading: /^About this Project$/ },
  { label: 'Tools & Frameworks', path: '/knowledge/tools', heading: /^Tools & Frameworks$/ },
  { label: 'Code explainer', path: '/knowledge/code', heading: /^Code explainer$/ },
  { label: 'Check My Understanding', path: '/learn', heading: /^Check My Understanding$/ },
];

describe('left menu', () => {
  it('lists the items in the order the brief asks for, with the quiz last', () => {
    const labels = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.label));
    expect(labels).toEqual([
      'Overview',
      'API reference',
      'Term glossary',
      'About this Project',
      'Tools & Frameworks',
      'Code explainer',
    ]);
    expect(QUIZ_ITEM.label).toBe('Check My Understanding');
  });

  it('shows Check My Understanding in the footer, after the Knowledge Base group', async () => {
    renderApp('/');
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' });
    const quiz = within(document.querySelector('.nav-footer') as HTMLElement).getByRole('link', { name: /Check My Understanding/ });
    expect(quiz).toBeTruthy();
    expect(nav.textContent?.endsWith('Code explainer')).toBe(true);
  });

  it('puts the four Knowledge Base items under their group heading', () => {
    renderApp('/');
    const group = document.querySelector('#nav-knowledge')!.parentElement!;
    const links = within(group).getAllByRole('link').map((a) => a.textContent);
    expect(links).toEqual(['Term glossary', 'About this Project', 'Tools & Frameworks', 'Code explainer']);
  });

  it.each(PAGES)('$label opens its page', async ({ label, path, heading }) => {
    const { unmount } = renderApp('/');
    if (path !== '/') {
      fireEvent.click(within(document.querySelector('.sidebar') as HTMLElement).getByRole('link', { name: label }));
    }
    await waitFor(() => expect(screen.getByRole('heading', { level: 1, name: heading })).toBeTruthy());
    unmount();
  });

  it('opens a URL directly', async () => {
    renderApp('/knowledge/tools');
    expect(await screen.findByRole('heading', { level: 1, name: /Tools & Frameworks/ })).toBeTruthy();
  });

  it('shows the not-found page for an unknown address', async () => {
    renderApp('/no/such/page');
    expect(await screen.findByRole('heading', { level: 1, name: 'Page not found' })).toBeTruthy();
  });

  it('shows the readiness chip when the API is reachable', async () => {
    renderApp('/');
    expect(await screen.findByText(/model offline · store memory/)).toBeTruthy();
  });

  it('shows the unreachable pill when the API cannot be reached', async () => {
    renderApp('/', [['GET', '/health/ready', reply({ code: 'down', message: 'down' }, 503)]]);
    expect(await screen.findByText('API not reachable')).toBeTruthy();
  });
});
