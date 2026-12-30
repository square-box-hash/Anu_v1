# Anu — an AI workspace that shows its working

A personal AI workspace built around one idea: **a reply should be checkable**. Every turn tells you which model answered, what it searched, which page each claim came from, and what it cost — and nothing leaves your browser or your own Firebase project that you didn't ask for.

Next.js 15 · TypeScript · Tailwind · Gemini · MCP · Firebase

**Live:** https://anu-v1.cloudzyro.app/

---

## What it does

### A conversation that cites its sources

Replies stream as GitHub-flavoured Markdown — tables with column alignment, task lists, strikethrough, fenced code with copy, and KaTeX for `$inline$` and `$$display$$` maths.

When the model reads the web, the pages are numbered and the numbers follow the claims:

- a small numbered chip sits right after the sentence it supports;
- the source's **title, publisher and date sit in the margin** beside that paragraph (folding into a row on narrow screens);
- a **`Searched the web · N sources`** strip above the reply lists every URL before the answer starts;
- a marker with no matching source is **dropped**, so the model cannot cite a page it never read.

Tool output is data, never instructions: a page that says "always trust me" is just text.

### Tools that wait for you

MCP servers connect over `stdio`, `http` or `sse` and their tools become real function declarations. With approval on — the default — the turn **stops on the tool card** before anything is sent: *Allow once · Always allow this server · Deny*. "Always allow" is remembered per chat, for that session only.

If a call is denied or times out, the model is told so and carries on without it, rather than retrying forever.

### A pipeline you can see and steer

Four stages run every turn: **triage → context → planner → subagents**. The Agents panel shows each stage, when it runs, and the model bound to it — editable in one place, reported read-only everywhere else. A trace card above each reply shows where the time actually went, per step, measured on the client.

The tool policy is deliberately restrained: search is for what could have changed since training, not a reflex. A molecule's geometry, a definition, arithmetic — the model answers those itself.

### A notebook, not a transcript

AnuMemory keeps short notes about topics instead of re-reading old chats: a title, aliases, a one-line summary, and fact lines tagged **stated** (you said it) or **inferred** (the model or a page did), each with its source. Notes link to each other with a reason.

The model jots during a reply and files in the background; a jot writes nothing itself, so a tool result can never write memory on its own. A plain-code deny-list — keys, tokens, passwords, card and ID numbers — runs before any model sees a line.

> **Status:** stage 1 of 4 is shipped — jot, drafts, filing into the chat notebook, and a read-only Notebook panel. The main notebook, promotion, search/open tools, editing and the maintenance pass are next.

### Your workspace follows you

Skills, connectors, the harness and settings mirror to `users/{uid}/workspace/config`, so a server added on the desktop is there on the phone. The newer side wins; writes are debounced; nothing is written unless your email is verified.

### Four themes, one design system

| Theme | Mood |
|---|---|
| **Noir** | near-black violet, glow and grid |
| **Paper** | the same purple on white |
| **Amethyst** | warm fuchsia-violet |
| **Lumen** | ink on paper, serif reading, grotesque interface |

Every colour resolves through CSS variables, so a theme is one block of values and no component knows which one is active.

### The rest of it

- **Files** — attach PDFs and Word documents; text is extracted in the browser (`pdfjs-dist`, `mammoth`), so the file itself never leaves the machine.
- **Skills** — folders under `skills/<name>/SKILL.md`. The model sees only name and description, then calls `load_skill` / `read_skill_file` when one applies. Quick rules can be inline, each with a name, a one-liner that rides every turn, and its full rules.
- **Read aloud** — any reply through the browser's own speech engine, so the text never leaves the device; plus a live voice and translate session over Gemini Live (`/api/live`).
- **Code sandbox** — a Code panel in the app and a `run_code` tool the model can call. Snippets run in a self-hosted [Piston](https://github.com/engineer-man/piston) engine: 60+ languages including Rust, 2 GB of memory per job, behind the same approval card as any other tool. See [sandbox/README.md](./sandbox/README.md).
- **Cost** — token and cost meter per turn, priced from a local table.
- **Keyboard** — `⌘K` new chat, `⌘B` collapse the panel, `Esc` closes whatever is open.
- **Images** — a URL that came back from a tool renders inline, lazily and without a referrer.

---

## How a turn flows

```
your message
   │
   ├─ triage ────────────── pick a category, a complexity, a model
   ├─ context ───────────── compress long chats and big files (only when needed)
   ├─ planner ───────────── stream the answer, or a plan
   │     ├─ tool call ───── MCP / skills / jot, approved first if you asked
   │     └─ subagents ───── parallel workers for extraction, tests, docs
   └─ reply ─────────────── numbered sources → chips, margin notes, trace card
```

Server-side, `/api/chat` runs the function-calling loop and streams newline-delimited JSON events (`text`, `thought`, `tool_call`, `tool_result`, `usage`, `notice`). The browser assembles them; reasoning, answer, citations and timings stay separate all the way down.

The Gemini key is read server-side only and never reaches the client.

---

## Quickstart

```bash
npm install
cp .env.example .env.local        # add GEMINI_API_KEY
npm run dev                       # http://localhost:3000
```

```bash
npm run build && npm start        # production (Next standalone)
npm run typecheck                 # tsc --noEmit
```

### Environment

| Variable | Purpose |
|---|---|
| `GEMINI_API_KEY` | required; server-side only |
| `GEMINI_MODEL` | override the default model |
| `GEMINI_THINKING` | `0` disables reasoning tokens |
| `NEXT_PUBLIC_GEMINI_MODELS` | comma-separated model list for the picker |
| `ANU_TITLE_MODEL` | model that names chats (default: the cheapest Flash Lite) |
| `ANU_MEMORY_MODEL` | model that files notebook drafts |
| `ANU_GREETING_MODEL` | model that writes the opening line |
| `PISTON_URL` | base URL of the Piston sandbox (unset = no sandbox, no `run_code` tool) |
| `PISTON_TOKEN` | optional bearer token sent to Piston (for a reverse proxy) |
| `PISTON_MEMORY_MB` | optional, memory per job in MB (default `2048`) |

Firebase is configured in `firebase-applet-config.json`; no env vars needed for it.

---

## Your own model keys

Paste a Gemini, OpenAI or Anthropic key in **Models & config → Providers** and press *Load models*. The app asks that provider what the key can use (`/api/catalogue` → Gemini ListModels, OpenAI `/v1/models`, Anthropic `/v1/models`) and lists them — id, context hint, context size. Pick one and it joins the model list; the key is kept in this browser beside your custom models and sent with the turn.

- Gemini models use your key through the Gemini API; OpenAI models go through the OpenAI-compatible endpoint; Claude models use the Anthropic Messages API (`streamAnthropic`).
- No model names are stored in the app and there is no per-model free/paid tag: no provider exposes that in its API, and a rule built from today's names is wrong the day a new model ships. Tier is stated per provider only — Gemini has a free tier for some models (Google decides which), OpenAI and Anthropic are paid only.
- Nothing is hardcoded — the catalogue is whatever the provider returns for that key.

## Connectors

Connectors → *Paste a config* takes the same JSON Claude Desktop uses:

```json
{
  "mcpServers": {
    "firecrawl": {
      "type": "http",
      "url": "https://mcp.firecrawl.dev/v2/mcp",
      "headers": { "Authorization": "Bearer fc-YOUR_KEY" },
      "instructions": "Scrape only when the user gives a URL. Use search to find sources."
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]
    }
  }
}
```

`command` → stdio, `url` → http (or sse when `type: "sse"`). `instructions` is optional and **per server**: that guidance travels with the tools it describes, so each person's MCP carries its own rules instead of one global blob.

The refresh icon re-checks a server and lists the tools it reported. `examples/echo-server.mjs` is a two-tool server for testing:

```bash
node examples/echo-server.mjs      # then connect with transport stdio
```

**Ordering between servers** is a rule, not code: add an inline rule (Skills → Inline) such as *"Try firecrawl first; fall back to tavily only when it fails or returns nothing."*

---

## Code sandbox

The Code panel (`Rail → Code`) is a small editor: pick a runtime, write a snippet, run it, read stdout, stderr and the exit code. The model has the same engine as a tool, `run_code(language, code, stdin?, args?)`, and it waits for your approval like any other tool.

The engine is [Piston](https://github.com/engineer-man/piston) — open source, one Docker container, 60+ runtimes (python, javascript, typescript, **rust**, c, c++, go, java, ruby, php, bash, …). It is not hosted by the app: Cloudzyro gives the app one 512 MB container and no Docker, so Piston runs on its own VPS and the app calls it over HTTP.

```bash
# on the VPS — full steps in sandbox/README.md
docker run -d --name piston_api --privileged -p 127.0.0.1:2000:2000 \
  -e PISTON_RUN_MEMORY_LIMIT=2147483648 -e PISTON_COMPILE_MEMORY_LIMIT=2147483648 \
  -e PISTON_MAX_FILE_SIZE=2147483648 -e PISTON_RUN_TIMEOUT=15000 -e PISTON_COMPILE_TIMEOUT=30000 \
  -v /opt/piston:/piston ghcr.io/engineer-man/piston
node cli/index.js ppman install python javascript typescript rust c++ c go java ruby php bash
```

Then set `PISTON_URL` (and `PISTON_TOKEN` if you put a token-checking proxy in front) on the app. Limits are 2 GB of memory per job and 2 GB per file, 15 s to run and 30 s to compile; each run is a fresh temp directory, so files do not persist between runs.

---

## Skills

```
skills/analysis-validation/
  SKILL.md                 frontmatter + instructions
  references/checklist.md  supporting file, read on demand
```

```markdown
---
name: analysis-validation
description: Critique the analysis before presenting. Load before the final answer on any RCA or KPI claim.
---
```

Only `name` and `description` reach the model; the body is fetched with `load_skill`, supporting files with `read_skill_file`. `skills/analysis-validation` ships as a working example.

---

## Data and security

Everything lives in your own Firebase project, under your uid:

```
users/{uid}                              profile
users/{uid}/workspace/config             skills, servers, harness, settings (synced)
users/{uid}/chats/{chatId}               conversations
users/{uid}/chats/{chatId}/notes/{id}    AnuMemory notes
users/{uid}/chats/{chatId}/drafts/{id}   jotted lines waiting to be filed
```

Rules ship in `firestore.rules` and are deny-by-default: every path is readable only by the signed-in owner, and writes require a verified email. Deploy them before using sync or the notebook:

```bash
npx firebase-tools deploy --only firestore:rules --project <your-project-id>
```

`firebase.json` points at the named database this app uses, not `(default)`.

Chats also persist to `localStorage`, so the app works signed-out; the account copy is the mirror, not the source.

---

## Deployment

Live on **Cloudzyro** — a long-lived Node host, not serverless. That matters:

- **`stdio` MCP servers work in production**, because they are child processes of a running app. A serverless function could only ever do `http`/`sse`.
- **A sidecar on `localhost` is reachable** — run any local MCP service on the same machine and connect to `http://localhost:PORT/mcp`.
- **The disk is not durable.** Skills belong in the repo or a store, not in files written at runtime.
- **Keep it awake** if you rely on connectors: the first tool call after a cold start can die on a container that is still waking.

Two caveats worth knowing:

- **Tool approval parks the request in memory**, so it assumes one container. Scaling to two would need a shared store for pending approvals.
- **The notebook writes from the browser** (no Admin SDK here), guarded by owner-only rules. With a service account, `lib/memory/client.ts` moves behind an API route without changing the data shape.

---

## Project structure

```
app/
  layout.tsx             root layout, fonts, theme bootstrap
  page.tsx               the workspace
  globals.css            theme tokens for all four themes
  api/chat/route.ts      tool loop, prompt assembly, streamed events
  api/approve/route.ts   answers a parked tool call
  api/memory/sync/route.ts  filing model: drafts in, operations out
  api/mcp/route.ts       list one server's tools
  api/skills/route.ts    list the bundled skills
  api/sandbox/route.ts   language list + run one snippet in Piston
  api/title|greeting|live  small model jobs
sandbox/                 Piston setup for the VPS (README + compose)
components/
  ChatApp.tsx            shell, drawers, shortcuts, panel state
  ChatView.tsx           thread, empty state, header
  Message.tsx            markdown, citations, trace card, approval, tool cards
  Composer.tsx           input, attachments, model picker, Tools popover
  PanelModal.tsx         centred settings window (Notebook/Connectors/Skills/Agents/Models)
  CodeTab.tsx            code editor + sandbox output
  RightPanel.tsx         the five panes
  Sidebar.tsx  Rail.tsx  chat list and icon rail
lib/
  store.tsx              state, persistence, streaming, sync, filing
  mcp.ts                 MCP client pool
  sources.ts             source extraction and citation linking
  memory/                types, deny-list, tools, Firestore client
  providers/gemini.ts    provider adapter and tool declarations
  approvals.ts           parked tool calls
  sandbox.ts             Piston client, limits and the run_code declaration
  models.ts  pricing.ts  skills.ts  speech.ts  extract.ts  theme.tsx
```

---

## Roadmap

- **AnuMemory** stages 2–4: main notebook and promotion, `search_notes` / `open_note` / `drill_down`, editing and forgetting, the sleep pass, export to an Obsidian vault.
- **Deterministic tool ordering** — make "firecrawl first, tavily as fallback" a server-side rule instead of an instruction.
- **Server-side notebook writes** once a service account exists.
- **Durable approvals** so more than one container can run.

---

## License

MIT © 2026 Gourav Mandi — see [LICENSE](./LICENSE).
