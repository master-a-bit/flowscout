# 🧭 FlowScout

**Autonomous product-journey cartographer — run locally on your own Claude subscription.**

FlowScout logs into a product, explores it like a careful, observant human, and turns
what it finds into a **FigJam flow diagram** and a **Notion document**. It runs entirely
on your machine: a small local web app drives the agent, and the agent runs on *your*
Claude Pro/Max subscription through the `claude` CLI. There is no FlowScout server and
nothing is sent anywhere except to the integrations you explicitly connect.

---

## What you need

- **Node.js 20+**
- **The Claude CLI** — install from [claude.com/claude-code](https://claude.com/claude-code)
  and make sure `claude` is on your `PATH`.
- A **Claude Pro or Max** subscription (FlowScout runs the agent on it — no API key, no
  per-token billing).
- Optional: **Notion** and **Figma** accounts — linked during onboarding so FlowScout can
  write the journey document and diagram.

## Install

```bash
git clone <this-repo-url> flowscout
cd flowscout
npm run setup
```

`npm run setup` installs dependencies, downloads the Chromium browser the agent crawls
with, builds the UI, and checks for the `claude` CLI.

## Run

```bash
npm start
```

Open the printed `http://127.0.0.1:4317` address. The web UI walks you through
onboarding, then lets you start and watch journey-mapping runs.

---

## Using FlowScout

### 1. Onboard (once)

The **Onboarding** page has three steps:

1. **Connect Claude** — confirms the `claude` CLI is signed in to your subscription
   (or starts the sign-in for you).
2. **Link Notion** — adds the official Notion MCP server. A one-time browser
   authorization is done through `claude`'s `/mcp` command — the UI guides you.
3. **Link Figma** — same, for the official Figma MCP server.

> Notion and Figma are optional — skip either and FlowScout will still run, just
> without that deliverable.

### 2. Start a run

The **Run** page supports three modes:

- **Single account (Mode A)** — one product, one login. The classic journey map.
- **Multiple personas (Mode B)** — one product, several roles (e.g. teacher / student /
  admin). FlowScout explores once per persona and **reconciles** the flows into a
  shared-vs-role-specific comparison.
- **Concept (Mode C)** — no live product. Paste a spec and FlowScout designs a
  *proposed* flow.

Pick how far the agent should go (stop before submissions / complete core actions /
full exploration), choose your deliverables, and start. The run streams live — every
screen, decision, and tool call — and finishes with links to the FigJam board and
Notion doc plus captured screenshots.

### 3. Review

- **History** — every run produced on this machine.
- **Memory** — what FlowScout has learned across runs (product route maps, preferences,
  lessons), stored locally at `~/.claude/agent-memory/flowscout-journey-mapper/`.

---

## How it works

- A local **Node.js (Fastify) + React** app provides the UI and orchestration.
- Starting a run invokes the **`claude` CLI in headless mode**
  (`claude -p --output-format stream-json`) with the bundled FlowScout agent
  (`agent/flowscout-journey-mapper.md`) supplied as the system prompt.
- The agent drives a real browser (Playwright) to explore the product, then writes
  results to **Notion** and **Figma** through their official MCP integrations.
- The server parses the agent's event stream and relays it to the UI over a WebSocket.

## Development

```bash
npm run dev    # Fastify server on :4317 + Vite dev server on :5173 (proxied)
```

## Privacy & safety

- Runs entirely on your machine — FlowScout operates no servers.
- The agent never clicks irreversible or billable actions unless you choose
  "full exploration".
- Credentials for the product you map are passed in-memory to the local agent process
  and are **never** written to disk, run history, or logs.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Claude CLI not found" | Install Claude Code and ensure `claude` is on your `PATH`. |
| Onboarding shows "needs authorization" | Run `claude` in a terminal, type `/mcp`, authorize the service, then click Verify. |
| Run fails immediately | Check `claude auth status` — your subscription session may have expired. |
| Chromium missing | Run `npx playwright install chromium`. |

## License

MIT — see [LICENSE](LICENSE).
