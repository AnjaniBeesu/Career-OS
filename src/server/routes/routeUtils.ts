import type { AuthRequest } from '../../middleware/auth.ts';

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

export function authRateLimit(maxAttempts: number, windowMs: number) {
  return (req: AuthRequest, res: any, next: any) => {
    const now = Date.now();
    const key = `${req.ip || req.socket.remoteAddress || 'unknown'}:${req.path}`;
    const current = authRateBuckets.get(key);

    if (!current || current.resetAt <= now) {
      authRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    if (current.count >= maxAttempts) {
      res.setHeader('Retry-After', String(Math.ceil((current.resetAt - now) / 1000)));
      return res.status(429).json({ error: 'Too many attempts. Please wait before trying again.' });
    }

    current.count += 1;
    return next();
  };
}

// Periodically remove expired entries so the in-memory limiter stays bounded.
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of authRateBuckets) {
    if (bucket.resetAt <= now) authRateBuckets.delete(key);
  }
}, 5 * 60 * 1000);

export function formatAiRouteError(error: unknown, fallback: string): { status: number; message: string } {
  const raw = String((error as { message?: unknown })?.message || error || '').trim();
  if (!raw) return { status: 500, message: fallback };

  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return { status: 502, message: `${fallback} (AI service authorization/key issue: ${raw.slice(0, 180)})` };
  }
  if (raw.includes('UNAVAILABLE') || raw.includes('503') || raw.includes('high demand') || raw.includes('timed out')) {
    return { status: 503, message: `${fallback} (AI service temporarily busy — please retry: ${raw.slice(0, 700)})` };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return { status: 429, message: `${fallback} (AI rate/quota limit reached, please retry shortly)` };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return { status: 502, message: `${fallback} (Model/endpoint issue: ${raw.slice(0, 400)})` };
  }
  return { status: 500, message: `${fallback} (${raw.slice(0, 500)})` };
}
