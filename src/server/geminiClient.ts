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
  const attempts: { model: string; delayMs: number }[] = [
    { model: PRIMARY_MODEL, delayMs: 0 },
    { model: FALLBACK_MODEL, delayMs: 400 },
    { model: PRIMARY_MODEL, delayMs: 900 },
    { model: FALLBACK_MODEL, delayMs: 1500 },
    { model: PRIMARY_MODEL, delayMs: 2200 },
    { model: FALLBACK_MODEL, delayMs: 3000 },
  ];

  const attemptErrors: string[] = [];
  let lastError: any;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((r) => setTimeout(r, attempt.delayMs));
    }
    try {
      return await generateWithTimeout(attempt.model, params, timeoutMs);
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
  const combined = new Error(
    `${String(lastError?.message || lastError || 'AI request failed')} [attempts: ${attemptErrors.join(' | ')}]`
  );
  throw combined;
}
