import { AccountInactiveView } from '@/components/auth/account-inactive-view';
import { getServerSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AccountInactivePage() {
  const session = await getServerSession();
  return <AccountInactiveView signedIn={Boolean(session)} />;
}
