// Animated SVG of the request path and of the loop's checks. Motion is CSS only, so the
// prefers-reduced-motion rule in styles/index.css turns it off without extra code.

interface Node {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
  tone: 'client' | 'api' | 'runtime' | 'platform' | 'data';
}

const NODES: Node[] = [
  { id: 'rest', x: 10, y: 22, label: 'REST caller', sub: 'gateway sets headers', tone: 'client' },
  { id: 'mcp', x: 10, y: 178, label: 'MCP host', sub: 'passes tenant args', tone: 'client' },
  { id: 'api', x: 250, y: 100, label: 'FastAPI / FastMCP', sub: 'app/main.py, mcp_server', tone: 'api' },
  { id: 'loop', x: 490, y: 100, label: 'Runtime loop', sub: 'app/agent.py _execute', tone: 'runtime' },
  { id: 'model', x: 730, y: 10, label: 'ChatModel', sub: 'offline by default', tone: 'platform' },
  { id: 'tools', x: 730, y: 100, label: 'Host tools', sub: 'app/tools.py doubles', tone: 'platform' },
  { id: 'store', x: 730, y: 190, label: 'Store', sub: 'run_events trail', tone: 'data' },
];

const W = 180;
const H = 60;

function center(n: Node) {
  return { cx: n.x + W / 2, cy: n.y + H / 2 };
}

function edge(from: string, to: string, label: string, delay: number) {
  const a = NODES.find((n) => n.id === from)!;
  const b = NODES.find((n) => n.id === to)!;
  const ca = center(a);
  const cb = center(b);
  return { x1: a.x + W, y1: ca.cy, x2: b.x, y2: cb.cy, label, delay, key: `${from}-${to}` };
}

const EDGES = [
  edge('rest', 'api', 'request', 0),
  edge('mcp', 'api', 'tool call', 0.3),
  edge('api', 'loop', 'start_run', 0.6),
  edge('loop', 'model', 'decide', 0.9),
  edge('loop', 'tools', 'allowed call', 1.2),
  edge('loop', 'store', 'append event', 1.5),
];

const LOOP_CHECKS = [
  { label: 'Cancel requested?', sub: 'token read' },
  { label: 'Time budget', sub: 'elapsed > time_budget_s' },
  { label: 'Step budget', sub: 'steps >= max_steps' },
  { label: 'Model turn', sub: 'decide()' },
  { label: 'Token budget', sub: 'total > token_budget' },
  { label: 'Answer or tool', sub: 'deny by default' },
];

export function RuntimeFlow() {
  return (
    <div className="flow">
      <svg className="flow-svg" viewBox="0 0 920 260" role="img" aria-labelledby="flow-title flow-desc">
        <title id="flow-title">Request path through the agent runtime</title>
        <desc id="flow-desc">
          A REST caller or MCP host reaches the FastAPI or FastMCP layer, which starts a run in the runtime loop. The loop
          calls the model and the host tools and appends every step to the store.
        </desc>
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--accent)" />
          </marker>
        </defs>
        {EDGES.map((e) => (
          <g key={e.key}>
            <line
              className="flow-edge"
              x1={e.x1}
              y1={e.y1}
              x2={e.x2}
              y2={e.y2}
              markerEnd="url(#arrow)"
              style={{ animationDelay: `${e.delay}s` }}
            />
            <text className="flow-edge-label" x={(e.x1 + e.x2) / 2} y={(e.y1 + e.y2) / 2 - 6} textAnchor="middle">
              {e.label}
            </text>
          </g>
        ))}
        {NODES.map((n, i) => (
          <g key={n.id} className={`arch-node node-${n.tone}`} style={{ animationDelay: `${i * 0.08}s` }}>
            <rect x={n.x} y={n.y} width={W} height={H} rx={12} />
            <text className="node-label" x={n.x + W / 2} y={n.y + 26} textAnchor="middle">{n.label}</text>
            <text className="node-sub" x={n.x + W / 2} y={n.y + 44} textAnchor="middle">{n.sub}</text>
          </g>
        ))}
      </svg>
      <p className="muted small">Each arrow is a call in the code. The pulse marks the direction of travel; it stops under reduced motion.</p>

      <h3 className="flow-subhead">One pass of the loop, checked before every step</h3>
      <ol className="loop-steps" aria-label="Checks in one loop iteration">
        {LOOP_CHECKS.map((c, i) => (
          <li key={c.label} className="loop-step" style={{ animationDelay: `${i * 0.18}s` }}>
            <span className="loop-index" aria-hidden="true">{i + 1}</span>
            <strong>{c.label}</strong>
            <span className="muted small">{c.sub}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
