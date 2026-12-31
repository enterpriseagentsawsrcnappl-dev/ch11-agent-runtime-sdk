import { useMemo, useState } from 'react';
import { GLOSSARY } from '../../content/glossary';
import { Card, EmptyState, PageHeader } from '../../components/ui';

/** Term glossary: each term, its definition and where it appears in the code. */
export function GlossaryPage() {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return GLOSSARY;
    return GLOSSARY.filter((g) => `${g.term} ${g.definition} ${g.location}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Term glossary"
        subtitle={`${GLOSSARY.length} terms from this project's runtime, each with the file and symbol where it lives.`}
      />
      <Card>
        <label htmlFor="glossary-search">Search terms</label>
        <input
          id="glossary-search"
          type="search"
          className="search-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="e.g. budget, cancel, tenant"
        />
      </Card>
      {shown.length === 0 && <Card><EmptyState title="No term matches" text="Try a shorter word." icon="glossary" /></Card>}
      <div className="term-grid">
        {shown.map((g, i) => (
          <Card key={g.term} className="term-card" delay={Math.min(i, 10) * 30}>
            <h3>{g.term}</h3>
            <p className="small">{g.definition}</p>
            <div className="where">{g.location}</div>
          </Card>
        ))}
      </div>
    </>
  );
}
