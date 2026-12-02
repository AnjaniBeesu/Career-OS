import crypto from 'crypto';

export function createEmailVerificationToken(): { token: string; tokenHash: string; expiresAt: Date } {
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  return { token, tokenHash, expiresAt: new Date(Date.now() + 30 * 60 * 1000) };
}

export async function sendEmailVerification(email: string, token: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  const appUrl = process.env.APP_URL;
  if (!apiKey || !from || !appUrl) {
    throw new Error('Email verification is not configured. Set RESEND_API_KEY, RESEND_FROM_EMAIL, and APP_URL.');
  }

  const baseUrl = new URL(appUrl);
  if (!['https:', 'http:'].includes(baseUrl.protocol) || (process.env.NODE_ENV === 'production' && baseUrl.protocol !== 'https:')) {
    throw new Error('APP_URL must be a valid HTTPS URL in production.');
  }
  const verifyUrl = new URL('/api/auth/verify-email', baseUrl);
  verifyUrl.searchParams.set('token', token);

  const response = await fetch(process.env.RESEND_API_URL || 'https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Verify your CareerOS email',
      html: `<p>Verify your email address to activate your CareerOS account.</p><p><a href="${verifyUrl.toString()}">Verify email address</a></p><p>This link expires in 30 minutes. If you did not create this account, ignore this message.</p>`,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Email delivery failed (${response.status}): ${detail.slice(0, 240)}`);
  }
}

export async function sendPasswordResetCode(email: string, code: string): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!apiKey || !from) throw new Error('Password reset email delivery is not configured.');

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: 'Your CareerOS password reset code',
      html: `<p>Your CareerOS password reset code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${code}</p><p>This code expires in 15 minutes. If you did not request a password reset, ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Password reset email delivery failed (${response.status}): ${detail.slice(0, 240)}`);
  }
}
