import type { ProviderId } from "./models";

/**
 * The model catalogue for one provider key.
 *
 * Instead of writing model ids into the app, we ask the provider what its key
 * can use: Gemini's ListModels, OpenAI's /v1/models and Anthropic's /v1/models.
 * The list is whatever the account sees — it changes when the provider ships or
 * retires a model.
 */

export interface CatalogueModel {
  id: string;
  label: string;
  hint?: string;
  tier: "free" | "paid";
}

export const PROVIDER_LABELS: Record<ProviderId, string> = {
  gemini: "Gemini",
  openai: "OpenAI (ChatGPT)",
  anthropic: "Anthropic (Claude)",
};

export class CatalogueError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "CatalogueError";
    this.status = status;
  }
}

async function getJson(url: string, init: RequestInit, provider: ProviderId): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20_000);
  try {
    const res = await fetch(url, { ...init, cache: "no-store", signal: controller.signal });
    const text = await res.text();
    if (!res.ok) {
      let message = text.slice(0, 300);
      try {
        const parsed = JSON.parse(text) as { error?: { message?: string } | string; message?: string };
        message =
          (typeof parsed.error === "string" ? parsed.error : parsed.error?.message) ||
          parsed.message ||
          message;
      } catch {
        /* not JSON — keep the raw text */
      }
      throw new CatalogueError(`${PROVIDER_LABELS[provider]} answered ${res.status}: ${message}`, res.status === 401 || res.status === 403 ? 401 : 502);
    }
    return JSON.parse(text) as unknown;
  } catch (error) {
    if (error instanceof CatalogueError) throw error;
    const reason = error instanceof Error ? error.message : String(error);
    throw new CatalogueError(`Could not reach ${PROVIDER_LABELS[provider]}: ${reason}`, 502);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Free-tier tag for a Gemini model, from Google's published pricing (checked
 * Dec 2026): Flash, Flash-Lite, Live, TTS, embedding and Gemma models are free
 * of charge on the free tier; the 2.5 Pro is the one Pro model that is, and
 * image, video, music and computer-use models are paid only. Google can change
 * this — the tag is a guide, not a guarantee.
 */
function geminiTier(id: string): "free" | "paid" {
  const s = id.toLowerCase();
  if (s.includes("pro")) return s.includes("2.5-pro") ? "free" : "paid";
  if (/(image|imagen|veo|lyria|tts|computer-use|omni|nano-banana)/.test(s)) return "paid";
  return "free";
}

async function listGemini(key: string): Promise<CatalogueModel[]> {
  const out: CatalogueModel[] = [];
  let pageToken = "";
  for (let page = 0; page < 5; page++) {
    const url =
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=1000` +
      (pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : "");
    const data = (await getJson(url, { method: "GET" }, "gemini")) as {
      models?: {
        name?: string;
        displayName?: string;
        description?: string;
        inputTokenLimit?: number;
        supportedGenerationMethods?: string[];
      }[];
      nextPageToken?: string;
    };
    for (const model of data.models ?? []) {
      const id = String(model.name ?? "").replace(/^models\//, "");
      if (!id) continue;
      // Only models that can actually answer a chat turn.
      const methods = model.supportedGenerationMethods ?? [];
      if (methods.length && !methods.includes("generateContent")) continue;
      out.push({
        id,
        label: model.displayName || id,
        hint: [model.inputTokenLimit ? `${Math.round(model.inputTokenLimit / 1000)}k context` : "", (model.description ?? "").split("\n")[0]]
          .filter(Boolean)
          .join(" · ")
          .slice(0, 160),
        tier: geminiTier(id),
      });
    }
    pageToken = data.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return out.sort((a, b) => a.id.localeCompare(b.id));
}

/** OpenAI's list is every object the key can see; keep the chat models. */
const OPENAI_CHAT = /^(gpt-|o[1-9]|chatgpt-)/i;
const OPENAI_NOT_CHAT = /(embed|tts|whisper|dall-e|image|audio|realtime|moderation|transcribe|search|codex|sora|instruct|computer-use|deep-research)/i;

async function listOpenAi(key: string): Promise<CatalogueModel[]> {
  const data = (await getJson(
    "https://api.openai.com/v1/models",
    { method: "GET", headers: { Authorization: `Bearer ${key}` } },
    "openai",
  )) as { data?: { id?: string; owned_by?: string }[] };
  return (data.data ?? [])
    .map((m) => String(m.id ?? ""))
    .filter((id) => id && OPENAI_CHAT.test(id) && !OPENAI_NOT_CHAT.test(id))
    .sort()
    .map((id) => ({ id, label: id, hint: "OpenAI API · paid per token", tier: "paid" as const }));
}

async function listAnthropic(key: string): Promise<CatalogueModel[]> {
  const data = (await getJson(
    "https://api.anthropic.com/v1/models?limit=1000",
    {
      method: "GET",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01" },
    },
    "anthropic",
  )) as { data?: { id?: string; display_name?: string; created_at?: string }[] };
  return (data.data ?? [])
    .filter((m) => typeof m.id === "string")
    .map((m) => ({
      id: String(m.id),
      label: m.display_name || String(m.id),
      hint: "Anthropic API · paid per token",
      tier: "paid" as const,
    }))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export async function listCatalogue(provider: ProviderId, key: string): Promise<CatalogueModel[]> {
  const clean = key.trim();
  if (!clean) throw new CatalogueError("Paste an API key first.", 400);
  if (provider === "gemini") return listGemini(clean);
  if (provider === "openai") return listOpenAi(clean);
  if (provider === "anthropic") return listAnthropic(clean);
  throw new CatalogueError("Unknown provider.", 400);
}
