import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { MyResultsClient } from '@/components/results/my-results-client';
import { ResultsErrorFeedback } from '@/components/results/results-error-feedback';
import { requirePageAccess } from '@/lib/rbac';
import { listStudentResults } from '@/lib/results/queries';

export const dynamic = 'force-dynamic';

export default async function MyResultsPage() {
  const access = await requirePageAccess({ callbackUrl: '/my-results' });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const result = await listStudentResults(access.session.user.id);
  if (result.status === 'db_error') {
    return <ResultsErrorFeedback variant="list" />;
  }

  return (
    <MyResultsClient
      items={result.items}
      summary={result.summary}
      filters={result.filters}
    />
  );
}
