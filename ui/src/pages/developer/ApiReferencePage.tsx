import { useMemo, useState } from 'react';
import { getJson } from '../../api/client';
import type { OpenApiDocument } from '../../api/types';
import { Card, EmptyState, ErrorBanner, PageHeader, Skeleton, StatusPill } from '../../components/ui';
import { Icon } from '../../components/icons';
import { useAsync } from '../../hooks/useAsync';
import {
  filterOperations,
  flattenOperations,
  requestModelName,
  responseModelNames,
  statusCodes,
  type FlatOperation,
} from '../../lib/openapi';

/** Reads /openapi.json through the same-origin proxy and lists every operation. */
export function ApiReferencePage() {
  const doc = useAsync(() => getJson<OpenApiDocument>('/openapi.json'), []);
  const [query, setQuery] = useState('');
  const ops = useMemo(() => (doc.data ? flattenOperations(doc.data) : []), [doc.data]);
  const shown = useMemo(() => filterOperations(ops, query), [ops, query]);

  return (
    <>
      <PageHeader
        eyebrow="Developer"
        title="API reference"
        subtitle="Every operation in the FastAPI app, read from /openapi.json at load time. Swagger UI is the interactive version of the same document."
        actions={
          <a className="btn btn-primary btn-sm" href="/docs" target="_blank" rel="noreferrer">
            <Icon name="external" size={16} /> Open Swagger UI (/docs)
          </a>
        }
      />

      {doc.loading && !doc.data && <Card><Skeleton lines={4} /></Card>}
      {doc.error !== null && <ErrorBanner error={doc.error} onRetry={doc.reload} />}

      {doc.data && (
        <>
          <Card>
            <div className="row spread">
              <div>
                <h2>{doc.data.info.title}</h2>
                <p className="muted small">Version {doc.data.info.version} · {ops.length} operations · OpenAPI {doc.data.openapi}</p>
              </div>
              <StatusPill status="ok" label={`${ops.length} operations listed`} />
            </div>
            <label htmlFor="op-search">Filter by method, path, summary or tag</label>
            <input
              id="op-search"
              className="search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. runs, POST, cancel"
            />
          </Card>

          {shown.length === 0 && <Card><EmptyState title="No operation matches" text="Clear the filter to see every route." icon="api" /></Card>}

          <ul className="stack" style={{ listStyle: 'none', padding: 0, margin: 0 }} aria-label="Operations">
            {shown.map((item, i) => (
              <li key={`${item.method} ${item.path}`}>
                <OperationCard item={item} delay={Math.min(i, 8) * 40} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

function OperationCard({ item, delay }: { item: FlatOperation; delay: number }) {
  const { op } = item;
  const request = requestModelName(op);
  const responses = responseModelNames(op);
  return (
    <Card className="op-card" delay={delay}>
      <div className="op-head">
        <span className={`method-badge method-${item.method.toLowerCase()}`}>{item.method}</span>
        <code className="op-path">{item.path}</code>
        <span className="pill pill-neutral">{item.tag}</span>
      </div>
      {op.summary && <p><strong>{op.summary}</strong></p>}
      {op.description && <p className="small muted">{op.description}</p>}
      <div className="row small">
        <span className="muted">Request model:</span>
        {request ? <span className="model-chip">{request}</span> : <span className="muted">none (no body)</span>}
      </div>
      <div className="row small">
        <span className="muted">Response model:</span>
        {responses.length > 0 ? responses.map((r) => <span key={r} className="model-chip">{r}</span>) : <span className="muted">no body</span>}
      </div>
      <div className="row small">
        <span className="muted">Status codes:</span>
        {statusCodes(op).map((c) => <span key={c} className="status-chip">{c}</span>)}
      </div>
    </Card>
  );
}
