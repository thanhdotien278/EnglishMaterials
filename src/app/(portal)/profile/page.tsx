import { redirect } from 'next/navigation';
import { ProfileClient } from '@/components/profile/profile-client';
import { getCurrentUserProfile } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const profile = await getCurrentUserProfile();
  if (!profile) {
    redirect('/login?callbackUrl=%2Fprofile');
  }

  return <ProfileClient initialProfile={profile} />;
}
