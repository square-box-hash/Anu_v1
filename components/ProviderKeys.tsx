"use client";

import React, { useMemo, useState } from "react";
import { useStore } from "@/lib/store";
import type { CustomModelConfig, ProviderId } from "@/lib/models";
import { cx } from "@/lib/utils";
import { Check, Refresh, Search } from "./Icons";
import { SectionTitle, inputClass } from "./ui";

interface CatalogueModel {
  id: string;
  label: string;
  hint?: string;
  tier: "free" | "paid";
}

const PROVIDERS: { id: ProviderId; label: string; placeholder: string }[] = [
  { id: "gemini", label: "Gemini", placeholder: "AIza…" },
  { id: "openai", label: "OpenAI (ChatGPT)", placeholder: "sk-…" },
  { id: "anthropic", label: "Anthropic (Claude)", placeholder: "sk-ant-…" },
];

const PROVIDER_NAME: Record<ProviderId, string> = {
  gemini: "Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic",
};

/**
 * Paste a provider key, load that account's own model list, and pick a model
 * from it — instead of writing model ids into the app by hand.
 */
export default function ProviderKeys() {
  const store = useStore();
  const keys = store.settings.providerKeys ?? {};

  const [catalogue, setCatalogue] = useState<Partial<Record<ProviderId, CatalogueModel[]>>>({});
  const [open, setOpen] = useState<ProviderId | null>(null);
  const [loading, setLoading] = useState<ProviderId | null>(null);
  const [errors, setErrors] = useState<Partial<Record<ProviderId, string>>>({});
  const [query, setQuery] = useState("");
  const [tier, setTier] = useState<"all" | "free" | "paid">("all");

  const added = useMemo(() => new Set(store.settings.customModels.map((m) => m.id)), [store.settings.customModels]);

  const load = async (provider: ProviderId) => {
    const key = (keys[provider] ?? "").trim();
    if (!key) return;
    setLoading(provider);
    setErrors((e) => ({ ...e, [provider]: undefined }));
    try {
      const res = await fetch("/api/catalogue", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, key }),
      });
      const data = (await res.json()) as
        | { ok: true; models: CatalogueModel[] }
        | { ok: false; error: string };
      if (!data.ok) {
        setErrors((e) => ({ ...e, [provider]: data.error }));
        return;
      }
      setCatalogue((c) => ({ ...c, [provider]: data.models }));
      setOpen(provider);
      setQuery("");
      setTier("all");
    } catch (err) {
      setErrors((e) => ({ ...e, [provider]: err instanceof Error ? err.message : "Could not load the models." }));
    } finally {
      setLoading(null);
    }
  };

  const useModel = (provider: ProviderId, m: CatalogueModel) => {
    const entry: CustomModelConfig = {
      id: m.id,
      label: m.label,
      provider: provider === "openai" ? "openai-compatible" : provider,
      role: "general",
      providerKey: provider,
      hint: `${PROVIDER_NAME[provider]} · ${m.tier === "free" ? "free tier" : "paid"}`,
      ...(provider === "openai" ? { endpointUrl: "https://api.openai.com/v1" } : {}),
    };
    store.addCustomModel(entry);
  };

  const list = open ? (catalogue[open] ?? []) : [];
  const shown = list.filter(
    (m) =>
      (tier === "all" || m.tier === tier) &&
      (!query.trim() ||
        m.id.toLowerCase().includes(query.trim().toLowerCase()) ||
        m.label.toLowerCase().includes(query.trim().toLowerCase())),
  );
  const freeCount = list.filter((m) => m.tier === "free").length;

  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
      <SectionTitle right={<span className="text-[10px] text-faint">load from the provider</span>}>
        Providers
      </SectionTitle>

      {PROVIDERS.map((provider) => {
        const key = keys[provider.id] ?? "";
        const error = errors[provider.id];
        const models = catalogue[provider.id];
        const isOpen = open === provider.id;
        return (
          <div key={provider.id} className="space-y-1.5">
            <div className="flex items-center gap-1.5">
              <input
                type="password"
                value={key}
                onChange={(e) =>
                  store.updateSettings({ providerKeys: { ...keys, [provider.id]: e.target.value } })
                }
                placeholder={`${provider.label} API key`}
                aria-label={`${provider.label} API key`}
                autoComplete="off"
                spellCheck={false}
                className={cx(inputClass, "min-w-0 flex-1 font-mono text-[11.5px]")}
              />
              <button
                type="button"
                onClick={() => void load(provider.id)}
                disabled={!key.trim() || loading === provider.id}
                className="shrink-0 rounded-lg border border-line bg-sunken px-2.5 py-1.5 text-[11.5px] text-muted transition-colors hover:border-linestrong hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
              >
                {loading === provider.id ? "Loading…" : models ? "Reload" : "Load models"}
              </button>
            </div>
            {error && (
              <p className="rounded-lg border border-danger/40 bg-danger/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-danger">
                {error}
              </p>
            )}
            {models && !error && (
              <button
                type="button"
                onClick={() => {
                  setOpen(isOpen ? null : provider.id);
                  setQuery("");
                  setTier("all");
                }}
                className="flex w-full items-center gap-2 rounded-lg px-1 py-1 text-left text-[11px] text-muted transition-colors hover:text-ink"
              >
                <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-faint">
                  {models.length} models · {freeCount} free
                </span>
                <span className="ml-auto text-[10.5px] text-accent-pale">{isOpen ? "Hide" : "Show list"}</span>
              </button>
            )}

            {isOpen && models && (
              <div className="space-y-1.5 rounded-lg border border-line bg-panel p-2">
                <div className="flex items-center gap-1.5">
                  <div className="relative min-w-0 flex-1">
                    <Search className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-faint" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Filter models"
                      aria-label={`Filter ${provider.label} models`}
                      className={cx(inputClass, "py-1.5 pl-7 text-[11.5px]")}
                    />
                  </div>
                  {(["all", "free", "paid"] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTier(t)}
                      className={cx(
                        "rounded-md border px-1.5 py-1 font-mono text-[9.5px] uppercase tracking-wider transition-colors",
                        tier === t
                          ? "border-accent/50 bg-accent/15 text-accent-pale"
                          : "border-line text-faint hover:text-ink",
                      )}
                    >
                      {t}
                    </button>
                  ))}
                </div>

                <div className="max-h-[220px] space-y-1 overflow-y-auto pr-0.5">
                  {shown.length === 0 && <p className="px-1 py-2 text-[11px] text-faint">No models match.</p>}
                  {shown.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => useModel(provider.id, m)}
                      className={cx(
                        "flex w-full items-start gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors",
                        added.has(m.id)
                          ? "border-accent/40 bg-accent/10"
                          : "border-line bg-surface hover:border-linestrong",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[11.5px] text-ink">{m.label}</span>
                          <span
                            className={cx(
                              "shrink-0 rounded border px-1 py-[0.5px] font-mono text-[8.5px] uppercase tracking-wider",
                              m.tier === "free"
                                ? "border-ok/40 text-ok"
                                : "border-line text-faint",
                            )}
                          >
                            {m.tier}
                          </span>
                        </span>
                        <span className="block truncate font-mono text-[9.5px] text-faint">{m.id}</span>
                        {m.hint ? <span className="block truncate text-[10px] text-faint/80">{m.hint}</span> : null}
                      </span>
                      {added.has(m.id) ? (
                        <Check className="mt-0.5 h-3 w-3 shrink-0 text-accent-soft" />
                      ) : (
                        <span className="mt-0.5 shrink-0 text-[10px] text-faint">Use</span>
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      })}

      <p className="text-[10.5px] leading-relaxed text-faint">
        The list comes from the provider for that key. Free/paid follows the provider&apos;s published pricing (Gemini&apos;s
        free tier covers Flash-class models; OpenAI and Anthropic have no free API tier) — check your account for limits.
      </p>
    </div>
  );
}
