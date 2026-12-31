import { describe, expect, it } from 'vitest';
import { GLOSSARY } from './glossary';
import { CRITERIA } from './about';
import { CODE_FILES, REQUEST_FLOW } from './codeExplainer';
import { TOOLS } from './tools';
import { STOP_REASONS } from './stopReasons';

describe('content', () => {
  it('glossary has at least 12 entries, each with a term, a definition and a location', () => {
    expect(GLOSSARY.length).toBeGreaterThanOrEqual(12);
    for (const g of GLOSSARY) {
      expect(g.term.trim()).not.toBe('');
      expect(g.definition.trim().length).toBeGreaterThan(20);
      expect(g.location).toMatch(/app\//);
    }
    expect(new Set(GLOSSARY.map((g) => g.term)).size).toBe(GLOSSARY.length);
  });

  it('acceptance criteria cover AC1 to AC4 with a status and evidence each', () => {
    expect(CRITERIA.map((c) => c.id)).toEqual(['AC1', 'AC2', 'AC3', 'AC4']);
    for (const c of CRITERIA) {
      expect(c.status).toBeTruthy();
      expect(c.evidence).toMatch(/tests\/unit\//);
    }
  });

  it('code explainer names real files and has a request flow', () => {
    expect(CODE_FILES.length).toBeGreaterThanOrEqual(8);
    expect(REQUEST_FLOW.length).toBeGreaterThanOrEqual(6);
    for (const f of CODE_FILES) expect(f.points.length).toBeGreaterThan(0);
  });

  it('tools list has versions and roles, and no Azure, Redis or OpenTelemetry', () => {
    for (const t of TOOLS) {
      expect(t.version).toBeTruthy();
      expect(t.role).toBeTruthy();
    }
    const names = TOOLS.map((t) => t.name).join(' ');
    expect(names).not.toMatch(/Azure|Redis|OpenTelemetry/);
  });

  it('stop reasons match the six reasons the runtime defines', () => {
    expect(STOP_REASONS.map((s) => s.reason)).toEqual([
      'completed',
      'step_budget_exceeded',
      'token_budget_exceeded',
      'time_budget_exceeded',
      'cancelled',
      'model_error',
    ]);
  });
});
