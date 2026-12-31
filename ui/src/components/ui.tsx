// Shared layout and feedback primitives for the console. Kept to the pieces the pages use.
import type { CSSProperties, ReactNode } from 'react';
import { formatApiError } from '../api/client';
import { Icon, type IconName } from './icons';

export function PageHeader({
  title,
  subtitle,
  actions,
  eyebrow,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  eyebrow?: ReactNode;
}) {
  return (
    <header className="page-header">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="page-actions">{actions}</div>}
    </header>
  );
}

export function Card({
  children,
  className = '',
  delay = 0,
  title,
  aside,
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  title?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className={`card enter ${className}`} style={{ animationDelay: `${delay}ms` } as CSSProperties}>
      {(title || aside) && (
        <div className="card-head">
          {title && <h2>{title}</h2>}
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}

const STATUS_TONE: Record<string, string> = {
  // agents
  draft: 'neutral',
  pending_approval: 'warn',
  active: 'good',
  disabled: 'muted',
  // runs
  queued: 'neutral',
  running: 'info',
  waiting_approval: 'warn',
  succeeded: 'good',
  failed: 'bad',
  cancelled: 'muted',
  // documents
  uploaded: 'neutral',
  processing: 'info',
  ready: 'good',
  deleted: 'muted',
  // approvals
  pending: 'warn',
  approved: 'good',
  rejected: 'bad',
  expired: 'muted',
  // connectors
  configured: 'neutral',
  enabled: 'good',
  error: 'bad',
  // policy and risk
  allow: 'good',
  deny: 'bad',
  available: 'good',
  unavailable: 'bad',
  read_only: 'good',
  internal_write: 'info',
  external_write: 'warn',
  destructive: 'bad',
  financial: 'bad',
  PASS: 'good',
  FAIL: 'bad',
  ok: 'good',
  error_span: 'bad',
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  const tone = STATUS_TONE[status] ?? 'neutral';
  return (
    <span className={`pill pill-${tone}`} data-status={status}>
      <span className="pill-dot" aria-hidden="true" />
      {label ?? status.replace(/_/g, ' ')}
    </span>
  );
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return (
    <div className="skeleton" role="status" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <div key={i} className="skeleton-line" style={{ width: `${95 - i * 12}%` }} />
      ))}
    </div>
  );
}

export function EmptyState({ title, text, icon = 'agents' }: { title: string; text?: string; icon?: IconName }) {
  return (
    <div className="empty-state">
      <div className="empty-orb" aria-hidden="true">
        <Icon name={icon} size={26} />
      </div>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
    </div>
  );
}

export function ErrorBanner({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  if (!error) return null;
  return (
    <div className="banner banner-bad" role="alert">
      <span className="banner-text">{formatApiError(error)}</span>
      {onRetry && (
        <button type="button" className="btn btn-ghost btn-sm" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  );
}
