/**
 * runs — journey-mapping run registry.
 * Builds the agent task prompt, spawns the run, tracks events, persists
 * history, and exposes the REST + WebSocket surface for the run console.
 *
 * Credentials for the product being mapped are passed only into the agent
 * process prompt; they are NEVER written to run.json or any log.
 */
import { EventEmitter } from 'node:events';
import {
  mkdirSync, writeFileSync, readFileSync, existsSync, readdirSync,
} from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DATA_DIR } from './system.js';
import { spawnAgentRun } from './claude-runner.js';

const RUNS_DIR = join(DATA_DIR, 'runs');

/** id -> { run, broadcast, stop, ended } */
const live = new Map();

// --- persistence -------------------------------------------------------
const runFile = (id) => join(RUNS_DIR, id, 'run.json');

function persist(run) {
  mkdirSync(join(RUNS_DIR, run.id), { recursive: true });
  writeFileSync(runFile(run.id), JSON.stringify(run, null, 2));
}

function loadRun(id) {
  if (live.has(id)) return live.get(id).run;
  if (!existsSync(runFile(id))) return null;
  try {
    return JSON.parse(readFileSync(runFile(id), 'utf8'));
  } catch {
    return null;
  }
}

function screenshots(id) {
  const dir = join(RUNS_DIR, id, 'shots');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => /\.(png|jpe?g)$/i.test(f))
    .sort()
    .map((f) => `/api/runs-files/${id}/shots/${f}`);
}

// --- prompt building ---------------------------------------------------
function actionDepthText(d) {
  if (d === 'stop') {
    return 'Map up to every action button, but do NOT submit forms, complete tests, '
      + 'purchase, change settings, or delete anything. Flag those as dead-ends.';
  }
  if (d === 'full') {
    return 'Explore thoroughly, including settings changes and any billing/purchase '
      + 'flows. Never delete the account or destroy data irreversibly.';
  }
  return 'Complete practice tests, lessons, and similar core actions so their '
    + 'result/scoring flows are mapped. Do NOT make purchases, change account '
    + 'settings, or delete data — flag those as dead-ends.';
}

const RESULT_FOOTER = `When the run is complete, end your final message with EXACTLY this block — it is
machine-read by FlowScout, so keep it valid JSON on a single line:
<FLOWSCOUT_RESULT>
{"figma": "<FigJam URL or null>", "notion": "<Notion doc URL or null>", "summary": "<2-3 sentence summary>", "coverage": "<coverage estimate, e.g. ~85%>"}
</FLOWSCOUT_RESULT>`;

function deliverables(input) {
  const out = [];
  if (input.outputs?.figma !== false) {
    out.push('- A FigJam flow diagram, rendered with the generate_diagram tool '
      + '(load the figma-generate-diagram skill first).');
  }
  if (input.outputs?.notion !== false) {
    out.push('- A structured journey document created in Notion via the Notion MCP tools.');
  }
  if (out.length === 0) {
    out.push('- A written journey summary in your final report (no external artifacts requested).');
  }
  return out.join('\n');
}

const notesBlock = (input) =>
  (input.notes ? `\nADDITIONAL NOTES FROM THE USER:\n${input.notes}\n` : '');

function buildModeA(input, dir) {
  const creds = input.credentials?.id
    ? `Login credentials:\n- Username / email: ${input.credentials.id}\n`
      + `- Password: ${input.credentials.password}`
    : 'No login credentials were provided — map whatever is reachable without '
      + 'authentication and flag the login wall as a boundary.';
  return `Run a Mode A (live product — single account) journey-mapping task.

PRODUCT URL: ${input.url}

${creds}

ACTION DEPTH: ${actionDepthText(input.actionDepth)}
${notesBlock(input)}
WORKING DIRECTORY: ${dir}
Save every screenshot you take into the ./shots/ folder inside the working directory.

DELIVERABLES:
${deliverables(input)}

2FA: If login triggers an OTP or 2FA challenge you cannot pass, stop and report it clearly.

${RESULT_FOOTER}`;
}

function buildModeB(input, dir) {
  const personas = (Array.isArray(input.personas) ? input.personas : [])
    .map((p, i) => `${i + 1}. Role: ${p.role || `persona ${i + 1}`}\n`
      + `   - Username / email: ${p.id}\n   - Password: ${p.password}`)
    .join('\n');
  return `Run a Mode B (multi-persona) journey-mapping task. Explore the product once per
persona, then RECONCILE the flows — detect shared screens, role-specific branches, and
same-screen/different-label matches. Do not simply stack one Mode A run per persona.

PRODUCT URL: ${input.url}

PERSONAS:
${personas}

ACTION DEPTH: ${actionDepthText(input.actionDepth)}
${notesBlock(input)}
WORKING DIRECTORY: ${dir}
Save every screenshot you take into the ./shots/ folder inside the working directory.

DELIVERABLES:
${deliverables(input)}
The FigJam diagram must show per-persona flows plus a shared-vs-role-specific comparison
layer. The Notion document must include a per-persona breakdown and the reconciliation.

2FA: If a login triggers an OTP/2FA challenge you cannot pass, note it for that persona
and continue with the others.

${RESULT_FOOTER}`;
}

function buildModeC(input, dir) {
  return `Run a Mode C (concept — no live product) journey-mapping task. There is nothing
to crawl. Reason out the screens, states, and decision points the described product would
need, and render a clearly-labelled PROPOSED flow.

PRODUCT / FEATURE: ${input.conceptName || '(unnamed concept)'}

REQUIREMENTS / SPEC:
${input.spec || '(none provided)'}
${notesBlock(input)}
WORKING DIRECTORY: ${dir}

DELIVERABLES:
${deliverables(input)}
Clearly mark the flow as a PROPOSED design, not an observed one. If the spec is too sparse
to design a faithful flow, say so rather than inventing speculative screens.

${RESULT_FOOTER}`;
}

function buildPrompt(input, dir) {
  if (input.mode === 'C') return buildModeC(input, dir);
  if (input.mode === 'B') return buildModeB(input, dir);
  return buildModeA(input, dir);
}

/** Non-secret snapshot of run input — never includes passwords. */
function snapshotInput(input) {
  const mode = input.mode || 'A';
  const base = {
    mode,
    outputs: { figma: input.outputs?.figma !== false, notion: input.outputs?.notion !== false },
    notes: input.notes || '',
  };
  if (mode === 'C') {
    return { ...base, conceptName: input.conceptName || '', spec: input.spec || '' };
  }
  base.url = input.url;
  base.actionDepth = input.actionDepth || 'complete';
  if (mode === 'B') {
    const personas = Array.isArray(input.personas) ? input.personas : [];
    return {
      ...base,
      personaCount: personas.length,
      personaRoles: personas.map((p, i) => p.role || `persona ${i + 1}`),
    };
  }
  return { ...base, hadCredentials: !!input.credentials?.id };
}

/** Pull artifacts/summary out of the agent's final message. */
function parseResult(text = '') {
  const block = text.match(/<FLOWSCOUT_RESULT>([\s\S]*?)<\/FLOWSCOUT_RESULT>/);
  if (block) {
    try {
      const j = JSON.parse(block[1].trim());
      return {
        artifacts: { figma: j.figma || null, notion: j.notion || null },
        summary: j.summary || null,
        coverage: j.coverage || null,
      };
    } catch { /* fall through to URL scan */ }
  }
  const figma = (text.match(/https?:\/\/[^\s)"']*figma\.com\/[^\s)"']+/) || [])[0] || null;
  const notion = (text.match(/https?:\/\/[^\s)"']*notion\.so\/[^\s)"']+/) || [])[0] || null;
  return { artifacts: { figma, notion }, summary: null, coverage: null };
}

// --- run lifecycle -----------------------------------------------------
export function activeRun() {
  for (const entry of live.values()) {
    if (!entry.ended) return entry.run;
  }
  return null;
}

export function createRun(input) {
  const id = randomUUID().slice(0, 8);
  const dir = join(RUNS_DIR, id);
  mkdirSync(dir, { recursive: true });

  const run = {
    id,
    mode: input.mode || 'A',
    status: 'running',
    input: snapshotInput(input),
    startedAt: new Date().toISOString(),
    endedAt: null,
    artifacts: { figma: null, notion: null },
    summary: null,
    coverage: null,
    resultText: null,
    costUsd: null,
    error: null,
    events: [],
  };
  persist(run);

  const broadcast = new EventEmitter();
  const { emitter, stop } = spawnAgentRun({ runDir: dir, taskPrompt: buildPrompt(input, dir) });
  let seq = 0;

  emitter.on('event', (ev) => {
    const e = { seq: seq++, t: Date.now(), ...ev };
    run.events.push(e);
    if (ev.kind === 'result') {
      const parsed = parseResult(ev.text);
      run.artifacts = parsed.artifacts;
      run.summary = parsed.summary;
      run.coverage = parsed.coverage;
      run.resultText = ev.text;
      run.costUsd = ev.costUsd ?? null;
    }
    broadcast.emit('event', e);
    if (run.events.length % 10 === 0) persist(run);
  });

  emitter.on('end', ({ ok, error }) => {
    if (run.status !== 'stopped') run.status = ok ? 'completed' : 'failed';
    run.endedAt = new Date().toISOString();
    if (error && !run.error) run.error = error;
    persist(run);
    const entry = live.get(id);
    if (entry) entry.ended = true;
    broadcast.emit('end', { status: run.status });
  });

  live.set(id, { run, broadcast, stop, ended: false });
  return run;
}

export function stopRun(id) {
  const entry = live.get(id);
  if (!entry || entry.ended) return false;
  entry.run.status = 'stopped';
  entry.stop();
  return true;
}

export function getRunDetail(id) {
  const run = loadRun(id);
  if (!run) return null;
  return { ...run, screenshots: screenshots(id) };
}

export function listRuns() {
  if (!existsSync(RUNS_DIR)) return [];
  return readdirSync(RUNS_DIR)
    .map((id) => loadRun(id))
    .filter(Boolean)
    .map((r) => ({
      id: r.id,
      mode: r.mode,
      status: r.status,
      url: r.input?.url || r.input?.conceptName || null,
      startedAt: r.startedAt,
      endedAt: r.endedAt,
      artifacts: r.artifacts,
      summary: r.summary,
      eventCount: r.events?.length || 0,
    }))
    .sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
}

/** Wire a WebSocket client to a run: replay backlog, then stream live. */
export function attachRunSocket(id, socket) {
  const send = (msg) => {
    try { socket.send(JSON.stringify(msg)); } catch { /* socket gone */ }
  };
  const run = loadRun(id);
  if (!run) {
    send({ type: 'error', error: 'run_not_found' });
    try { socket.close(); } catch { /* ignore */ }
    return;
  }

  send({ type: 'init', run: { id: run.id, status: run.status, input: run.input } });
  for (const e of run.events) send({ type: 'event', event: e });

  const entry = live.get(id);
  if (!entry || entry.ended) {
    send({ type: 'end', status: run.status });
    return;
  }

  const onEvent = (e) => send({ type: 'event', event: e });
  const onEnd = (p) => send({ type: 'end', status: p.status });
  entry.broadcast.on('event', onEvent);
  entry.broadcast.once('end', onEnd);
  socket.on('close', () => {
    entry.broadcast.off('event', onEvent);
    entry.broadcast.off('end', onEnd);
  });
}

// --- routes ------------------------------------------------------------
export default async function runsRoutes(app) {
  app.post('/api/runs', async (req, reply) => {
    const body = req.body || {};
    const mode = body.mode || 'A';
    if (mode === 'C') {
      if (!body.spec || !body.spec.trim()) {
        return reply.code(400).send({ error: 'A requirements spec is required for concept mode.' });
      }
    } else {
      if (!body.url || !/^https?:\/\//i.test(body.url)) {
        return reply.code(400).send({ error: 'A valid product URL (http/https) is required.' });
      }
      if (mode === 'B') {
        const personas = Array.isArray(body.personas)
          ? body.personas.filter((p) => p?.id?.trim())
          : [];
        if (personas.length < 2) {
          return reply
            .code(400)
            .send({ error: 'Multi-persona mode needs at least 2 personas with credentials.' });
        }
      }
    }
    const existing = activeRun();
    if (existing) {
      return reply.code(409).send({ error: 'A run is already in progress.', runId: existing.id });
    }
    const run = createRun(body);
    return { runId: run.id };
  });

  app.get('/api/runs', async () => ({ runs: listRuns() }));

  app.get('/api/runs/:id', async (req, reply) => {
    const detail = getRunDetail(req.params.id);
    if (!detail) return reply.code(404).send({ error: 'run_not_found' });
    return detail;
  });

  app.post('/api/runs/:id/stop', async (req) => ({ stopped: stopRun(req.params.id) }));
}
