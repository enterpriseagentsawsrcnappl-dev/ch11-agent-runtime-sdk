import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { reply } from '../test/fetchMock';
import { renderApp } from '../test/renderApp';
import { GLOSSARY } from '../content/glossary';
import { QUESTIONS } from '../content/quizzes';
import openapi from '../test/fixtures/openapi.json';

describe('API reference', () => {
  it('renders every operation from the real openapi.json fixture', async () => {
    renderApp('/api');
    await screen.findByText(/operations listed/);
    for (const [path, methods] of Object.entries(openapi.paths)) {
      for (const method of Object.keys(methods)) {
        const badge = screen.getAllByText(method.toUpperCase(), { selector: '.method-badge' });
        expect(badge.length).toBeGreaterThan(0);
        expect(document.querySelectorAll('.op-path').length).toBeGreaterThan(0);
        expect(screen.getAllByText(path, { selector: '.op-path' }).length).toBeGreaterThan(0);
      }
    }
    expect(document.querySelectorAll('.op-card')).toHaveLength(8);
  });

  it('shows request and response model names and the Swagger link', async () => {
    renderApp('/api');
    await screen.findByText(/8 operations listed/);
    expect(screen.getByText('RunIn')).toBeTruthy();
    expect(screen.getByText('EventOut')).toBeTruthy();
    const swagger = screen.getAllByRole('link', { name: /Swagger UI/ })[0] as HTMLAnchorElement;
    expect(swagger.getAttribute('href')).toBe('/docs');
  });

  it('filters the list by search text', async () => {
    renderApp('/api');
    await screen.findByText(/8 operations listed/);
    fireEvent.change(screen.getByLabelText(/Filter by/), { target: { value: 'cancel' } });
    expect(document.querySelectorAll('.op-card')).toHaveLength(1);
    fireEvent.change(screen.getByLabelText(/Filter by/), { target: { value: 'zzz-no-match' } });
    expect(screen.getByText('No operation matches')).toBeTruthy();
  });

  it('shows an error banner when /openapi.json cannot be read', async () => {
    renderApp('/api', [['GET', '/openapi.json', reply({ code: 'down', message: 'API is down' }, 503)]]);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText(/API is down/)).toBeTruthy();
  });
});

describe('Overview', () => {
  it('shows live status cards from the API', async () => {
    renderApp('/');
    expect(await screen.findByText('Live')).toBeTruthy();
    expect(screen.getByText('Registered agents').closest('.card')!.textContent).toContain('1');
    expect(screen.getByText('Host tools', { selector: '.status-card *' }).closest('.card')!.textContent).toContain('2');
    expect(screen.getByText('Step budget', { selector: '.kpi-label' }).closest('.card')!.textContent).toContain('4');
    expect(screen.getByText('runtime online')).toBeTruthy();
  });

  it('shows the stop reasons and the animated flow', async () => {
    renderApp('/');
    await screen.findByText('Live');
    expect(screen.getByText('token_budget_exceeded')).toBeTruthy();
    expect(screen.getByRole('img', { name: /Request path/ })).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Checks in one loop iteration' }).children).toHaveLength(6);
  });

  it('reports an offline runtime and still renders the page', async () => {
    renderApp('/', [
      ['GET', '/health/live', reply({ code: 'down', message: 'down' }, 503)],
      ['GET', '/health/ready', reply({ code: 'down', message: 'down' }, 503)],
      ['GET', '/v1/tools', reply({ code: 'down', message: 'down' }, 503)],
      ['GET', '/v1/agent-specs', reply({ code: 'down', message: 'down' }, 503)],
    ]);
    expect(await screen.findByText('Unreachable')).toBeTruthy();
    expect(screen.getByText('No agent registered yet')).toBeTruthy();
    expect(screen.getByText('runtime offline')).toBeTruthy();
  });

  it('shows the empty budget message when no agent is registered', async () => {
    renderApp('/', [['GET', '/v1/agent-specs', []]]);
    expect(await screen.findByText('No agent registered yet')).toBeTruthy();
  });

  it('refreshes the status when the button is pressed', async () => {
    const { fetchMock } = renderApp('/');
    await screen.findByText('Live');
    fireEvent.click(screen.getByRole('button', { name: /Refresh status/ }));
    await waitFor(() => expect(fetchMock.to('GET', '/v1/tools').length).toBeGreaterThanOrEqual(2));
  });
});

describe('Knowledge Base pages', () => {
  it('glossary lists at least 12 terms and filters them', async () => {
    renderApp('/knowledge/glossary');
    expect(await screen.findByRole('heading', { level: 3, name: 'Agent runtime' })).toBeTruthy();
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    fireEvent.change(screen.getByLabelText('Search terms'), { target: { value: 'tenant' } });
    expect(screen.getByRole('heading', { level: 3, name: 'Tenant' })).toBeTruthy();
    expect(screen.queryByRole('heading', { level: 3, name: 'Replay' })).toBeNull();
    fireEvent.change(screen.getByLabelText('Search terms'), { target: { value: 'qqqq' } });
    expect(screen.getByText('No term matches')).toBeTruthy();
  });

  it('about page quotes the README not-exercised list and the acceptance criteria', async () => {
    renderApp('/knowledge/about');
    expect(await screen.findByText(/Quoted from the README/)).toBeTruthy();
    expect(screen.getByText(/PostgresStore is not run by the unit suite/)).toBeTruthy();
    for (const id of ['AC1', 'AC2', 'AC3', 'AC4']) expect(screen.getByText(id)).toBeTruthy();
    expect(screen.getAllByText('Met offline')).toHaveLength(4);
  });

  it('tools page lists the groups and no Azure, Redis or OpenTelemetry entries', async () => {
    renderApp('/knowledge/tools');
    expect(await screen.findByRole('heading', { level: 2, name: 'Backend' })).toBeTruthy();
    expect(screen.getByRole('heading', { level: 3, name: 'FastAPI' })).toBeTruthy();
    expect(screen.getByText('0.169.0')).toBeTruthy();
    const page = document.querySelector('.content')!.textContent ?? '';
    for (const banned of ['Azure', 'Redis', 'OpenTelemetry']) {
      expect(page).not.toContain(banned);
    }
  });

  it('code explainer shows the flow and the file excerpts', async () => {
    renderApp('/knowledge/code');
    expect(await screen.findByRole('heading', { level: 3, name: 'app/agent.py' })).toBeTruthy();
    expect(screen.getByText('Permission check')).toBeTruthy();
    expect(screen.getByText(/ON CONFLICT \(run_id, seq\) DO NOTHING/)).toBeTruthy();
  });
});

describe('Check My Understanding', () => {
  it('has at least 7 questions, each with 4 options and exactly one correct index', () => {
    expect(QUESTIONS.length).toBeGreaterThanOrEqual(7);
    for (const q of QUESTIONS) {
      expect(q.options, q.id).toHaveLength(4);
      expect(Number.isInteger(q.correct), q.id).toBe(true);
      expect(q.correct >= 0 && q.correct < 4, q.id).toBe(true);
      expect(new Set(q.options).size, q.id).toBe(4);
      expect(q.explanation.length, q.id).toBeGreaterThan(20);
    }
  });

  it('shows the feedback and the score after each pick', async () => {
    renderApp('/learn');
    const first = QUESTIONS[0];
    const card = (await screen.findByText(new RegExp(`1\\. ${first.question.slice(0, 20)}`))).closest('.card') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: new RegExp(`^B\\. `) }));
    expect(within(card).getByRole('status').textContent).toContain(first.explanation.slice(0, 20));
    expect(screen.getByText(/Progress: 1 of/)).toBeTruthy();
  });

  it('scores a full run and offers a restart', async () => {
    renderApp('/learn');
    await screen.findByText(/Progress: 0 of/);
    for (const q of QUESTIONS) {
      const label = `${'ABCD'[q.correct]}. ${q.options[q.correct]}`;
      const card = screen.getByText(new RegExp(`\\. ${q.question.slice(0, 25).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`)).closest('.card') as HTMLElement;
      fireEvent.click(within(card).getByRole('button', { name: label }));
    }
    expect(screen.getByText(/Score: 9 of 9/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Start again/ }));
    expect(screen.getByText(/Progress: 0 of/)).toBeTruthy();
  });

  it('does not allow a second pick on the same question', async () => {
    renderApp('/learn');
    const first = QUESTIONS[0];
    const card = (await screen.findByText(new RegExp(`1\\. ${first.question.slice(0, 20)}`))).closest('.card') as HTMLElement;
    fireEvent.click(within(card).getByRole('button', { name: /^A\. / }));
    const other = within(card).getByRole('button', { name: /^C\. / }) as HTMLButtonElement;
    expect(other.disabled).toBe(true);
  });
});
