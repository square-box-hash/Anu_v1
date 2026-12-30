import { Type } from "@google/genai";
import type { FunctionDeclaration } from "@google/genai";

/**
 * Code sandbox — a Piston instance the app calls over HTTP.
 *
 * Piston (https://github.com/engineer-man/piston) is the engine: one Docker
 * container that runs each job in its own cgroup, with 60+ language runtimes
 * (python, javascript, typescript, rust, c, c++, go, java, ruby, php, ...).
 * It is self-hosted, not a hosted API: run it on a VPS (see sandbox/README.md)
 * and point the app at it with PISTON_URL.
 *
 * The sandbox is not on Cloudzyro: the app's container has 512 MB (2 GB with
 * Boost) and no Docker, so the engine lives on its own machine.
 */

export const SANDBOX_TOOL_NAME = "run_code";
export const SANDBOX_SERVER = "sandbox";

const MB = 1024 * 1024;

/** Default limits for one job: 2 GB of memory, both for compiling and for running. */
const DEFAULT_MEMORY_MB = 2048;
const DEFAULT_RUN_TIMEOUT_MS = 15_000;
const DEFAULT_COMPILE_TIMEOUT_MS = 30_000;
/** How long the app waits for Piston itself. A Rust compile on a small VPS is slow. */
const HTTP_TIMEOUT_MS = 120_000;

export const MAX_CODE_CHARS = 200_000;
export const MAX_STDIN_CHARS = 100_000;

export class SandboxError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "SandboxError";
    this.status = status;
  }
}

export interface SandboxRuntime {
  language: string;
  version: string;
  aliases: string[];
}

export interface SandboxStage {
  stdout: string;
  stderr: string;
  output: string;
  code: number | null;
  signal: string | null;
}

export interface SandboxResult {
  language: string;
  version: string;
  compile: SandboxStage | null;
  run: SandboxStage;
  ms: number;
}

export interface SandboxRunInput {
  language: string;
  version?: string;
  code: string;
  stdin?: string;
  args?: string[];
}

function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  const value = raw ? Number(raw) : NaN;
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/** What the server knows about the sandbox. Read at request time, not at build time. */
export function sandboxConfig() {
  const url = (process.env.PISTON_URL ?? "").trim().replace(/\/+$/, "");
  return {
    configured: Boolean(url),
    url,
    token: (process.env.PISTON_TOKEN ?? "").trim(),
    memoryMb: envNumber("PISTON_MEMORY_MB", DEFAULT_MEMORY_MB),
    runTimeoutMs: envNumber("PISTON_RUN_TIMEOUT_MS", DEFAULT_RUN_TIMEOUT_MS),
    compileTimeoutMs: envNumber("PISTON_COMPILE_TIMEOUT_MS", DEFAULT_COMPILE_TIMEOUT_MS),
  };
}

export const sandboxConfigured = (): boolean => sandboxConfig().configured;

async function piston(path: string, init: RequestInit = {}): Promise<Response> {
  const { url, token } = sandboxConfig();
  if (!url) {
    throw new SandboxError("The code sandbox is not configured on the server — set PISTON_URL.", 503);
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTP_TIMEOUT_MS);
  try {
    return await fetch(`${url}${path}`, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...((init.headers as Record<string, string> | undefined) ?? {}),
      },
    });
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new SandboxError(`Could not reach the sandbox at ${url}: ${reason}`, 502);
  } finally {
    clearTimeout(timer);
  }
}

/** Every language runtime the Piston host has installed, with its version. */
export async function listSandboxRuntimes(): Promise<SandboxRuntime[]> {
  const res = await piston("/api/v2/runtimes");
  if (!res.ok) {
    throw new SandboxError(`The sandbox answered ${res.status} for its language list.`, 502);
  }
  const data: unknown = await res.json();
  if (!Array.isArray(data)) return [];
  return data.flatMap((item) => {
    const row = item as { language?: unknown; version?: unknown; aliases?: unknown };
    if (typeof row.language !== "string") return [];
    return [
      {
        language: row.language,
        version: String(row.version ?? ""),
        aliases: Array.isArray(row.aliases) ? row.aliases.filter((a): a is string => typeof a === "string") : [],
      },
    ];
  });
}

/**
 * The file name matters to the compilers that pick a language by extension
 * (rustc, gcc, javac). Anything not listed goes without a name and Piston
 * writes it under a random one.
 */
const ENTRY_FILES: Record<string, string> = {
  python: "main.py",
  python3: "main.py",
  javascript: "main.js",
  typescript: "main.ts",
  rust: "main.rs",
  c: "main.c",
  "c++": "main.cpp",
  cpp: "main.cpp",
  csharp: "main.cs",
  go: "main.go",
  java: "Main.java",
  kotlin: "main.kt",
  ruby: "main.rb",
  php: "main.php",
  bash: "main.sh",
  sh: "main.sh",
  lua: "main.lua",
  swift: "main.swift",
  dart: "main.dart",
  scala: "main.scala",
};

function toStage(raw: unknown): SandboxStage | null {
  if (!raw || typeof raw !== "object") return null;
  const stage = raw as Record<string, unknown>;
  return {
    stdout: String(stage.stdout ?? ""),
    stderr: String(stage.stderr ?? ""),
    output: String(stage.output ?? ""),
    code: typeof stage.code === "number" ? stage.code : null,
    signal: typeof stage.signal === "string" ? stage.signal : null,
  };
}

/** Run one snippet. A fresh job every time: nothing written here survives the call. */
export async function runSandbox(input: SandboxRunInput): Promise<SandboxResult> {
  const config = sandboxConfig();
  const started = Date.now();
  const name = ENTRY_FILES[input.language.toLowerCase()];
  const files = [{ ...(name ? { name } : {}), content: input.code }];
  const version = input.version || "*";
  const stdin = input.stdin ?? "";
  const args = input.args ?? [];

  const job = {
    language: input.language,
    version,
    files,
    stdin,
    args,
    run_timeout: config.runTimeoutMs,
    compile_timeout: config.compileTimeoutMs,
    run_memory_limit: config.memoryMb * MB,
    compile_memory_limit: config.memoryMb * MB,
  };

  let res = await piston("/api/v2/execute", { method: "POST", body: JSON.stringify(job) });

  if (res.status === 400) {
    const refused = (await res.json().catch(() => null)) as { message?: string } | null;
    // Piston rejects a limit above its own configured maximum. Fall back to
    // the server's defaults so a stock Piston install still works.
    if (refused?.message && /configured maximum/i.test(refused.message)) {
      res = await piston("/api/v2/execute", {
        method: "POST",
        body: JSON.stringify({ language: input.language, version, files, stdin, args }),
      });
    } else {
      throw new SandboxError(refused?.message || "The sandbox rejected the request.", 400);
    }
  }

  if (!res.ok) {
    const payload = (await res.json().catch(() => null)) as { message?: string } | null;
    throw new SandboxError(payload?.message || `The sandbox answered ${res.status}.`, res.status === 400 ? 400 : 502);
  }

  const data = (await res.json()) as {
    language?: string;
    version?: string;
    compile?: unknown;
    run?: unknown;
  };
  const run = toStage(data.run);
  if (!run) throw new SandboxError("The sandbox returned no run result.", 502);

  return {
    language: data.language ?? input.language,
    version: data.version ?? version,
    compile: toStage(data.compile),
    run,
    ms: Date.now() - started,
  };
}

/** The result as text the model can read and quote. */
export function formatSandboxResult(result: SandboxResult): string {
  const lines: string[] = [`Sandbox: ${result.language} ${result.version} · ${(result.ms / 1000).toFixed(1)} s`];
  if (result.compile) {
    const c = result.compile;
    lines.push(`compile — exit ${c.code ?? "?"}${c.signal ? ` (${c.signal})` : ""}`);
    const compileOut = c.output.trim();
    if (compileOut) lines.push(compileOut.slice(0, 4000));
  }
  const r = result.run;
  lines.push(`run — exit ${r.code ?? "?"}${r.signal ? ` (${r.signal})` : ""}`);
  const stdout = r.stdout.trimEnd();
  const stderr = r.stderr.trimEnd();
  lines.push(stdout ? `stdout:\n${stdout.slice(0, 6000)}` : "stdout: (empty)");
  if (stderr) lines.push(`stderr:\n${stderr.slice(0, 4000)}`);
  return lines.join("\n");
}

export const SANDBOX_TOOL_DECLARATION: FunctionDeclaration = {
  name: SANDBOX_TOOL_NAME,
  description:
    "Run a snippet in the user's code sandbox (Piston, up to 2 GB memory). Supports python, javascript, typescript, " +
    "rust, c, c++, go, java, ruby, php, bash and more. Use it to check code you wrote, run a calculation or a test. " +
    "Each call is a fresh job — files do not persist between calls. Returns compile output, stdout, stderr and exit code.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      language: {
        type: Type.STRING,
        description: "Runtime name, e.g. python, javascript, typescript, rust, c++, go, java.",
      },
      code: {
        type: Type.STRING,
        description: "The full source to run.",
      },
      stdin: {
        type: Type.STRING,
        description: "Optional text piped to standard input.",
      },
      args: {
        type: Type.ARRAY,
        description: "Optional command-line arguments.",
        items: { type: Type.STRING },
      },
    },
    required: ["language", "code"],
  },
};
