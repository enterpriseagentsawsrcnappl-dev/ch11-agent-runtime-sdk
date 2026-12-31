import { Card, PageHeader, StatusPill } from '../../components/ui';
import { CRITERIA, IMPLEMENTED, NOT_EXERCISED, PRD_LINK, PURPOSE } from '../../content/about';

/** About this project: purpose, the PRD, what is built, what is not, and the acceptance criteria. */
export function AboutPage() {
  return (
    <>
      <PageHeader eyebrow="Knowledge Base" title="About this Project" subtitle="Chapter 11, Engineering a Production-Grade Agent Runtime. A shared platform component." />

      <div className="grid grid-2">
        <Card title="Purpose">
          <p>{PURPOSE}</p>
          <p className="small muted">Domain: shared platform component. Size: medium, about 2 to 3 weeks for one engineer (PRD).</p>
        </Card>
        <Card title="Product requirements document">
          <p><strong>{PRD_LINK.label}</strong></p>
          <p className="small"><code>{PRD_LINK.path}</code></p>
          <p className="small muted">{PRD_LINK.note}</p>
        </Card>
      </div>

      <Card title="What is implemented">
        <ul className="list small">
          {IMPLEMENTED.map((item) => (
            <li key={item}><StatusPill status="ok" label="built" /> <span>{item}</span></li>
          ))}
        </ul>
      </Card>

      <Card title="What is not exercised" aside={<StatusPill status="pending" label="not run offline" />}>
        <p className="small muted">Quoted from the README's "Not exercised" section.</p>
        {NOT_EXERCISED.map((line) => (
          <blockquote key={line} className="quote">{line}</blockquote>
        ))}
      </Card>

      <Card title="Acceptance criteria (PRD section 8)">
        <ul className="criteria-list">
          {CRITERIA.map((c) => (
            <li key={c.id}>
              <div className="row spread">
                <strong>{c.id}</strong>
                <StatusPill status={c.status === 'Not exercised' ? 'pending' : 'ok'} label={c.status} />
              </div>
              <span className="small">{c.text}</span>
              <span className="muted small">Evidence: {c.evidence}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
