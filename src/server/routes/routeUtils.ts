import type { AuthRequest } from '../../middleware/auth.ts';
import { consumeAiQuota, consumeRateLimit } from '../securityStore.ts';

let cleanupCounter = 0;

export function authRateLimit(maxAttempts: number, windowMs: number) {
  return async (req: AuthRequest, res: any, next: any) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    try {
      const result = await consumeRateLimit(`auth-ip:${ip}:${req.baseUrl}${req.path}`, maxAttempts, windowMs);
      const email = typeof req.body?.email === 'string' ? req.body.email.toLowerCase().trim().slice(0, 254) : '';
      const accountResult = email
        ? await consumeRateLimit(`auth-account:${req.path}:${email}`, maxAttempts, windowMs)
        : { allowed: true, retryAfterSeconds: result.retryAfterSeconds };
      if (!result.allowed || !accountResult.allowed) {
        const retryAfter = Math.max(result.allowed ? 0 : result.retryAfterSeconds, accountResult.allowed ? 0 : accountResult.retryAfterSeconds);
        res.setHeader('Retry-After', String(retryAfter));
        return res.status(429).json({ error: 'Too many attempts. Please wait before trying again.' });
      }
      cleanupCounter += 1;
      if (cleanupCounter % 100 === 0) {
        // Opportunistic cleanup; the index keeps this bounded and no cron service is required.
        void import('drizzle-orm').then(({ sql }) =>
          import('../../db/index.ts').then(({ db }) =>
            db.execute(sql`DELETE FROM careeros_rate_limits WHERE reset_at < NOW() - INTERVAL '1 day'`)
          )
        ).catch((error) => console.error('Rate-limit cleanup failed:', error));
      }
      return next();
    } catch (error) {
      console.error('Shared rate-limit store unavailable:', error);
      return res.status(503).json({ error: 'Security controls are temporarily unavailable. Please retry shortly.' });
    }
  };
}

export function aiUsageLimit(dailyLimit = 40) {
  return async (req: AuthRequest, res: any, next: any) => {
    if (!req.dbUser?.id) return res.status(401).json({ error: 'Authentication required.' });
    try {
      const quota = await consumeAiQuota(req.dbUser.id, dailyLimit);
      res.setHeader('X-AI-Quota-Limit', String(dailyLimit));
      res.setHeader('X-AI-Quota-Remaining', String(quota.remaining));
      res.setHeader('X-AI-Quota-Reset', quota.resetAt);
      if (!quota.allowed) {
        return res.status(429).json({
          error: 'Daily AI usage limit reached. Your quota resets at the next daily boundary.',
          resetAt: quota.resetAt,
        });
      }
      return next();
    } catch (error) {
      console.error('AI quota store unavailable:', error);
      return res.status(503).json({ error: 'AI usage controls are temporarily unavailable. Please retry shortly.' });
    }
  };
}

export function formatAiRouteError(error: unknown, fallback: string): { status: number; message: string } {
  const raw = String((error as { message?: unknown })?.message || error || '').toLowerCase();
  if (raw.includes('permission_denied') || raw.includes('api_key_invalid') || raw.includes('403')) {
    return { status: 502, message: `${fallback} The AI provider rejected the request. Please contact support if the issue persists.` };
  }
  if (raw.includes('unavailable') || raw.includes('503') || raw.includes('high demand') || raw.includes('timed out')) {
    return { status: 503, message: `${fallback} The AI service is temporarily unavailable. Please retry shortly.` };
  }
  if (raw.includes('resource_exhausted') || raw.includes('429')) {
    return { status: 429, message: 'The AI usage limit has been reached. Please retry later.' };
  }
  if (raw.includes('not_found') || raw.includes('404')) {
    return { status: 502, message: `${fallback} The AI service endpoint is unavailable.` };
  }
  return { status: 500, message: fallback };
}
