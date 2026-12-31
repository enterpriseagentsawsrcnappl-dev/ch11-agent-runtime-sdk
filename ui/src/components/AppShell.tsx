import { useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Icon, type IconName } from './icons';
import { useAsync } from '../hooks/useAsync';
import { getJson } from '../api/client';
import type { Health } from '../api/types';
import { StatusPill } from './ui';

export interface NavItem {
  to: string;
  label: string;
  icon: IconName;
  end?: boolean;
}

export interface NavGroup {
  id: string;
  label: string;
  items: NavItem[];
}

/** Left navigation, top to bottom. Order matters: it is the order users see on screen. */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Project',
    items: [
      { to: '/', label: 'Overview', icon: 'dashboard', end: true },
      { to: '/api', label: 'API reference', icon: 'api' },
    ],
  },
  {
    id: 'knowledge',
    label: 'Knowledge Base',
    items: [
      { to: '/knowledge/glossary', label: 'Term glossary', icon: 'glossary' },
      { to: '/knowledge/about', label: 'About this Project', icon: 'about' },
      { to: '/knowledge/tools', label: 'Tools & Frameworks', icon: 'tools' },
      { to: '/knowledge/code', label: 'Code explainer', icon: 'code' },
    ],
  },
];

/** The quiz sits alone at the bottom of the left menu, as the brief asks. */
export const QUIZ_ITEM: NavItem = { to: '/learn', label: 'Check My Understanding', icon: 'learn' };

export function AppShell() {
  const location = useLocation();
  const [navOpen, setNavOpen] = useState(false);
  const health = useAsync(() => getJson<Health>('/health/ready'), []);
  const ready = health.error === null && health.data !== null;

  return (
    <div className={`shell ${navOpen ? 'nav-open' : ''}`}>
      <aside className="sidebar" id="primary-nav" aria-label="Primary">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <Icon name="agents" size={20} />
          </span>
          <div>
            <strong>Agent Runtime SDK</strong>
            <span className="brand-sub">Budgets, cancellation, replay · ch11</span>
          </div>
        </div>
        <nav aria-label="Main navigation" className="nav">
          {NAV_GROUPS.map((group) => (
            <div className="nav-group" key={group.id}>
              <p className="nav-label" id={`nav-${group.id}`}>{group.label}</p>
              <ul aria-labelledby={`nav-${group.id}`}>
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.end}
                      className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
                      onClick={() => setNavOpen(false)}
                    >
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div className="nav-footer">
          <hr className="nav-divider" />
          <NavLink
            to={QUIZ_ITEM.to}
            className={({ isActive }) => `nav-link ${isActive ? 'nav-link-active' : ''}`}
            onClick={() => setNavOpen(false)}
          >
            <Icon name={QUIZ_ITEM.icon} />
            <span>{QUIZ_ITEM.label}</span>
          </NavLink>
        </div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button
            type="button"
            className="btn btn-ghost btn-icon nav-toggle"
            aria-expanded={navOpen}
            aria-controls="primary-nav"
            onClick={() => setNavOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            <Icon name="menu" />
          </button>
          <div className="topbar-meta">
            <span className="chip" title="Where the console gets its data">
              <span className="chip-label">API</span> via /v1 proxy
            </span>
            {health.data && (
              <span className="chip chip-muted" title="Readiness from /health/ready">
                model {health.data.model ?? '-'} · store {health.data.store ?? '-'}
              </span>
            )}
            {!ready && health.error !== null && <StatusPill status="unavailable" label="API not reachable" />}
          </div>
          <div className="topbar-links">
            <a className="btn btn-ghost btn-sm" href="/docs" target="_blank" rel="noreferrer">
              <Icon name="external" size={16} /> Swagger
            </a>
          </div>
        </header>
        <main id="main" className="content" key={location.pathname.split('/')[1] ?? 'root'} tabIndex={-1}>
          <Outlet />
        </main>
      </div>
    </div>
  );
}
