/**
 * claude-runner — spawns the `claude` CLI headlessly to run the FlowScout
 * agent, parses its stream-json output, and emits clean UI events.
 *
 * Subscription auth: plain `claude -p` reads the user's keychain/OAuth login.
 * (`--bare` is deliberately NOT used — it forces API-key auth.)
 */
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { createInterface } from 'node:readline';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { AGENT_FILE, MEMORY_DIR } from './system.js';

const RUN_TIMEOUT_MS = 45 * 60 * 1000;

/** The FlowScout agent definition, frontmatter stripped — used as the system prompt. */
function agentSystemPrompt() {
  const raw = readFileSync(AGENT_FILE, 'utf8');
  const m = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n([\s\S]*)$/);
  return (m ? m[1] : raw).trim();
}

function truncate(s, n) {
  s = String(s ?? '');
  return s.length > n ? `${s.slice(0, n)}…` : s;
}

function summarizeTool(block) {
  const input = block.input || {};
  switch (block.name) {
    case 'Bash':
      return truncate(input.command, 140);
    case 'Write':
    case 'Read':
    case 'Edit':
      return truncate(input.file_path, 140);
    case 'Task':
      return truncate(input.description || '', 140);
    case 'WebFetch':
    case 'WebSearch':
      return truncate(input.url || input.query || '', 140);
    default:
      if (block.name?.startsWith('mcp__')) return '';
      return truncate(JSON.stringify(input), 120);
  }
}

/**
 * Spawn an agent run.
 * @returns {{ emitter: EventEmitter, stop: () => void }}
 *   emitter emits 'event' (UI events) and 'end' ({ ok, error? }).
 */
export function spawnAgentRun({ runDir, taskPrompt }) {
  const emitter = new EventEmitter();

  mkdirSync(join(runDir, 'shots'), { recursive: true });
  // The agent writes CommonJS Playwright scripts; mark the run dir accordingly.
  writeFileSync(
    join(runDir, 'package.json'),
    JSON.stringify({ name: 'flowscout-run', private: true, type: 'commonjs' }, null, 2),
  );

  const args = [
    '-p', taskPrompt,
    '--append-system-prompt', agentSystemPrompt(),
    '--output-format', 'stream-json',
    '--verbose',
    '--model', 'opus',
    '--permission-mode', 'bypassPermissions',
    '--add-dir', MEMORY_DIR,
  ];

  let child;
  try {
    child = spawn('claude', args, { cwd: runDir, env: process.env });
  } catch (err) {
    queueMicrotask(() => {
      emitter.emit('event', { kind: 'error', message: `Could not start claude: ${err.message}` });
      emitter.emit('end', { ok: false, error: String(err.message) });
    });
    return { emitter, stop: () => {} };
  }

  let sawResult = false;
  let ended = false;
  let stderrTail = '';

  const timeout = setTimeout(() => {
    emitter.emit('event', { kind: 'error', message: 'Run timed out after 45 minutes.' });
    try { child.kill('SIGTERM'); } catch { /* ignore */ }
  }, RUN_TIMEOUT_MS);

  const finish = (payload) => {
    if (ended) return;
    ended = true;
    clearTimeout(timeout);
    emitter.emit('end', payload);
  };

  createInterface({ input: child.stdout }).on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      return; // non-JSON log line
    }
    handle(obj);
  });

  function handle(obj) {
    if (obj.type === 'system' && obj.subtype === 'init') {
      emitter.emit('event', { kind: 'status', status: 'running' });
    } else if (obj.type === 'assistant') {
      for (const block of obj.message?.content || []) {
        if (block.type === 'text') {
          // Hide the machine-readable result block from the activity log.
          const text = (block.text || '')
            .replace(/<FLOWSCOUT_RESULT>[\s\S]*?<\/FLOWSCOUT_RESULT>/g, '')
            .trim();
          if (text) emitter.emit('event', { kind: 'text', text });
        } else if (block.type === 'tool_use') {
          emitter.emit('event', {
            kind: 'tool',
            tool: block.name,
            summary: summarizeTool(block),
          });
        }
      }
    } else if (obj.type === 'result') {
      sawResult = true;
      emitter.emit('event', {
        kind: 'result',
        ok: !obj.is_error && obj.subtype === 'success',
        text: obj.result || '',
        durationMs: obj.duration_ms ?? null,
        costUsd: obj.total_cost_usd ?? null,
        numTurns: obj.num_turns ?? null,
      });
    }
  }

  createInterface({ input: child.stderr }).on('line', (line) => {
    stderrTail = `${stderrTail}\n${line}`.slice(-2000);
  });

  child.on('error', (err) => {
    emitter.emit('event', { kind: 'error', message: String(err.message) });
    finish({ ok: false, error: String(err.message) });
  });

  child.on('close', (code) => {
    if (!sawResult) {
      const msg = stderrTail.trim() || `claude exited with code ${code} before finishing.`;
      emitter.emit('event', { kind: 'error', message: msg });
      finish({ ok: false, error: msg });
    } else {
      finish({ ok: code === 0 });
    }
  });

  return {
    emitter,
    stop: () => {
      try { child.kill('SIGTERM'); } catch { /* ignore */ }
    },
  };
}
