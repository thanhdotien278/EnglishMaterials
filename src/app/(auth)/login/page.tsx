import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { getServerSession, isGoogleOAuthConfigured } from '@/lib/auth';
import { sanitizeCallbackUrl } from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawCallback = Array.isArray(params.callbackUrl)
    ? params.callbackUrl[0]
    : params.callbackUrl;
  const callbackUrl = sanitizeCallbackUrl(rawCallback);

  const session = await getServerSession();
  if (session) {
    redirect(callbackUrl);
  }

  return (
    <LoginForm
      callbackUrl={callbackUrl}
      googleEnabled={isGoogleOAuthConfigured()}
    />
  );
}
