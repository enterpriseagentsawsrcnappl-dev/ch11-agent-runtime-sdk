import { CODE_FILES, REQUEST_FLOW } from '../../content/codeExplainer';
import { Card, PageHeader } from '../../components/ui';

/** Code explainer: the file layout, the request flow, and short excerpts copied from the real files. */
export function CodeExplainerPage() {
  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Code explainer"
        subtitle="The layout file by file, then the path one POST /v1/runs takes through the code. Excerpts are copied from the files named above them."
      />

      <Card title="Request flow: POST /v1/runs">
        <ol className="flow-list">
          {REQUEST_FLOW.map((s) => (
            <li key={s.label}>
              <strong>{s.label}</strong>
              <span className="where">{s.where}</span>
              <p className="detail small">{s.detail}</p>
            </li>
          ))}
        </ol>
      </Card>

      <h2 className="subtitle" style={{ marginTop: 18 }}>File by file</h2>
      <div className="grid grid-2">
        {CODE_FILES.map((f, i) => (
          <Card key={f.file} className="file-card" delay={Math.min(i, 8) * 40}>
            <h3>{f.file}</h3>
            <p className="small">{f.role}</p>
            <ul className="small">
              {f.points.map((p) => <li key={p}>{p}</li>)}
            </ul>
            {f.excerpt && (
              <>
                <p className="excerpt-caption">{f.excerpt.caption} <span className="where">{f.excerpt.file}</span></p>
                <pre className="snippet">{f.excerpt.code}</pre>
              </>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
