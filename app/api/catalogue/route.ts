import { NextResponse } from "next/server";
import { z } from "zod";
import { CatalogueError, listCatalogue } from "@/lib/catalogue";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const bodySchema = z.object({
  provider: z.enum(["gemini", "openai", "anthropic"]),
  key: z.string().trim().min(8).max(400),
});

/** Ask the provider what its key can use, and return that list to the picker. */
export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(payload);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: "Send a provider and a key." }, { status: 400 });
  }

  try {
    const models = await listCatalogue(parsed.data.provider, parsed.data.key);
    return NextResponse.json({ ok: true, provider: parsed.data.provider, models });
  } catch (error) {
    if (error instanceof CatalogueError) {
      return NextResponse.json({ ok: false, error: error.message }, { status: error.status });
    }
    const message = error instanceof Error ? error.message : "Could not load the model list.";
    return NextResponse.json({ ok: false, error: message }, { status: 502 });
  }
}
