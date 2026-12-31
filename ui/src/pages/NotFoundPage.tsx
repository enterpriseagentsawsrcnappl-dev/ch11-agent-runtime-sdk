import { Link } from 'react-router-dom';
import { Card, EmptyState, PageHeader } from '../components/ui';

export function NotFoundPage() {
  return (
    <>
      <PageHeader title="Page not found" subtitle="The menu on the left lists every page in this console." />
      <Card>
        <EmptyState title="Nothing at this address" text="Go back to the overview." icon="dashboard" />
        <p className="row" style={{ justifyContent: 'center' }}><Link to="/">Back to the overview</Link></p>
      </Card>
    </>
  );
}
