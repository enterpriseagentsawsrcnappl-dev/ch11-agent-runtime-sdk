import { describe, expect, it } from 'vitest';
import doc from '../test/fixtures/openapi.json';
import type { OpenApiDocument, OpenApiOperation } from '../api/types';
import { filterOperations, flattenOperations, requestModelName, responseModelNames, statusCodes } from './openapi';

const openapi = doc as unknown as OpenApiDocument;

// Every route the FastAPI app in app/main.py declares. The fixture is the app's real /openapi.json.
const EXPECTED_ROUTES = [
  'GET /health/live',
  'GET /health/ready',
  'GET /v1/tools',
  'GET /v1/agent-specs',
  'POST /v1/agent-specs',
  'POST /v1/runs',
  'POST /v1/runs/{run_id}/cancel',
  'GET /v1/runs/{run_id}/events',
];

describe('openapi helpers', () => {
  const ops = flattenOperations(openapi);

  it('lists every route the API declares, once each', () => {
    const got = ops.map((o) => `${o.method} ${o.path}`).sort();
    expect(got).toEqual([...EXPECTED_ROUTES].sort());
    expect(new Set(got).size).toBe(got.length);
  });

  it('gives every operation a summary and a tag', () => {
    for (const o of ops) {
      expect(o.op.summary, `${o.method} ${o.path}`).toBeTruthy();
      expect(o.tag, `${o.method} ${o.path}`).not.toBe('Other');
    }
  });

  it('names the request model of a POST with a body, and none for a GET', () => {
    const run = ops.find((o) => o.method === 'POST' && o.path === '/v1/runs');
    expect(requestModelName(run!.op)).toBe('RunIn');
    const health = ops.find((o) => o.path === '/health/live');
    expect(requestModelName(health!.op)).toBeNull();
  });

  it('names response models, including list responses', () => {
    const tools = ops.find((o) => o.path === '/v1/tools');
    expect(responseModelNames(tools!.op)).toEqual(['ToolOut']);
    const events = ops.find((o) => o.path === '/v1/runs/{run_id}/events');
    expect(responseModelNames(events!.op)).toEqual(['EventOut']);
    const cancel = ops.find((o) => o.path === '/v1/runs/{run_id}/cancel');
    expect(responseModelNames(cancel!.op)).toEqual(['CancelOut']);
  });

  it('lists documented status codes in order', () => {
    const create = ops.find((o) => o.method === 'POST' && o.path === '/v1/runs');
    expect(statusCodes(create!.op)).toEqual(['201', '401', '403', '404', '422']);
  });

  it('filters case-insensitively and returns all items for an empty query', () => {
    expect(filterOperations(ops, '  ')).toHaveLength(ops.length);
    const cancel = filterOperations(ops, 'CANCEL');
    expect(cancel.map((o) => o.path)).toEqual(['/v1/runs/{run_id}/cancel']);
  });

  it('handles a document with no paths', () => {
    const empty = { openapi: '3.1.0', info: { title: 't', version: '0' }, paths: undefined } as unknown as OpenApiDocument;
    expect(flattenOperations(empty)).toEqual([]);
  });

  it('falls back to the first content type when there is no JSON body', () => {
    const op: OpenApiOperation = { requestBody: { content: { 'text/plain': { schema: { type: 'string' } } } } };
    expect(requestModelName(op)).toBe('string');
    expect(requestModelName({ requestBody: { content: {} } })).toBeNull();
    expect(responseModelNames({ responses: { '500': { description: 'x' } } })).toEqual([]);
  });
});
