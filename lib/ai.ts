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

export function getOpenAI(): OpenAI {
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
