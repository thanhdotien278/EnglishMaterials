import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/auth/login-form';
import { getServerSession, isGoogleOAuthConfigured } from '@/lib/auth';
import {
  isPublicRegistrationEnabled,
  sanitizeCallbackUrl,
} from '@/lib/auth-helpers';

export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{
    callbackUrl?: string | string[];
    error?: string | string[];
    reset?: string | string[];
  }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const rawCallback = Array.isArray(params.callbackUrl)
    ? params.callbackUrl[0]
    : params.callbackUrl;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const rawReset = Array.isArray(params.reset) ? params.reset[0] : params.reset;
  const callbackUrl = sanitizeCallbackUrl(rawCallback);

  const session = await getServerSession();
  if (session) {
    if (session.user.isActive === false) {
      redirect('/account-inactive');
    }
    redirect(callbackUrl);
  }

  return (
    <LoginForm
      callbackUrl={callbackUrl}
      googleEnabled={isGoogleOAuthConfigured()}
      registrationEnabled={isPublicRegistrationEnabled()}
      initialErrorKey={rawError ? 'auth.error.oauthFailed' : null}
      initialNoticeKey={
        rawReset === 'success' ? 'auth.reset.successNotice' : null
      }
    />
  );
}
