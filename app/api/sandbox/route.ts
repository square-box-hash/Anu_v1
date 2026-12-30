import { NextResponse } from "next/server";
import { z } from "zod";
import {
  MAX_CODE_CHARS,
  MAX_STDIN_CHARS,
  SandboxError,
  listSandboxRuntimes,
  runSandbox,
  sandboxConfig,
} from "@/lib/sandbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const runSchema = z.object({
  language: z.string().trim().min(1).max(60),
  version: z.string().trim().max(40).optional(),
  code: z.string().min(1).max(MAX_CODE_CHARS),
  stdin: z.string().max(MAX_STDIN_CHARS).optional(),
  args: z.array(z.string().max(200)).max(32).optional(),
});

/** The language list the editor's picker is built from. */
export async function GET() {
  const config = sandboxConfig();
  if (!config.configured) {
    return NextResponse.json({
      configured: false,
      memoryMb: config.memoryMb,
      runtimes: [],
      error: "No sandbox configured — set PISTON_URL on the server to the Piston instance.",
    });
  }
  try {
    const runtimes = await listSandboxRuntimes();
    return NextResponse.json({
      configured: true,
      memoryMb: config.memoryMb,
      runTimeoutMs: config.runTimeoutMs,
      compileTimeoutMs: config.compileTimeoutMs,
      runtimes,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "The sandbox could not be reached.";
    return NextResponse.json({ configured: true, memoryMb: config.memoryMb, runtimes: [], error: message });
  }
}

/** Run one snippet in the sandbox and return its output. */
export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = runSchema.safeParse(payload);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return NextResponse.json(
      { ok: false, error: `Invalid request: ${issue?.path?.join(".") ?? "body"} ${issue?.message ?? "is invalid"}.` },
      { status: 400 },
    );
  }

  try {
    const result = await runSandbox(parsed.data);
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof SandboxError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "The sandbox failed.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
