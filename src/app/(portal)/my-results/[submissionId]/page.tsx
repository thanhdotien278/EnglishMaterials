import { notFound } from 'next/navigation';
import { ForbiddenView } from '@/components/rbac/forbidden-view';
import { ResultDetailClient } from '@/components/results/result-detail-client';
import { ResultsErrorFeedback } from '@/components/results/results-error-feedback';
import { requirePageAccess } from '@/lib/rbac';
import { getStudentSubmissionDetail } from '@/lib/results/queries';

export const dynamic = 'force-dynamic';

interface SubmissionDetailPageProps {
  params: Promise<{ submissionId: string }>;
}

export default async function StudentResultDetailPage({
  params,
}: SubmissionDetailPageProps) {
  const { submissionId } = await params;
  const trimmedId = submissionId.trim();

  const access = await requirePageAccess({
    callbackUrl: trimmedId
      ? `/my-results/${encodeURIComponent(trimmedId)}`
      : '/my-results',
  });
  if (!access.ok) {
    return <ForbiddenView />;
  }

  const result = await getStudentSubmissionDetail(
    trimmedId,
    access.session.user.id,
  );

  if (result.status === 'forbidden') {
    return <ForbiddenView />;
  }
  if (result.status === 'not_found') {
    notFound();
  }
  if (result.status === 'db_error') {
    return <ResultsErrorFeedback variant="detail" />;
  }

  return (
    <ResultDetailClient
      key={result.detail.submissionId}
      detail={result.detail}
      studentName={access.session.user.name}
      studentCode={result.detail.studentCodeInClass ?? access.session.user.studentCode}
    />
  );
}
