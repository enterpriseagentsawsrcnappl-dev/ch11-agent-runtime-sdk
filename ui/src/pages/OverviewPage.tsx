import type { CSSProperties } from 'react';
import { Card, EmptyState, ErrorBanner, PageHeader, Skeleton, StatusPill } from '../components/ui';
import { Icon, type IconName } from '../components/icons';
import { RuntimeFlow } from '../components/RuntimeFlow';
import { useAsync } from '../hooks/useAsync';
import { loadStatus, type StatusSnapshot } from '../lib/status';
import { STOP_REASONS } from '../content/stopReasons';
import { PURPOSE } from '../content/about';

const STATE_COLOUR: Record<string, string> = { succeeded: 'var(--good)', failed: 'var(--bad)', cancelled: 'var(--warn)' };

function StatusCard({ icon, label, value, hint, tone }: { icon: IconName; label: string; value: string; hint: string; tone: 'good' | 'bad' | 'warn' | 'info' }) {
  return (
    <div className={`card status-card tone-${tone}`}>
      <span className="status-icon" aria-hidden="true"><Icon name={icon} size={20} /></span>
      <span className="kpi-label">{label}</span>
      <span className="status-value">{value}</span>
      <span className="kpi-hint">{hint}</span>
    </div>
  );
}

function statusCards(s: StatusSnapshot) {
  const live = s.live === 'ok';
  return [
    <StatusCard key="live" icon="check" label="API liveness" value={live ? 'Live' : 'Unreachable'}
      hint="GET /health/live" tone={live ? 'good' : 'bad'} />,
    <StatusCard key="model" icon="learn" label="Model" value={s.ready?.model ?? 'unknown'}
      hint="GET /health/ready, RUNTIME_MODEL_PROVIDER" tone="info" />,
    <StatusCard key="store" icon="knowledge" label="Event store" value={s.ready?.store ?? 'unknown'}
      hint="GET /health/ready, RUNTIME_STORE_BACKEND" tone="info" />,
    <StatusCard key="tools" icon="tools" label="Host tools" value={s.tools ? String(s.tools.length) : '-'}
      hint="GET /v1/tools (test doubles)" tone="info" />,
    <StatusCard key="agents" icon="agents" label="Registered agents" value={s.agents ? String(s.agents.length) : '-'}
      hint="GET /v1/agent-specs" tone="info" />,
  ];
}

export function OverviewPage() {
  const status = useAsync(loadStatus, []);
  const first = status.data?.agents?.[0];

  return (
    <>
      <PageHeader
        eyebrow="Shared platform component · ch11"
        title="Agent Runtime SDK with Budgets and Cancellation"
        subtitle={PURPOSE}
        actions={<button type="button" className="btn btn-sm" onClick={status.reload}><Icon name="refresh" size={16} /> Refresh status</button>}
      />

      <section className="hero-card enter" aria-label="Summary">
        <div className="row">
          <StatusPill status={status.data?.live === 'ok' ? 'ok' : status.loading ? 'pending' : 'unavailable'}
            label={status.data?.live === 'ok' ? 'runtime online' : status.loading ? 'checking' : 'runtime offline'} />
          <span className="muted small">Budgets stop runaway runs. Cancellation stops them between steps. Every step is replayable.</span>
        </div>
      </section>

      {status.loading && !status.data && <Card><Skeleton lines={2} /></Card>}
      {status.error !== null && <ErrorBanner error={status.error} onRetry={status.reload} />}

      {status.data && (
        <>
          <div className="kpi-strip">{statusCards(status.data)}</div>

          {first ? (
            <div className="kpi-strip" aria-label="Budgets of the first registered agent">
              <div className="card kpi"><span className="kpi-label">Step budget</span><span className="kpi-value">{first.max_steps}</span><span className="kpi-hint">max_steps for {first.name}</span></div>
              <div className="card kpi"><span className="kpi-label">Token budget</span><span className="kpi-value">{first.token_budget.toLocaleString()}</span><span className="kpi-hint">prompt plus completion tokens</span></div>
              <div className="card kpi"><span className="kpi-label">Time budget</span><span className="kpi-value">{first.time_budget_s}s</span><span className="kpi-hint">wall clock, checked between steps</span></div>
            </div>
          ) : (
            <Card title="Budgets">
              <EmptyState title="No agent registered yet" text="Register an AgentSpec with POST /v1/agent-specs (needs agent:define) to see its budgets here." icon="agents" />
            </Card>
          )}
        </>
      )}

      <Card title="How a run moves through the runtime" aside={<span className="muted small">animated; motion stops under reduced-motion settings</span>}>
        <RuntimeFlow />
      </Card>

      <Card title="Stop reasons">
        <p className="muted small">A run ends in exactly one of these. A budget breach or model error is failed, never succeeded.</p>
        <div className="stop-grid">
          {STOP_REASONS.map((s) => (
            <div key={s.reason} className="stop-card" style={{ '--kind': STATE_COLOUR[s.state] } as CSSProperties}>
              <div className="row spread">
                <code>{s.reason}</code>
                <StatusPill status={s.state} />
              </div>
              <span className="small">{s.meaning}</span>
              <span className="muted small">terminal event: <code>{s.event}</code></span>
            </div>
          ))}
        </div>
      </Card>

      <Card title="Try it from a terminal">
        <p className="small muted">Runs need the gateway headers. The API is on host port 19011; this console proxies the same routes.</p>
        <pre className="snippet">{`curl -X POST http://localhost:19011/v1/runs \\
  -H 'X-Tenant-Id: tenant-demo' -H 'X-Permissions: agent:run,run:read' \\
  -H 'Content-Type: application/json' \\
  -d '{"agent_name":"catalog-helper","task":"find the example widget"}'`}</pre>
      </Card>
    </>
  );
}
