"use client";

import React, { useEffect, useState } from "react";
import { TRANSLATE_LANGUAGES, getAllModels } from "@/lib/models";
import { useStore } from "@/lib/store";
import type { CustomModelConfig, McpTransport, ModelRole, RoleAssignments } from "@/lib/types";
import { cx } from "@/lib/utils";
import {
  Bolt,
  Check,
  Chevron,
  Cpu,
  Download,
  Layers,
  Link,
  Plus,
  Refresh,
  Settings as SettingsIcon,
  Sliders,
  Terminal,
  Trash,
  X,
} from "./Icons";
import { Field, SectionTitle, StatusDot, Toggle, inputClass } from "./ui";
import CodeTab from "./CodeTab";
import ProviderKeys from "./ProviderKeys";

export type PanelTab = "skills" | "connectors" | "harness" | "settings" | "memory" | "code";

const TABS: { id: PanelTab; label: string; icon: React.ReactNode }[] = [
  { id: "skills", label: "Skills", icon: <Bolt className="h-3.5 w-3.5" /> },
  { id: "connectors", label: "MCP", icon: <Terminal className="h-3.5 w-3.5" /> },
  { id: "harness", label: "Harness", icon: <Layers className="h-3.5 w-3.5" /> },
  { id: "settings", label: "Config", icon: <SettingsIcon className="h-3.5 w-3.5" /> },
];

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-line px-3 py-6 text-center text-[11.5px] leading-relaxed text-faint">
      {children}
    </p>
  );
}

/** Whether skills, servers and settings follow this person between devices. */
function SyncNote() {
  const store = useStore();
  if (store.syncError) {
    return (
      <p className="rounded-lg border border-danger/40 bg-danger/10 px-2 py-1.5 text-[10.5px] leading-relaxed text-danger">
        Not syncing: {store.syncError}
      </p>
    );
  }
  if (!store.synced) {
    return (
      <p className="text-[10.5px] leading-relaxed text-faint">
        Only on this device — verify your email address to carry these to your other devices.
      </p>
    );
  }
  return (
    <p className="text-[10.5px] leading-relaxed text-ok/80">
      Synced to your account — this follows you to every device you sign in on.
    </p>
  );
}

/**
 * The notebook, read-only in stage 1: what this chat has filed, and the lines
 * still waiting to be filed. Editing, forgetting and the main notebook come next.
 */
function MemoryTab() {
  const store = useStore();
  const chatId = store.activeChat?.id;

  useEffect(() => {
    void store.refreshMemory();
    // Only when the chat changes: filing refreshes it after every turn.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  const notes = store.memoryNotes;
  const drafts = store.memoryDrafts;

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle right={<span className="font-mono text-[10px] text-faint">{notes.length} notes</span>}>
          This chat
        </SectionTitle>
        <p className="mt-1 text-[11px] leading-relaxed text-faint">
          Anu jots a line when something is worth keeping, and files it into these notes after the
          reply. Facts you stated and facts it inferred are kept apart.
        </p>
      </div>

      {notes.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line px-3 py-5 text-center text-[11px] leading-relaxed text-faint">
          Nothing filed yet. A decision, a correction or something about your project gets noted here.
        </p>
      ) : (
        <div className="space-y-1.5">
          {notes.map((note) => (
            <div key={note.id} className="rounded-xl border border-line bg-surface p-2.5">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-ink">{note.title}</span>
                <span className="shrink-0 font-mono text-[9.5px] uppercase tracking-wider text-faint">
                  {note.facts.length} fact{note.facts.length === 1 ? "" : "s"}
                </span>
              </div>
              {note.summary ? (
                <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-faint">{note.summary}</p>
              ) : null}
              <ul className="mt-1.5 space-y-1">
                {note.facts.slice(0, 4).map((fact, index) => (
                  <li key={index} className="flex items-start gap-1.5 text-[11px] leading-relaxed">
                    <span
                      className={cx(
                        "mt-[5px] h-1.5 w-1.5 shrink-0 rounded-full",
                        fact.tag === "stated" ? "bg-accent-soft" : "bg-faint/60",
                      )}
                      title={fact.tag === "stated" ? "you said this" : "inferred"}
                    />
                    <span className="min-w-0 text-ink/85">{fact.text}</span>
                  </li>
                ))}
              </ul>
              {note.links.length ? (
                <p className="mt-1.5 text-[10px] text-faint">
                  links · {note.links.map((link) => link.to).join(", ")}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}

      <div className="border-t border-line pt-3">
        <SectionTitle right={<span className="font-mono text-[10px] text-faint">{drafts.length} pending</span>}>
          Waiting to be filed
        </SectionTitle>
        {drafts.length === 0 ? (
          <p className="mt-1 text-[11px] leading-relaxed text-faint">Nothing pending.</p>
        ) : (
          <ul className="mt-1.5 space-y-1">
            {drafts.map((draft) => (
              <li key={draft.id} className="rounded-lg border border-line bg-sunken px-2.5 py-1.5">
                <div className="flex items-center gap-2 text-[10px] text-faint">
                  <span className="truncate">{draft.topic}</span>
                  <span className="ml-auto shrink-0 font-mono uppercase tracking-wider">{draft.status}</span>
                </div>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-ink/85">{draft.text}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function SkillsTab() {
  const store = useStore();
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [rules, setRules] = useState("");
  const [preview, setPreview] = useState<Record<string, string>>({});
  const enabledCount = store.repoSkills.filter((skill) => store.enabledRepoSkills.includes(skill.slug)).length;

  const togglePreview = async (slug: string) => {
    if (preview[slug]) {
      setPreview((current) => {
        const next = { ...current };
        delete next[slug];
        return next;
      });
      return;
    }
    setPreview((current) => ({ ...current, [slug]: "Loading…" }));
    try {
      const res = await fetch(`/api/skills?slug=${encodeURIComponent(slug)}`);
      const data = (await res.json()) as { ok?: boolean; body?: string; error?: string };
      setPreview((current) => ({
        ...current,
        [slug]: data.ok ? data.body ?? "" : `Could not load this skill: ${data.error ?? "unknown error"}`,
      }));
    } catch {
      setPreview((current) => ({ ...current, [slug]: "Could not load this skill." }));
    }
  };

  return (
    <div className="space-y-5">
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">Workspace</h3>
          <span className="rounded-full border border-line px-1.5 py-[1px] font-mono text-[9.5px] text-muted">
            {enabledCount}/{store.repoSkills.length}
          </span>
          <button
            onClick={() => void store.refreshRepoSkills()}
            className="ml-auto rounded-md p-1 text-faint transition-colors hover:bg-hover hover:text-ink"
            title="Rescan skills folder"
            aria-label="Rescan skills folder"
          >
            <Refresh className="h-3.5 w-3.5" />
          </button>
        </div>

        <p className="text-[10.5px] leading-relaxed text-faint/90">
          Only the name and description reach the model — the body loads when it calls{" "}
          <code className="font-mono text-accent-pale">load_skill</code>.
        </p>

        {store.repoSkills.length === 0 ? (
          <div className="rounded-xl border border-dashed border-line px-3 py-4 text-center">
            <p className="text-[11px] leading-relaxed text-faint">No SKILL.md files found.</p>
            <p className="mt-1 font-mono text-[10px] text-faint/70">skills/&lt;name&gt;/SKILL.md</p>
          </div>
        ) : (
          <div className="space-y-2">
            {store.repoSkills.map((skill) => {
              const enabled = store.enabledRepoSkills.includes(skill.slug);
              const open = Boolean(preview[skill.slug]);
              return (
                <div
                  key={skill.slug}
                  className={cx(
                    "rounded-xl border transition-colors",
                    enabled ? "border-accent/35 bg-accent/[0.07]" : "border-line bg-surface hover:border-linestrong",
                  )}
                >
                  <div className="flex items-start gap-2 p-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cx(
                            "h-1.5 w-1.5 shrink-0 rounded-full",
                            enabled ? "bg-accent-soft" : "bg-faint/60",
                          )}
                        />
                        <span className="truncate font-mono text-[11.5px] text-ink">{skill.name}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-faint">{skill.description}</p>
                    </div>
                    <Toggle checked={enabled} onChange={() => store.toggleRepoSkill(skill.slug)} label={skill.name} />
                  </div>

                  <div className="flex items-center gap-1.5 border-t border-line/70 px-2.5 py-1.5">
                    {skill.files.slice(0, 2).map((file) => (
                      <span
                        key={file}
                        className="max-w-[130px] truncate rounded border border-line bg-sunken px-1.5 py-[1px] font-mono text-[9px] text-muted"
                      >
                        {file}
                      </span>
                    ))}
                    {skill.files.length > 2 ? (
                      <span className="font-mono text-[9px] text-faint">+{skill.files.length - 2}</span>
                    ) : null}
                    <button
                      onClick={() => void togglePreview(skill.slug)}
                      className="ml-auto rounded px-1.5 py-[2px] text-[10px] text-faint transition-colors hover:bg-hover hover:text-accent-pale"
                    >
                      {open ? "Hide" : "Preview"}
                    </button>
                  </div>

                  {open ? (
                    <pre className="max-h-[240px] overflow-auto border-t border-line/70 px-2.5 py-2 font-mono text-[10.5px] leading-relaxed whitespace-pre-wrap text-ink/75">
                      {preview[skill.slug]}
                    </pre>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="space-y-2.5 border-t border-line pt-4">
        <div className="flex items-center gap-2">
          <h3 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-faint">Inline</h3>
          <span className="rounded-full border border-line px-1.5 py-[1px] font-mono text-[9.5px] text-muted">
            {store.skills.filter((skill) => skill.enabled).length}/{store.skills.length}
          </span>
        </div>

        <p className="text-[10.5px] leading-relaxed text-faint/90">
          The name and the one line ride in the system prompt every turn — keep the line short. The rules
          are the full instructions and travel with it.
        </p>
        <SyncNote />

        {store.skills.length > 0 ? (
          <div className="space-y-1.5">
            {store.skills.map((skill) => (
              <div
                key={skill.id}
                className={cx(
                  "flex items-start gap-2 rounded-xl border p-2.5 transition-colors",
                  skill.enabled ? "border-accent/30 bg-accent/[0.06]" : "border-line bg-surface",
                )}
              >
                <div className="min-w-0 flex-1">
                  <input
                    value={skill.name}
                    onChange={(e) => store.updateSkill(skill.id, { name: e.target.value })}
                    placeholder="Rule name"
                    aria-label="Rule name"
                    className="w-full bg-transparent text-[12px] font-medium text-ink outline-none placeholder:text-faint/70"
                  />
                  <input
                    value={skill.description}
                    onChange={(e) => store.updateSkill(skill.id, { description: e.target.value })}
                    placeholder="One line — e.g. always answer with a table"
                    aria-label="One line"
                    className={cx(inputClass, "mt-1.5 text-[11px]")}
                  />
                  <details className="mt-1.5 rounded-lg border border-line bg-sunken px-2 py-1">
                    <summary className="cursor-pointer list-none font-mono text-[9px] uppercase tracking-[0.12em] text-faint/80">
                      rules · {skill.rules ? `${skill.rules.trim().split(/\s+/).length} words` : "none yet"}
                    </summary>
                    <textarea
                      value={skill.rules ?? ""}
                      onChange={(e) => store.updateSkill(skill.id, { rules: e.target.value })}
                      rows={4}
                      placeholder={"The full instructions — steps, what to do and not do, an example"}
                      aria-label="Rules"
                      className={cx(inputClass, "mt-1.5 resize-y font-mono text-[10.5px] leading-relaxed")}
                    />
                  </details>
                </div>
                <div className="flex shrink-0 items-center gap-0.5">
                  <button
                    onClick={() => store.removeSkill(skill.id)}
                    className="rounded p-1 text-faint hover:bg-danger/15 hover:text-danger"
                    aria-label={`Remove ${skill.name}`}
                  >
                    <Trash className="h-3 w-3" />
                  </button>
                  <Toggle checked={skill.enabled} onChange={() => store.toggleSkill(skill.id)} label={skill.name} />
                </div>
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-1.5 rounded-xl border border-line bg-sunken p-2.5">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Name — e.g. task scoping"
            className={inputClass}
          />
          <input
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="One line — e.g. restate the goal before any tool call"
            className={inputClass}
          />
          <textarea
            value={rules}
            onChange={(e) => setRules(e.target.value)}
            rows={4}
            placeholder={"Rules — the full instructions:\n1. Restate the goal in one sentence.\n2. Say what \"done\" looks like.\n3. Ask one question, or state the assumption."}
            className={cx(inputClass, "resize-y font-mono text-[10.5px] leading-relaxed")}
          />
          <button
            onClick={() => {
              store.addSkill(name, desc, rules);
              setName("");
              setDesc("");
              setRules("");
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 py-1.5 text-[11.5px] font-medium text-accent-pale transition-colors hover:bg-accent/25"
          >
            <Plus className="h-3 w-3" />
            Add
          </button>
        </div>
      </section>
    </div>
  );
}

function ConnectorsTab() {
  const store = useStore();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [transport, setTransport] = useState<McpTransport>("stdio");
  const [config, setConfig] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [instructions, setInstructions] = useState("");
  // Which server's instruction box is open, and what is typed in it.
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");

  const PRESETS = [
    { label: "filesystem", transport: "stdio" as McpTransport, target: "npx -y @modelcontextprotocol/server-filesystem ." },
    { label: "memory", transport: "stdio" as McpTransport, target: "npx -y @modelcontextprotocol/server-memory" },
    { label: "thinking", transport: "stdio" as McpTransport, target: "npx -y @modelcontextprotocol/server-sequential-thinking" },
    { label: "http url", transport: "http" as McpTransport, target: "https://example.com/mcp" },
    {
      label: "tavily",
      transport: "http" as McpTransport,
      target: "https://mcp.tavily.com/mcp/?tavilyApiKey=tvly-YOUR_KEY",
    },
  ];

  const importConfig = async () => {
    setBusy(true);
    const result = await store.importServers(config);
    setBusy(false);
    setFeedback(result.error ?? `Imported ${result.added} server${result.added === 1 ? "" : "s"} — checking tools…`);
    if (!result.error) {
      setConfig("");
      for (const id of result.ids) void store.refreshServer(id);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle
          right={
            <span className="font-mono text-[10px] text-faint">
              {store.servers.filter((s) => s.enabled).length} live
            </span>
          }
        >
          MCP servers
        </SectionTitle>
        <p className="mt-1 text-[11px] leading-relaxed text-faint">
          Connected servers expose their tools to the model for the current chat. Nothing is connected by default.
        </p>
        <div className="mt-1.5">
          <SyncNote />
        </div>
      </div>

      {store.servers.length === 0 ? (
        <Empty>No servers yet. Paste a config below or add one by hand.</Empty>
      ) : (
        <div className="space-y-1.5">
          {store.servers.map((server) => (
            <div key={server.id} className="rounded-xl border border-line bg-surface p-2.5">
              <div className="flex items-start gap-2">
                <div className="mt-1">
                  <StatusDot status={server.enabled ? server.status : "disconnected"} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate font-mono text-[12px] text-ink">{server.name}</span>
                    <span className="rounded border border-line bg-sunken px-1 font-mono text-[8.5px] uppercase tracking-wider text-muted">
                      {server.transport}
                    </span>
                    {server.tools?.length ? (
                      <span className="ml-auto shrink-0 font-mono text-[9.5px] text-faint">
                        {server.tools.length} tools
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 truncate font-mono text-[10px] text-faint" title={server.target}>
                    {server.target}
                  </p>
                  {server.error ? (
                    <p className="mt-1 break-words text-[10.5px] leading-relaxed text-danger">{server.error}</p>
                  ) : null}
                  {noteFor === server.id ? (
                    <div className="mt-1.5">
                      <textarea
                        autoFocus
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        onBlur={() => {
                          store.updateServer(server.id, { instructions: noteDraft.trim() || undefined });
                          setNoteFor(null);
                        }}
                        rows={3}
                        placeholder="When and how should the model use this server? e.g. always add the city name to news queries"
                        className={cx(inputClass, "resize-none text-[10.5px] leading-relaxed")}
                      />
                      <p className="mt-1 text-[9.5px] text-faint">Saved when you click away.</p>
                    </div>
                  ) : server.instructions ? (
                    <button
                      onClick={() => {
                        setNoteFor(server.id);
                        setNoteDraft(server.instructions ?? "");
                      }}
                      className="mt-1.5 block w-full rounded-lg border border-line bg-sunken px-2 py-1 text-left text-[10.5px] leading-relaxed text-muted transition-colors hover:border-accent/40 hover:text-ink"
                      title="Edit the instructions for this server"
                    >
                      <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint/80">notes · </span>
                      {server.instructions}
                    </button>
                  ) : null}
                  {server.tools?.length ? (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {server.tools.slice(0, 8).map((tool) => (
                        <span
                          key={tool}
                          className="rounded border border-line bg-sunken px-1.5 py-[1px] font-mono text-[9.5px] text-muted"
                        >
                          {tool}
                        </span>
                      ))}
                      {server.tools.length > 8 ? (
                        <span className="font-mono text-[9.5px] text-faint">+{server.tools.length - 8}</span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    onClick={() => void store.refreshServer(server.id)}
                    className="rounded p-1 text-faint transition-colors hover:bg-hover hover:text-ink"
                    aria-label={`Check ${server.name}`}
                    title="Check connection and list tools"
                  >
                    <Refresh className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => {
                      setNoteFor(noteFor === server.id ? null : server.id);
                      setNoteDraft(server.instructions ?? "");
                    }}
                    className={cx(
                      "rounded p-1 transition-colors hover:bg-hover hover:text-ink",
                      server.instructions ? "text-accent-pale" : "text-faint",
                    )}
                    aria-label={`Instructions for ${server.name}`}
                    title="Instructions for the model when it uses this server"
                  >
                    <Sliders className="h-3 w-3" />
                  </button>
                  <button
                    onClick={() => store.removeServer(server.id)}
                    className="rounded p-1 text-faint hover:bg-danger/15 hover:text-danger"
                    aria-label={`Remove ${server.name}`}
                  >
                    <Trash className="h-3 w-3" />
                  </button>
                  <Toggle checked={server.enabled} onChange={() => store.toggleServer(server.id)} label={server.name} />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="rounded-xl border border-line bg-sunken p-2.5">
        <SectionTitle right={<span className="font-mono text-[9px] uppercase tracking-wider text-faint">fastest</span>}>
          Paste a config
        </SectionTitle>
        <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
          Accepts the same shape Claude Desktop uses:{" "}
          <code className="font-mono text-accent-pale">{'{"mcpServers":{…}}'}</code> with either{" "}
          <code className="font-mono text-accent-pale">command</code> or{" "}
          <code className="font-mono text-accent-pale">url</code>. An optional{" "}
          <code className="font-mono text-accent-pale">instructions</code> string is passed to the model
          with that server.
        </p>
        <textarea
          value={config}
          onChange={(e) => setConfig(e.target.value)}
          rows={4}
          spellCheck={false}
          placeholder={'{\n  "mcpServers": {\n    "filesystem": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]\n    }\n  }\n}'}
          className={cx(inputClass, "mt-1.5 resize-none font-mono text-[10.5px] leading-relaxed")}
        />
        <button
          onClick={() => void importConfig()}
          disabled={!config.trim() || busy}
          className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 py-1.5 text-[11.5px] font-medium text-accent-pale transition-colors hover:bg-accent/25 disabled:opacity-40"
        >
          <Link className="h-3 w-3" />
          {busy ? "Importing…" : "Import servers"}
        </button>
        {feedback ? <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">{feedback}</p> : null}
      </div>

      <div className="rounded-xl border border-line bg-sunken p-2.5">
        <SectionTitle>Add by hand</SectionTitle>
        <div className="mt-1.5 flex flex-wrap gap-1">
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              onClick={() => {
                setTransport(preset.transport);
                setTarget(preset.target);
                setName(preset.label);
              }}
              className="rounded-full border border-line px-2 py-[3px] text-[10px] text-muted transition-colors hover:border-accent/40 hover:text-accent-pale"
            >
              {preset.label}
            </button>
          ))}
        </div>
        <div className="mt-2 space-y-1.5">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Server name" className={inputClass} />
          <div className="flex gap-1.5">
            <select
              value={transport}
              onChange={(e) => setTransport(e.target.value as McpTransport)}
              className={cx(inputClass, "w-[92px] shrink-0")}
            >
              <option value="stdio">stdio</option>
              <option value="http">http</option>
              <option value="sse">sse</option>
            </select>
            <input
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={transport === "stdio" ? "npx -y @scope/server" : "https://host/mcp"}
              className={inputClass}
            />
          </div>
          <textarea
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            rows={2}
            placeholder="Instructions for the model (optional) — when to use this server, what to ask it for"
            className={cx(inputClass, "resize-none text-[10.5px] leading-relaxed")}
          />
          <button
            onClick={() => {
              store.addServer({ name, transport, target, instructions: instructions.trim() || undefined });
              setName("");
              setTarget("");
              setInstructions("");
            }}
            className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 py-1.5 text-[11.5px] font-medium text-accent-pale transition-colors hover:bg-accent/25"
          >
            <Plus className="h-3 w-3" />
            Connect
          </button>
        </div>
      </div>
    </div>
  );
}

/** The four stages a turn passes through, and the role each one reads. */
const STAGES: { role: keyof RoleAssignments; step: string; name: string; when: string; what: string }[] = [
  {
    role: "router",
    step: "01",
    name: "Triage",
    when: "always",
    what: "Reads the turn and picks a category, a complexity and the model that should answer. Cheapest step in the pipeline.",
  },
  {
    role: "context",
    step: "02",
    name: "Context",
    when: "when needed",
    what: "Compresses long chats and big attachments into a brief, so the planner never re-reads everything.",
  },
  {
    role: "planner",
    step: "03",
    name: "Planner",
    when: "always",
    what: "Writes the answer, or a plan plus a dispatch to subagents for work that splits cleanly.",
  },
  {
    role: "subagentFast",
    step: "04",
    name: "Subagents",
    when: "on demand",
    what: "Parallel workers for extraction, unit tests, docstrings and JSON shaping. Four rosters, one per kind of job.",
  },
];

/** The four workers `dispatch_subagents` can actually ask for. */
const ROSTER: { role: keyof RoleAssignments; key: string; what: string }[] = [
  { role: "subagentFast", key: "fast", what: "Bulk, small edits and mechanical rewrites" },
  { role: "subagentQuality", key: "quality", what: "Anything where wording matters more than speed" },
  { role: "context", key: "extract", what: "Pull fields out of a long document into JSON" },
  { role: "specialist", key: "selective", what: "Needs domain reasoning before it writes" },
];

/**
 * The harness is the pipeline, not a bridge: four stages, the models bound to
 * them, the subagent rosters, and the limits a turn runs under. This window is
 * the only place that writes the role assignments; Models & config reports them.
 */
function HarnessTab() {
  const store = useStore();
  const h = store.harness;
  const orch = store.settings.orchestration;
  const [reveal, setReveal] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const allModels = getAllModels(store.settings.customModels).filter(
    (m) => m.id !== "auto" && m.modality !== "embedding",
  );

  const setRole = (role: keyof RoleAssignments, modelId: string) =>
    store.updateOrchestration({ roles: { ...orch.roles, [role]: modelId } });

  const roleSelect = (role: keyof RoleAssignments, label: string) => (
    <select
      value={orch.roles[role]}
      onChange={(e) => setRole(role, e.target.value)}
      aria-label={label}
      className={cx(inputClass, "w-auto max-w-[210px] shrink-0 py-1 text-[10.5px]")}
    >
      {allModels.map((m) => (
        <option key={m.id} value={m.id} className="bg-panel">
          {m.label}
        </option>
      ))}
    </select>
  );

  const lastRouted = [...(store.activeChat?.messages ?? [])].reverse().find((m) => m.routing);

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle right={<StatusDot status={h.enabled ? h.status : "disconnected"} />}>
          Pipeline
        </SectionTitle>
        <p className="mt-1 text-[11px] leading-relaxed text-faint">
          Every turn runs these four stages in order. The model beside each one is the role it reads.
        </p>
      </div>

      <div className="space-y-1.5">
        {STAGES.map((stage) => (
          <div key={stage.step} className="rounded-xl border border-line bg-surface px-3 py-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[10px] tracking-[0.1em] text-faint/70">{stage.step}</span>
              <span className="text-[12.5px] font-semibold text-ink">{stage.name}</span>
              <span className="rounded border border-line px-1 py-[1px] font-mono text-[8.5px] uppercase tracking-wider text-faint">
                {stage.when}
              </span>
              <span className="ml-auto">{roleSelect(stage.role, `Model for ${stage.name}`)}</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-faint">{stage.what}</p>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] text-ink">Subagents enabled</span>
          <Toggle
            checked={orch.enableSubagents}
            onChange={(v) => store.updateOrchestration({ enableSubagents: v })}
            label="Subagents"
          />
        </div>
        <p className="mt-1 text-[10.5px] leading-relaxed text-faint">
          Off means the planner answers alone and never calls{" "}
          <code className="font-mono text-accent-pale">dispatch_subagents</code>.
        </p>
        <div className="mt-3 space-y-1.5">
          {ROSTER.map((worker) => (
            <div key={worker.key} className="flex items-center gap-2 rounded-lg border border-line bg-sunken px-2.5 py-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent-soft" />
              <span className="w-[62px] shrink-0 font-mono text-[10.5px] uppercase tracking-[0.08em] text-muted">
                {worker.key}
              </span>
              <span className="min-w-0 flex-1 truncate text-[11px] text-faint">{worker.what}</span>
              {roleSelect(worker.role, `Model for the ${worker.key} worker`)}
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-xl border border-line bg-surface p-3">
          <Field label="Steps per turn" hint={`${h.maxSteps}`}>
            <input
              type="range"
              min={1}
              max={40}
              value={h.maxSteps}
              onChange={(e) => store.updateHarness({ maxSteps: Number(e.target.value) })}
              className="w-full"
            />
          </Field>
          <p className="mt-1 text-[10px] leading-relaxed text-faint">
            Tool steps before it must answer with what it has.
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface p-3">
          <div className="flex items-center justify-between">
            <span className="text-[12px] text-ink">Ask before each tool call</span>
            <Toggle
              checked={!h.autoApprove}
              onChange={(v) => store.updateHarness({ autoApprove: !v })}
              label="Ask before each tool call"
            />
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-faint">
            The turn pauses on the tool card with Allow / Deny. Skill tools never pause — they only read
            this repo.
          </p>
        </div>
      </div>

      <div className="rounded-xl border border-line bg-sunken p-3">
        <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint/80">
          what the last turn looked like
        </div>
        {lastRouted?.routing ? (
          <p className="mt-1.5 font-mono text-[10.5px] leading-relaxed text-accent-pale/85">
            {lastRouted.routing.steps?.length
              ? lastRouted.routing.steps.join(" → ")
              : `direct model (${lastRouted.routing.selectedModel})`}
            <br />
            {lastRouted.routing.category} · {lastRouted.routing.complexity} ·{" "}
            {lastRouted.toolCalls?.length ?? 0} tool call{(lastRouted.toolCalls?.length ?? 0) === 1 ? "" : "s"}
          </p>
        ) : (
          <p className="mt-1.5 text-[10.5px] leading-relaxed text-faint">
            Send a message and its route shows up here.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-line bg-sunken px-3 py-2">
        <button
          onClick={() => setAdvancedOpen((open) => !open)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center gap-2 text-left font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint/80"
        >
          advanced · bridge endpoint &amp; token
          <Chevron className={cx("ml-auto h-3 w-3 transition-transform", advancedOpen && "rotate-180")} />
        </button>
        {advancedOpen ? (
          <div className="mt-2 space-y-2">
            <Field label="Endpoint">
              <input
                value={h.endpoint}
                onChange={(e) => store.updateHarness({ endpoint: e.target.value })}
                className={cx(inputClass, "font-mono text-[11.5px]")}
                placeholder="http://localhost:8787/harness"
              />
            </Field>
            <Field label="Bearer token" hint="stored locally">
              <div className="flex gap-1.5">
                <input
                  type={reveal ? "text" : "password"}
                  value={h.apiKey}
                  onChange={(e) => store.updateHarness({ apiKey: e.target.value })}
                  className={cx(inputClass, "font-mono text-[11.5px]")}
                  placeholder="hrn_…"
                />
                <button
                  onClick={() => setReveal((r) => !r)}
                  className="shrink-0 rounded-lg border border-line px-2 text-[10.5px] text-muted transition-colors hover:text-ink"
                >
                  {reveal ? "Hide" : "Show"}
                </button>
              </div>
            </Field>
            <p className="text-[10px] leading-relaxed text-faint/80">
              Kept for a future external bridge — nothing in this build reads it.
            </p>
            <button
              onClick={store.testHarness}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-line py-1.5 text-[11px] text-muted transition-colors hover:text-ink"
            >
              {h.status === "connected" ? <Check className="h-3.5 w-3.5" /> : <Refresh className="h-3.5 w-3.5" />}
              {h.status === "connecting" ? "Checking…" : "Check endpoint"}
            </button>
          </div>
        ) : null}
      </div>

      <div className="flex items-center justify-between rounded-xl border border-line bg-surface px-3 py-2">
        <span className="text-[12px] text-ink">Agent mode</span>
        <Toggle
          checked={h.agentMode}
          onChange={(v) => store.updateHarness({ agentMode: v })}
          label="Agent mode"
        />
      </div>
    </div>
  );
}

const ROLE_LABELS: { key: keyof RoleAssignments; label: string; hint: string }[] = [
  { key: "router", label: "Step 1 · Router", hint: "triage & tool routing" },
  { key: "context", label: "Step 2 · Context", hint: "large files & JSON" },
  { key: "planner", label: "Step 3 · Planner", hint: "STEM & architecture" },
  { key: "heavy", label: "Step 3 · Heavy Fallback", hint: "medium-heavy synthesis" },
  { key: "longHorizon", label: "Step 3 · Long Horizon", hint: "deep coding agent" },
  { key: "casualChat", label: "Direct Chat", hint: "conversational turns" },
  { key: "subagentFast", label: "Step 4 · Fast Subagent", hint: "tests, lint, quick loops" },
  { key: "subagentQuality", label: "Step 4 · Quality Subagent", hint: "code sub-edits & docs" },
  { key: "specialist", label: "Selective Specialist", hint: "targeted non-chat tasks" },
];

function SettingsTab() {
  const store = useStore();
  const [exported, setExported] = useState(false);
  const [rolesOpen, setRolesOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);

  const [cId, setCId] = useState("");
  const [cLabel, setCLabel] = useState("");
  const [cProvider, setCProvider] = useState<"gemini" | "openai-compatible">("gemini");
  const [cRole, setCRole] = useState<ModelRole>("general");
  const [cEndpoint, setCEndpoint] = useState("");
  const [cToken, setCToken] = useState("");

  const allModels = getAllModels(store.settings.customModels);
  const active = allModels.find((m) => m.id === store.settings.model) ?? allModels[1] ?? allModels[0];
  const chat = store.activeChat;
  const orch = store.settings.orchestration;

  const exportCurrentChat = () => {
    if (!chat) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      model: store.settings.model,
      chat: {
        id: chat.id,
        title: chat.title,
        createdAt: chat.createdAt,
        updatedAt: chat.updatedAt,
        messages: chat.messages.map((m) => ({
          id: m.id,
          role: m.role,
          content: m.content,
          ...(m.model ? { model: m.model } : {}),
          ...(m.routing ? { routing: m.routing } : {}),
          ...(m.thinking ? { thinking: m.thinking } : {}),
          ...(m.attachments?.length ? { attachments: m.attachments } : {}),
          ...(m.toolCalls?.length ? { toolCalls: m.toolCalls } : {}),
          ...(m.notices?.length ? { notices: m.notices } : {}),
          createdAt: m.createdAt,
          ...(m.error ? { error: m.error } : {}),
        })),
      },
    };

    const safeSlug =
      chat.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .slice(0, 48) || chat.id.slice(0, 8);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const filename = `anu-${safeSlug}-${dateStamp}.json`;

    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);

    setExported(true);
    setTimeout(() => setExported(false), 2000);
  };

  const handleAddCustom = () => {
    if (!cId.trim()) return;
    if (cProvider === "openai-compatible" && !cEndpoint.trim()) return;
    const entry: CustomModelConfig = {
      id: cId.trim(),
      label: cLabel.trim() || cId.trim(),
      provider: cProvider,
      role: cRole,
      ...(cProvider === "openai-compatible"
        ? { endpointUrl: cEndpoint.trim(), ...(cToken.trim() ? { customToken: cToken.trim() } : {}) }
        : {}),
    };
    store.addCustomModel(entry);
    setCId("");
    setCLabel("");
    setCEndpoint("");
    setCToken("");
    setCustomOpen(false);
  };

  return (
    <div className="space-y-4">
      <div>
        <SectionTitle
          right={<span className="font-mono text-[9.5px] text-faint">{allModels.length} models</span>}
        >
          Model
        </SectionTitle>
        <div className="mt-1.5 max-h-[250px] space-y-1.5 overflow-y-auto pr-0.5">
          {allModels.map((m) => {
            const isCustom = store.settings.customModels.some((cm) => cm.id === m.id);
            return (
              <div
                key={m.id}
                className={cx(
                  "flex items-center gap-1.5 rounded-lg border px-2.5 py-2 transition-colors",
                  m.id === store.settings.model
                    ? "border-accent/40 bg-accent/10"
                    : "border-line bg-surface hover:border-linestrong",
                )}
              >
                <button
                  type="button"
                  onClick={() =>
                    store.updateSettings({
                      model: m.id,
                      autoRoute: m.id === "auto" ? true : store.settings.autoRoute,
                    })
                  }
                  className="min-w-0 flex-1 text-left"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-[12px] text-ink">{m.label}</span>
                    {m.badge && (
                      <span className="shrink-0 rounded border border-line bg-sunken px-1 py-[0.5px] font-mono text-[8.5px] uppercase tracking-wider text-accent-pale">
                        {m.badge}
                      </span>
                    )}
                  </span>
                  <span className="block truncate font-mono text-[9.5px] text-faint">{m.id}</span>
                </button>
                {isCustom && (
                  <button
                    type="button"
                    onClick={() => store.removeCustomModel(m.id)}
                    className="rounded p-1 text-faint hover:bg-danger/15 hover:text-danger"
                    aria-label={`Remove ${m.label}`}
                  >
                    <Trash className="h-3 w-3" />
                  </button>
                )}
                {m.id === store.settings.model && <Check className="h-3.5 w-3.5 shrink-0 text-accent-soft" />}
              </div>
            );
          })}
        </div>
      </div>

      <ProviderKeys />

      <div className="space-y-2.5 rounded-xl border border-line bg-surface p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-accent-soft" />
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-faint">Orchestration</span>
          </div>
          <span className="rounded border border-line bg-sunken px-1.5 py-[1px] font-mono text-[9px] text-muted">
            4-step
          </span>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-[12px] text-ink">Smart auto-route</span>
              <span className="block text-[10px] text-faint">Triage every prompt via Decisions 1</span>
            </div>
            <Toggle
              checked={store.settings.autoRoute}
              onChange={(v) => store.updateSettings({ autoRoute: v })}
              label="Smart auto-route"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-[12px] text-ink">Focus on first prompt</span>
              <span className="block text-[10px] text-faint">Anchor domain (e.g. chemistry doubts)</span>
            </div>
            <Toggle
              checked={orch.enableFirstPromptFocus}
              onChange={(v) => store.updateOrchestration({ enableFirstPromptFocus: v })}
              label="Focus on first prompt"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-[12px] text-ink">Step 2 context compression</span>
              <span className="block text-[10px] text-faint">Digest big files with 3.5 Flash Lite</span>
            </div>
            <Toggle
              checked={orch.enableContextCompression}
              onChange={(v) => store.updateOrchestration({ enableContextCompression: v })}
              label="Context compression"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <span className="block text-[12px] text-ink">Step 4 parallel subagents</span>
              <span className="block text-[10px] text-faint">Delegate grunt work to Gemma 4 26B/31B</span>
            </div>
            <Toggle
              checked={orch.enableSubagents}
              onChange={(v) => store.updateOrchestration({ enableSubagents: v })}
              label="Parallel subagents"
            />
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-line/70 pt-2 text-[10.5px]">
          <span className="text-faint">Live Translate target</span>
          <select
            value={orch.translateTargetLanguage}
            onChange={(e) => store.updateOrchestration({ translateTargetLanguage: e.target.value })}
            className="rounded border border-line bg-field px-2 py-0.5 text-[11px] text-ink outline-none"
          >
            {TRANSLATE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="bg-panel">
                {l.label} ({l.code})
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between border-t border-line/70 pt-2 text-[10.5px]">
          <span className="text-faint">Memory ({orch.roles.memory})</span>
          <span className="rounded border border-line bg-sunken px-1.5 py-[1px] font-mono text-[9.5px] text-ok/80">
            standby · ready
          </span>
        </div>

        <button
          type="button"
          onClick={() => setRolesOpen((v) => !v)}
          className="flex w-full items-center justify-between rounded-lg border border-line bg-sunken px-2.5 py-1.5 text-[11px] text-muted transition-colors hover:border-accent/40 hover:text-ink"
        >
          <span className="inline-flex items-center gap-1.5">
            <Sliders className="h-3 w-3 text-accent-soft" />
            Role models
          </span>
          <span className="font-mono text-[9.5px] text-faint">{rolesOpen ? "hide" : "show"}</span>
        </button>

        {rolesOpen && (
          <div className="space-y-2 border-t border-line/70 pt-2">
            <p className="text-[10px] leading-relaxed text-faint">
              Read-only here — the Agents window owns these bindings.
            </p>
            {ROLE_LABELS.map((item) => (
              <div key={item.key} className="space-y-1">
                <span className="flex items-center justify-between text-[10.5px]">
                  <span className="text-ink/85">{item.label}</span>
                  <span className="text-[9.5px] text-faint">{item.hint}</span>
                </span>
                <p className="rounded-lg border border-line bg-sunken px-2.5 py-1 font-mono text-[10.5px] text-accent-pale">
                  {orch.roles[item.key]}
                </p>
              </div>
            ))}
          </div>
        )}

      </div>

      <div className="space-y-2 rounded-xl border border-line bg-sunken p-2.5">
        <div className="flex items-center justify-between">
          <SectionTitle>Custom Model / API</SectionTitle>
          <button
            type="button"
            onClick={() => setCustomOpen((v) => !v)}
            className="rounded px-1.5 py-0.5 text-[10.5px] text-accent-soft hover:bg-hover"
          >
            {customOpen ? "Cancel" : "+ Add model"}
          </button>
        </div>
        <p className="text-[10.5px] leading-relaxed text-faint">
          Register custom model IDs or OpenAI-compatible HTTP endpoints (Ollama, vLLM, OpenRouter) to experiment with.
        </p>

        {customOpen && (
          <div className="space-y-1.5 pt-1">
            <select
              value={cProvider}
              onChange={(e) => setCProvider(e.target.value as "gemini" | "openai-compatible")}
              className={inputClass}
            >
              <option value="gemini" className="bg-panel">Server Gemini / Gemma model ID</option>
              <option value="openai-compatible" className="bg-panel">Custom OpenAI-compatible HTTP endpoint</option>
            </select>
            <input
              value={cId}
              onChange={(e) => setCId(e.target.value)}
              placeholder={cProvider === "gemini" ? "Model ID (e.g. gemma-4-31b-it)" : "Model ID (e.g. qwen2.5-coder:32b)"}
              className={inputClass}
            />
            <input
              value={cLabel}
              onChange={(e) => setCLabel(e.target.value)}
              placeholder="Display label (optional)"
              className={inputClass}
            />
            <select
              value={cRole}
              onChange={(e) => setCRole(e.target.value as ModelRole)}
              className={inputClass}
            >
              <option value="general" className="bg-panel">Role: General</option>
              <option value="planner" className="bg-panel">Role: Planner</option>
              <option value="subagent_quality" className="bg-panel">Role: Subagent / Chat</option>
              <option value="context" className="bg-panel">Role: Context / JSON</option>
              <option value="specialist" className="bg-panel">Role: Specialist</option>
            </select>
            {cProvider === "openai-compatible" && (
              <>
                <input
                  value={cEndpoint}
                  onChange={(e) => setCEndpoint(e.target.value)}
                  placeholder="Base URL (e.g. http://localhost:11434/v1)"
                  className={cx(inputClass, "font-mono text-[11px]")}
                />
                <input
                  type="password"
                  value={cToken}
                  onChange={(e) => setCToken(e.target.value)}
                  placeholder="Optional custom endpoint token"
                  className={cx(inputClass, "font-mono text-[11px]")}
                />
              </>
            )}
            <button
              type="button"
              onClick={handleAddCustom}
              disabled={!cId.trim() || (cProvider === "openai-compatible" && !cEndpoint.trim())}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 py-1.5 text-[11.5px] font-medium text-accent-pale transition-colors hover:bg-accent/25 disabled:opacity-40"
            >
              <Plus className="h-3 w-3" />
              Save custom model
            </button>
          </div>
        )}
      </div>

      <Field
        label="Temperature"
        hint={active.noTemperature ? "auto (Gemini 4)" : store.settings.temperature.toFixed(1)}
      >
        <input
          type="range"
          min={0}
          max={2}
          step={0.1}
          value={store.settings.temperature}
          onChange={(e) => store.updateSettings({ temperature: Number(e.target.value) })}
          className="w-full"
        />
      </Field>

      <Field label="System prompt">
        <textarea
          value={store.settings.systemPrompt}
          onChange={(e) => store.updateSettings({ systemPrompt: e.target.value })}
          rows={4}
          className={cx(inputClass, "resize-none leading-relaxed")}
        />
      </Field>

      <div className="rounded-xl border border-line bg-sunken p-2.5">
        <SectionTitle>Connection</SectionTitle>
        <div className="mt-2 space-y-1.5 font-mono text-[10.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-faint">model</span>
            <span className="truncate text-accent-pale">{active.id}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-faint">routing</span>
            <span className="text-muted">
              {store.settings.autoRoute || active.id === "auto" ? "4-step smart" : "direct"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-faint">routes</span>
            <span className="text-muted">/api/chat · /api/live</span>
          </div>
        </div>
        <p className="mt-2 text-[10.5px] leading-relaxed text-faint">
          The Gemini key is read server-side from <code className="font-mono text-accent-pale">GEMINI_API_KEY</code> and
          never reaches the browser.
        </p>
      </div>

      <div className="space-y-2">
        <button
          type="button"
          onClick={exportCurrentChat}
          disabled={!chat}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-accent/40 bg-accent/15 py-2 text-[11.5px] font-medium text-accent-pale transition-colors hover:bg-accent/25 disabled:cursor-not-allowed disabled:opacity-40"
          title={chat ? `Export "${chat.title}" as JSON` : "Open or start a chat to export"}
        >
          {exported ? <Check className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
          {exported ? "Exported JSON" : chat ? `Export current chat (${chat.messages.length})` : "Export current chat"}
        </button>

        <button
          onClick={store.clearAll}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-danger/30 bg-danger/10 py-2 text-[11.5px] font-medium text-danger transition-colors hover:bg-danger/15"
        >
          <X className="h-3.5 w-3.5" />
          Clear all chats
        </button>
      </div>

      <p className="pb-2 text-center font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint/60">
        anu · mit licensed
      </p>
    </div>
  );
}

/**
 * Just the contents of one tab, so the same panels can be rendered inside the
 * left navigation column instead of a separate right-hand drawer.
 */
export function PanelBody({ tab }: { tab: PanelTab }) {
  return (
    <>
      {tab === "memory" && <MemoryTab />}
      {tab === "skills" && <SkillsTab />}
      {tab === "connectors" && <ConnectorsTab />}
      {tab === "harness" && <HarnessTab />}
      {tab === "settings" && <SettingsTab />}
      {tab === "code" && <CodeTab />}
    </>
  );
}

export default function RightPanel({
  tab,
  onTabChange,
  onClose,
}: {
  tab: PanelTab;
  onTabChange: (t: PanelTab) => void;
  onClose: () => void;
}) {
  return (
    <aside className="flex h-full w-[min(92vw,320px)] shrink-0 flex-col border-l border-line bg-soft/95 backdrop-blur xl:w-[320px] xl:bg-soft/70">
      <div className="flex items-center gap-1 border-b border-line px-2 py-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => onTabChange(t.id)}
            className={cx(
              "flex flex-1 items-center justify-center gap-1.5 rounded-lg px-1.5 py-1.5 text-[11px] font-medium transition-colors",
              tab === t.id ? "bg-accent/15 text-accent-pale" : "text-muted hover:bg-hover hover:text-ink",
            )}
          >
            {t.icon}
            <span className="hidden sm:inline">{t.label}</span>
          </button>
        ))}
        <button
          onClick={onClose}
          className="ml-0.5 rounded-lg p-1.5 text-faint transition-colors hover:bg-hover hover:text-ink xl:hidden"
          aria-label="Close panel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        <PanelBody tab={tab} />
      </div>
    </aside>
  );
}
