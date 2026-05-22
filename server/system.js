/**
 * Environment & system checks shared across the server.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const pexecFile = promisify(execFile);

const __dirname = dirname(fileURLToPath(import.meta.url));
export const ROOT = join(__dirname, '..');
export const DATA_DIR = join(ROOT, 'data');
export const AGENT_FILE = join(ROOT, 'agent', 'flowscout-journey-mapper.md');
export const MEMORY_DIR = join(homedir(), '.claude', 'agent-memory', 'flowscout-journey-mapper');

/** Run the `claude` CLI and resolve `{ ok, stdout, stderr }` — never throws. */
export async function claude(args, opts = {}) {
  try {
    const { stdout, stderr } = await pexecFile('claude', args, {
      timeout: opts.timeout ?? 30_000,
      maxBuffer: 16 * 1024 * 1024,
      ...opts,
    });
    return { ok: true, stdout: stdout ?? '', stderr: stderr ?? '' };
  } catch (err) {
    return {
      ok: false,
      stdout: err.stdout ?? '',
      stderr: err.stderr ?? String(err.message ?? err),
      code: err.code,
    };
  }
}

/** Is the `claude` CLI installed and on PATH? Returns `{ present, version }`. */
export async function checkClaudeCli() {
  const res = await claude(['--version'], { timeout: 10_000 });
  return { present: res.ok, version: res.ok ? res.stdout.trim() : null };
}

/** Snapshot of the local environment, used by the UI. */
export async function checkEnvironment() {
  const claudeCli = await checkClaudeCli();
  return {
    node: process.version,
    claudeCli,
    agentDefinition: { path: AGENT_FILE, exists: existsSync(AGENT_FILE) },
    memoryDir: { path: MEMORY_DIR, exists: existsSync(MEMORY_DIR) },
  };
}
