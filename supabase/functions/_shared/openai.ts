const RETRYABLE = new Set([429, 500, 502, 503, 504]);
const BACKOFF = [1000, 2500];
const DEFAULT_MODELS = ["gpt-6-luna"];

const responseText = (result: any) => result?.output_text || result?.output?.flatMap((item: any) => item.content || []).map((part: any) => part.text || "").join("").trim() || "";

function toResponsesInput(payload: any) {
  if (typeof payload?.input === "string" || Array.isArray(payload?.input)) return payload.input;
  const parts = payload?.contents?.flatMap((content: any) => content.parts || []) || [];
  return [{ role: "user", content: parts.map((part: any) => {
    if (part.text) return { type: "input_text", text: part.text };
    if (part.inline_data) {
      const uri = `data:${part.inline_data.mime_type};base64,${part.inline_data.data}`;
      return part.inline_data.mime_type?.startsWith("image/")
        ? { type: "input_image", image_url: uri, detail: "auto" }
        : { type: "input_file", filename: "source.pdf", file_data: uri };
    }
    return null;
  }).filter(Boolean) }];
}

export function parseOpenAIJson<T = Record<string, unknown>>(result: any, label = "OpenAI"): T {
  const text = responseText(result);
  if (!text) throw new Error(`${label} returned an empty result.`);
  try {
    const parsed = JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ""));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected an object.");
    return parsed as T;
  } catch {
    throw new Error(`${label} returned invalid JSON.`);
  }
}

export async function generateOpenAI(apiKey: string, payload: any) {
  const configured = (Deno.env.get("OPENAI_MODEL_FALLBACKS") || Deno.env.get("OPENAI_MODEL") || "").split(",").map((model) => model.trim()).filter(Boolean);
  const models = [...new Set([...configured, ...DEFAULT_MODELS])];
  let lastError: any;
  for (const model of models) {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch("https://api.openai.com/v1/responses", {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
          body: JSON.stringify({ model, input: toResponsesInput(payload), store: true, ...(payload?.generationConfig?.responseMimeType === "application/json" ? { text: { format: { type: "json_object" } } } : {}) }),
          signal: AbortSignal.timeout(60_000),
        });
        const result = await response.json().catch(() => ({}));
        if (response.ok && !result?.error) {
          if (!responseText(result)) throw new Error("OpenAI returned an empty result.");
          console.info(`[OpenAI] ${model} succeeded.`);
          return result;
        }
        lastError = Object.assign(new Error(result?.error?.message || `OpenAI returned HTTP ${response.status}.`), { status: response.status });
        if (response.status === 404 || /model_not_found|model .*not found/i.test(lastError.message)) break;
        if (!RETRYABLE.has(response.status)) throw lastError;
      } catch (error) {
        if (error === lastError) throw error;
        lastError = error;
        const transient = RETRYABLE.has(Number((error as any)?.status)) || /fetch failed|failed to fetch|network|ECONNRESET|ETIMEDOUT|AbortError|timed?\s*out|timeout/i.test(String((error as any)?.message || error));
        if (!transient) throw error;
      }
      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, BACKOFF[attempt]));
    }
  }
  throw lastError || new Error("OpenAI service is temporarily unavailable.");
}
