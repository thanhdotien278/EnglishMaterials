import { redirect } from 'next/navigation';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { getServerSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage() {
  const session = await getServerSession();
  if (session) {
    if (session.user.isActive === false) {
      redirect('/account-inactive');
    }
    redirect('/');
  }

  return <ForgotPasswordForm />;
}
