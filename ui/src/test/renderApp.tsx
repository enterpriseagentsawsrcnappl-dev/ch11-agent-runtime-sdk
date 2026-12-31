import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import App from '../App';
import { mockFetch, type Routes } from './fetchMock';
import openapi from './fixtures/openapi.json';

export const LIVE_OK = { status: 'ok' };
export const READY = { status: 'ok', model: 'offline', store: 'memory' };
export const TOOLS = [
  {
    name: 'catalog.lookup', version: '1', risk: 'read_only', description: 'Find demo catalog items.',
    required_permissions: [], timeout_ms: 2000, enabled: true,
  },
  {
    name: 'notes.write', version: '1', risk: 'internal_write', description: 'Store a short internal note.',
    required_permissions: ['notes:write'], timeout_ms: 2000, enabled: true,
  },
];
export const AGENTS = [
  {
    name: 'catalog-helper', description: 'Answers questions about the demo catalog.', tools: ['catalog.lookup'],
    max_steps: 4, token_budget: 2000, time_budget_s: 10,
  },
];

/** The four status routes and the OpenAPI document, all answered offline. */
export function defaultRoutes(overrides: Routes = []): Routes {
  // Overrides go first: the first matching route answers.
  return [
    ...overrides,
    ['GET', '/health/live', LIVE_OK],
    ['GET', '/health/ready', READY],
    ['GET', '/v1/tools', TOOLS],
    ['GET', '/v1/agent-specs', AGENTS],
    ['GET', '/openapi.json', openapi],
  ];
}

/** Renders the whole console at `path`, with fetch answered by the offline routes. */
export function renderApp(path = '/', overrides: Routes = []) {
  const fetchMock = mockFetch(defaultRoutes(overrides));
  const result = render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  );
  return { ...result, fetchMock };
}

export { screen };
