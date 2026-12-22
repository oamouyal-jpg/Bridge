import OpenAI from "openai";

export function isAiConfigured(): boolean {
  return Boolean(process.env.OPENAI_API_KEY?.trim());
}

export function requireApiKey(): string {
  const k = process.env.OPENAI_API_KEY?.trim();
  if (!k) {
    throw new Error(
      "OPENAI_API_KEY is not set. Add it to .env.local to enable AI features."
    );
  }
  return k;
}

/**
 * Daily ceiling on AI requests across the whole site, so a busy day (or a
 * script) can't run up the bill. Resets at midnight UTC and on restart; also
 * set a hard monthly limit in the OpenAI account itself.
 */
const BUDGET_KEY = "__bridge_ai_budget_v1__";
function spendOneAiCall() {
  const max = Number(process.env.BRIDGE_DAILY_AI_CALLS) || 3000;
  const g = globalThis as unknown as Record<string, { day: string; used: number } | undefined>;
  const day = new Date().toISOString().slice(0, 10);
  if (g[BUDGET_KEY]?.day !== day) g[BUDGET_KEY] = { day, used: 0 };
  const b = g[BUDGET_KEY]!;
  if (b.used >= max) {
    console.error(`[bridge] daily AI limit reached (${max}). Raise BRIDGE_DAILY_AI_CALLS to allow more.`);
    throw new Error("Bridge has reached its limit for today. Please come back tomorrow; your conversation is saved.");
  }
  b.used += 1;
}

export function getOpenAI(): OpenAI {
  spendOneAiCall();
  return new OpenAI({ apiKey: requireApiKey() });
}

export function modelName(): string {
  return process.env.OPENAI_MODEL?.trim() || "gpt-4o-mini";
}

/**
 * Model for the calls that shape the live conversation (Bridge's guiding
 * turns and the rewrite). These need judgment, so they default to a stronger
 * model than the rest of the app. Override with BRIDGE_GUIDE_MODEL.
 */
export function guideModelName(): string {
  return process.env.BRIDGE_GUIDE_MODEL?.trim() || "gpt-4o";
}

export async function completeJson<T>(
  system: string,
  user: string,
  opts: { model?: string; temperature?: number } = {}
): Promise<T> {
  const model = opts.model ?? modelName();
  try {
    return await completeJsonWith<T>(model, system, user, opts.temperature);
  } catch (err) {
    // If a stronger model isn't available on this key, fall back to the default.
    const status = (err as { status?: number }).status;
    if (model !== modelName() && (status === 404 || status === 403 || status === 400)) {
      console.warn(`[bridge] model ${model} unavailable (${status}); falling back to ${modelName()}`);
      return completeJsonWith<T>(modelName(), system, user, opts.temperature);
    }
    throw err;
  }
}

async function completeJsonWith<T>(model: string, system: string, user: string, temperature = 0.35): Promise<T> {
  const client = getOpenAI();
  const res = await client.chat.completions.create({
    model,
    temperature,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const text = res.choices[0]?.message?.content;
  if (!text) throw new Error("The model returned an empty response.");
  return JSON.parse(text) as T;
}
