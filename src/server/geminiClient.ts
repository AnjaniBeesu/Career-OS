import { GoogleGenAI } from '@google/genai';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function isTransientAiError(err: any): boolean {
  const msg = String(err?.message || err || '').toUpperCase();
  const status = Number(err?.status || err?.code || 0);
  return (
    status === 503 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('HIGH DEMAND') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    msg.includes('TIMED OUT') ||
    msg.includes('TIMEOUT') ||
    msg.includes('ABORT') ||
    msg.includes('ECONNRESET')
  );
}

async function generateWithTimeout(
  model: string,
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>,
  timeoutMs: number
) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('AI request timed out')), timeoutMs);

  try {
    return await ai.models.generateContent({
      ...params,
      model,
      config: {
        ...(params.config || {}),
        abortSignal: controller.signal,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function generateContentResilient(
  params: Omit<Parameters<typeof ai.models.generateContent>[0], 'model'>,
  timeoutMs = 28000
) {
  // Treat timeoutMs as one end-to-end budget, not a fresh timeout per retry.
  // This prevents a single AI request from blocking a route for several minutes.
  const deadline = Date.now() + Math.max(1, timeoutMs);
  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_MODEL, delayMs: 0 },
    { model: FALLBACK_MODEL, delayMs: 300 },
    { model: PRIMARY_MODEL, delayMs: 700 },
  ];

  const attemptErrors: string[] = [];
  let lastError: unknown;

  for (const attempt of attempts) {
    const remainingBeforeDelay = deadline - Date.now();
    if (remainingBeforeDelay <= 0) break;

    if (attempt.delayMs > 0) {
      await new Promise((resolve) =>
        setTimeout(resolve, Math.min(attempt.delayMs, remainingBeforeDelay))
      );
    }

    const remainingMs = deadline - Date.now();
    if (remainingMs <= 0) break;

    try {
      return await generateWithTimeout(attempt.model, params, remainingMs);
    } catch (err: any) {
      lastError = err;
      const errMsg = String(err?.message || err).slice(0, 140);
      attemptErrors.push(`${attempt.model}: ${errMsg}`);

      if (!isTransientAiError(err)) {
        throw err;
      }

      console.warn(`Gemini transient error on ${attempt.model}:`, errMsg);
    }
  }

  const reason = String((lastError as any)?.message || lastError || 'AI request timed out');
  throw new Error(
    `${reason} [completed ${attemptErrors.length} attempt(s) within ${timeoutMs}ms: ${attemptErrors.join(' | ')}]`
  );
}
