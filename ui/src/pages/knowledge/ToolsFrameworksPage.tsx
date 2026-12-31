import { TOOLS } from '../../content/tools';
import { Card, PageHeader } from '../../components/ui';

const GROUP_ORDER = ['Backend', 'Data', 'Agent and tools', 'Tests', 'Frontend', 'Build and runtime'] as const;

/** Every tool, library and framework the project uses, with its version and role. */
export function ToolsFrameworksPage() {
  return (
    <>
      <PageHeader
        eyebrow="Knowledge Base"
        title="Tools & Frameworks"
        subtitle="Versions are the pins in pyproject.toml, the Docker images and the installed UI packages. No deployment tooling beyond Docker Compose is included."
      />
      {GROUP_ORDER.map((group) => {
        const items = TOOLS.filter((t) => t.group === group);
        if (items.length === 0) return null;
        return (
          <section key={group} aria-labelledby={`grp-${group}`}>
            <h2 id={`grp-${group}`} className="subtitle" style={{ marginTop: 18 }}>{group}</h2>
            <div className="tool-grid">
              {items.map((t, i) => (
                <Card key={t.name} className="tool-card" delay={i * 40}>
                  <h3>{t.name}</h3>
                  <span className="tool-version">{t.version}</span>
                  <span className="small">{t.role}</span>
                  <span className="where">{t.where}</span>
                </Card>
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}
