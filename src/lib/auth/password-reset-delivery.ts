export interface PasswordResetDeliveryPayload {
  email: string;
  name?: string | null;
  url: string;
  token: string;
  expiresInSec: number;
}

export interface PasswordResetDeliveryDeps {
  fetchImpl?: typeof fetch;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export async function deliverPasswordResetEmail(
  payload: PasswordResetDeliveryPayload,
  deps: PasswordResetDeliveryDeps = {},
): Promise<{ channel: 'resend' | 'webhook' | 'console' | 'noop' }> {
  const fetchFn = deps.fetchImpl ?? fetch;
  const resendApiKey = process.env.RESEND_API_KEY?.trim();
  const fromEmail = process.env.PASSWORD_RESET_FROM_EMAIL?.trim();

  if (resendApiKey && fromEmail) {
    const safeRecipient = escapeHtml(payload.name?.trim() || payload.email);
    const safeUrl = escapeHtml(payload.url);
    const response = await fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [payload.email],
        subject: 'Đặt lại mật khẩu / Reset your password',
        html: `<p>Xin chào ${safeRecipient},</p><p>Nhấn vào liên kết sau để đặt lại mật khẩu (có hiệu lực trong ${Math.round(payload.expiresInSec / 60)} phút):</p><p><a href="${safeUrl}">${safeUrl}</a></p>`,
      }),
    });
    if (!response.ok) {
      throw new Error(`RESEND_DELIVERY_FAILED_${response.status}`);
    }
    return { channel: 'resend' };
  }

  const webhookUrl = process.env.PASSWORD_RESET_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    const webhookToken = process.env.PASSWORD_RESET_WEBHOOK_TOKEN?.trim();
    const response = await fetchFn(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(webhookToken ? { Authorization: `Bearer ${webhookToken}` } : {}),
      },
      body: JSON.stringify({
        to: payload.email,
        name: payload.name ?? null,
        url: payload.url,
        expiresInSec: payload.expiresInSec,
      }),
    });
    if (!response.ok) {
      throw new Error(`WEBHOOK_DELIVERY_FAILED_${response.status}`);
    }
    return { channel: 'webhook' };
  }

  if (process.env.NODE_ENV !== 'production') {
    console.info(`[password-reset] to=${payload.email} url=${payload.url}`);
    return { channel: 'console' };
  }

  return { channel: 'noop' };
}
