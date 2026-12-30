"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/lib/utils";
import { Play, Refresh } from "./Icons";
import { SectionTitle, inputClass } from "./ui";

interface Runtime {
  language: string;
  version: string;
  aliases: string[];
}

interface Stage {
  stdout: string;
  stderr: string;
  output: string;
  code: number | null;
  signal: string | null;
}

interface RunResult {
  language: string;
  version: string;
  compile: Stage | null;
  run: Stage;
  ms: number;
}

interface SandboxInfo {
  configured: boolean;
  memoryMb?: number;
  runtimes: Runtime[];
  error?: string;
}

const STORAGE_KEY = "anu.sandbox.v1";

/** A hello-world per language, so the panel is usable before anything is typed. */
const EXAMPLES: Record<string, string> = {
  python: 'print("Hello from the sandbox")',
  javascript: 'console.log("Hello from the sandbox");',
  typescript: 'const answer: number = 6 * 7;\nconsole.log(`answer: ${answer}`);',
  rust: 'fn main() {\n    println!("Hello from the sandbox");\n}',
  "c++": '#include <iostream>\n\nint main() {\n    std::cout << "Hello from the sandbox\\n";\n}',
  c: '#include <stdio.h>\n\nint main(void) {\n    printf("Hello from the sandbox\\n");\n    return 0;\n}',
  go: 'package main\n\nimport "fmt"\n\nfunc main() {\n    fmt.Println("Hello from the sandbox")\n}',
  java: 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello from the sandbox");\n    }\n}',
};

/** The first line of output, for the one-line summary under the editor. */
function firstLine(text: string): string {
  const line = text.split("\n").find((l) => l.trim().length > 0);
  return line ? line.trim().slice(0, 90) : "";
}

function StageBlock({ label, text, tone }: { label: string; text: string; tone?: "danger" }) {
  if (!text.trim()) return null;
  return (
    <div>
      <div className="mb-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-faint/80">{label}</div>
      <pre
        className={cx(
          "max-h-[260px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-line bg-field p-2.5 font-mono text-[11.5px] leading-relaxed",
          tone === "danger" ? "text-danger" : "text-ink/85",
        )}
      >
        {text}
      </pre>
    </div>
  );
}

/**
 * Code editor + sandbox: write a snippet, run it in the Piston instance the
 * server points at (PISTON_URL), read stdout/stderr and the exit code.
 */
export default function CodeTab() {
  const [info, setInfo] = useState<SandboxInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [language, setLanguage] = useState("");
  const [version, setVersion] = useState("");
  const [code, setCode] = useState("");
  const [stdin, setStdin] = useState("");
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const editorRef = useRef<HTMLTextAreaElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/sandbox", { cache: "no-store" });
      const data = (await res.json()) as SandboxInfo;
      setInfo(data);
      setError(data.error ?? null);
      if (data.runtimes.length) {
        setLanguage((current) => current || (data.runtimes.some((r) => r.language === "python") ? "python" : data.runtimes[0].language));
        setVersion((current) => current || "");
      }
    } catch (err) {
      setInfo({ configured: false, runtimes: [], error: err instanceof Error ? err.message : "Could not load the sandbox." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null") as
        | { language?: string; version?: string; code?: string; stdin?: string }
        | null;
      if (saved?.language) setLanguage(saved.language);
      if (saved?.version) setVersion(saved.version);
      if (typeof saved?.code === "string") setCode(saved.code);
      if (typeof saved?.stdin === "string") setStdin(saved.stdin);
    } catch {
      // A corrupt entry is not worth a notice — start with an empty editor.
    }
    void load();
  }, [load]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ language, version, code, stdin }));
    } catch {
      // Storage full or blocked: the editor still works for this session.
    }
  }, [language, version, code, stdin]);

  const runtimes = info?.runtimes ?? [];
  const languages = useMemo(() => [...new Set(runtimes.map((r) => r.language))].sort(), [runtimes]);
  const versions = useMemo(() => runtimes.filter((r) => r.language === language), [runtimes, language]);
  const selected = versions.find((r) => r.version === version) ?? versions[0];

  const lineCount = useMemo(() => Math.max(1, code.split("\n").length), [code]);

  const run = useCallback(async () => {
    if (!language || !code.trim() || running) return;
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch("/api/sandbox", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ language, version: selected?.version, code, stdin }),
      });
      const data = (await res.json()) as ({ ok: true } & RunResult) | { ok: false; error: string };
      if (!data.ok) setError(data.error || "The sandbox failed.");
      else setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reach the sandbox.");
    } finally {
      setRunning(false);
    }
  }, [language, selected?.version, code, stdin, running]);

  const onEditorKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      e.preventDefault();
      void run();
      return;
    }
    if (e.key === "Tab") {
      e.preventDefault();
      const el = e.currentTarget;
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const next = `${code.slice(0, start)}  ${code.slice(end)}`;
      setCode(next);
      requestAnimationFrame(() => {
        el.selectionStart = el.selectionEnd = start + 2;
      });
    }
  };

  const insertExample = () => {
    const example = EXAMPLES[language];
    if (example) setCode(example);
  };

  const memory = info?.memoryMb ? `${Math.round(info.memoryMb / 1024)} GB` : "2 GB";

  return (
    <div className="space-y-3">
      <SectionTitle
        right={
          <span className="text-[10px] text-faint">
            {runtimes.length ? `${runtimes.length} runtimes · ${memory} per run` : ""}
          </span>
        }
      >
        Sandbox
      </SectionTitle>

      {loading ? (
        <p className="text-[12px] text-faint">Looking for the sandbox…</p>
      ) : !info?.configured ? (
        <div className="rounded-xl border border-dashed border-line px-3 py-5 text-[11.5px] leading-relaxed text-faint">
          No sandbox is connected. Run Piston on a machine you control (see <code className="font-mono">sandbox/README.md</code>)
          and set <code className="font-mono">PISTON_URL</code> on the server, then reload this panel.
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setVersion("");
              }}
              aria-label="Language"
              className={cx(inputClass, "w-auto min-w-[130px] flex-1 font-mono text-[12px]")}
            >
              {languages.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
            {versions.length > 1 && (
              <select
                value={selected?.version ?? ""}
                onChange={(e) => setVersion(e.target.value)}
                aria-label="Version"
                className={cx(inputClass, "w-auto font-mono text-[12px]")}
              >
                {versions.map((r) => (
                  <option key={r.version} value={r.version}>
                    {r.version}
                  </option>
                ))}
              </select>
            )}
            {EXAMPLES[language] && (
              <button
                type="button"
                onClick={insertExample}
                className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[11.5px] text-muted transition-colors hover:border-linestrong hover:text-ink"
              >
                Example
              </button>
            )}
            <button
              type="button"
              onClick={() => void load()}
              title="Reload the language list"
              aria-label="Reload the language list"
              className="rounded-lg border border-line bg-surface p-1.5 text-faint transition-colors hover:text-ink"
            >
              <Refresh className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-line bg-field">
            <div className="flex">
              <div
                ref={gutterRef}
                aria-hidden="true"
                className="max-h-[320px] shrink-0 select-none overflow-hidden border-r border-line px-2 py-2.5 text-right font-mono text-[11.5px] leading-[1.55] text-faint/60"
              >
                {Array.from({ length: lineCount }, (_, i) => (
                  <div key={i}>{i + 1}</div>
                ))}
              </div>
              <textarea
                ref={editorRef}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onKeyDown={onEditorKey}
                onScroll={(e) => {
                  if (gutterRef.current) gutterRef.current.scrollTop = e.currentTarget.scrollTop;
                }}
                spellCheck={false}
                autoCapitalize="off"
                autoCorrect="off"
                placeholder={`Write ${language || "code"} here — Ctrl/⌘ + Enter runs it.`}
                aria-label="Code editor"
                className="max-h-[320px] min-h-[180px] w-full resize-y bg-transparent p-2.5 font-mono text-[11.5px] leading-[1.55] text-ink outline-none placeholder:text-faint/60"
              />
            </div>
          </div>

          <div className="flex items-start gap-2">
            <textarea
              value={stdin}
              onChange={(e) => setStdin(e.target.value)}
              placeholder="stdin (optional)"
              aria-label="Standard input"
              spellCheck={false}
              rows={1}
              className={cx(inputClass, "min-h-[34px] flex-1 resize-y font-mono text-[11.5px]")}
            />
            <button
              type="button"
              onClick={() => void run()}
              disabled={running || !code.trim()}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-accent bg-accent px-3 py-2 text-[12px] font-medium text-[var(--bg)] transition-colors hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-3 w-3" />
              {running ? "Running…" : "Run"}
            </button>
          </div>

          {error && (
            <p className="rounded-lg border border-danger/40 bg-danger/10 px-2.5 py-2 text-[11.5px] leading-relaxed text-danger">
              {error}
            </p>
          )}

          {result && (
            <div className="space-y-2 rounded-xl border border-line bg-surface p-3">
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em]">
                <span
                  className={cx(
                    "rounded border px-1.5 py-[1px]",
                    result.run.code === 0
                      ? "border-ok/40 text-ok"
                      : "border-danger/40 text-danger",
                  )}
                >
                  exit {result.run.code ?? "?"}
                </span>
                <span className="text-faint">
                  {result.language} {result.version}
                </span>
                <span className="ml-auto text-faint">{(result.ms / 1000).toFixed(1)} s</span>
              </div>
              {result.compile && (
                <StageBlock
                  label="compile"
                  text={result.compile.output.trim() ? result.compile.output : result.compile.stderr}
                />
              )}
              {result.run.stdout.trim() ? (
                <StageBlock label="stdout" text={result.run.stdout} />
              ) : (
                <p className="text-[11.5px] text-faint">No output on stdout.</p>
              )}
              {result.run.stderr.trim() && <StageBlock label="stderr" text={result.run.stderr} tone="danger" />}
              {result.run.signal && (
                <p className="text-[11px] text-faint">
                  Stopped by signal {result.run.signal} — the run hit a limit (time, memory or output size).
                </p>
              )}
              {result.run.code === 0 && result.run.stdout.trim() && (
                <p className="text-[11px] text-faint">Ran in the sandbox · {firstLine(result.run.stdout)}</p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
