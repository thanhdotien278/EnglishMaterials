import { ResetPasswordForm } from '@/components/auth/reset-password-form';

export const dynamic = 'force-dynamic';

interface ResetPasswordPageProps {
  searchParams: Promise<{
    token?: string | string[];
    error?: string | string[];
  }>;
}

export default async function ResetPasswordPage({
  searchParams,
}: ResetPasswordPageProps) {
  const params = await searchParams;
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const token = rawToken?.trim() ? rawToken.trim() : null;

  return (
    <ResetPasswordForm
      token={token}
      initialErrorKey={rawError ? 'auth.reset.invalidToken' : null}
    />
  );
}
