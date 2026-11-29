import { redirect } from 'next/navigation';
import { RegisterForm } from '@/components/auth/register-form';
import { getServerSession, isGoogleOAuthConfigured } from '@/lib/auth';
import { sanitizeCallbackUrl } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

interface RegisterPageProps {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    error?: string | string[];
  }>;
}

export default async function RegisterPage({ searchParams }: RegisterPageProps) {
  const params = await searchParams;
  const rawCallback = Array.isArray(params.callbackUrl)
    ? params.callbackUrl[0]
    : params.callbackUrl;
  const rawError = Array.isArray(params.error)
    ? params.error[0]
    : params.error;
  const callbackUrl = sanitizeCallbackUrl(rawCallback);

  const session = await getServerSession();
  if (session) {
    redirect(callbackUrl);
  }

  return (
    <RegisterForm
      callbackUrl={callbackUrl}
      googleEnabled={isGoogleOAuthConfigured()}
      initialErrorKey={rawError ? 'auth.error.oauthFailed' : null}
    />
  );
}
