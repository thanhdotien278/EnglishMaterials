import { redirect } from 'next/navigation';
import { ProfileClient } from '@/components/profile/profile-client';
import { StateFeedback } from '@/components/ui/state-feedback';
import { getCurrentUserProfileResult } from '@/lib/auth';
import { listEnrollmentsForUser } from '@/lib/classes/enrollments';
import { requirePageAccess } from '@/lib/rbac';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const access = await requirePageAccess({ callbackUrl: '/profile' });

  const result = await getCurrentUserProfileResult(access.session);
  if (result.status === 'unauthenticated') {
    redirect('/login?callbackUrl=%2Fprofile');
  }
  if (result.status === 'error') {
    return <StateFeedback kind="error" />;
  }

  const initialEnrollments = await listEnrollmentsForUser(result.profile.id);

  return (
    <ProfileClient
      initialProfile={result.profile}
      initialEnrollments={initialEnrollments}
    />
  );
}
