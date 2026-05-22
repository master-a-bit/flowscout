#!/usr/bin/env node
/**
 * FlowScout one-command setup.
 * Installs dependencies, the Playwright browser the agent crawls with,
 * builds the web UI, and verifies the `claude` CLI is available.
 */
import { execSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));

const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', cyan: '\x1b[36m',
};
const log = (m = '') => process.stdout.write(m + '\n');
const step = (n, total, m) => log(`\n${c.cyan}${c.bold}[${n}/${total}]${c.reset} ${c.bold}${m}${c.reset}`);
const ok = (m) => log(`  ${c.green}✓${c.reset} ${m}`);
const warn = (m) => log(`  ${c.yellow}!${c.reset} ${m}`);
const fail = (m) => log(`  ${c.red}✗${c.reset} ${m}`);

function run(cmd, cwd = ROOT) {
  execSync(cmd, { cwd, stdio: 'inherit' });
}

function tryCmd(cmd) {
  try {
    return execSync(cmd, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return null;
  }
}

const TOTAL = 6;
log(`${c.bold}FlowScout setup${c.reset} ${c.dim}— this takes a couple of minutes${c.reset}`);

// 1. Node version
step(1, TOTAL, 'Checking Node.js');
const major = Number(process.versions.node.split('.')[0]);
if (major < 20) {
  fail(`Node ${process.versions.node} found — FlowScout needs Node 20 or newer.`);
  process.exit(1);
}
ok(`Node ${process.versions.node}`);

// 2. Server dependencies
step(2, TOTAL, 'Installing server dependencies');
run('npm install --no-audit --no-fund');
ok('Server dependencies installed');

// 3. Web dependencies
step(3, TOTAL, 'Installing web UI dependencies');
run('npm install --no-audit --no-fund', join(ROOT, 'web'));
ok('Web UI dependencies installed');

// 4. Playwright browser (the agent crawls with this)
step(4, TOTAL, 'Installing the Chromium browser for crawling');
try {
  run('npx --yes playwright install chromium');
  ok('Chromium installed');
} catch {
  warn('Could not install Chromium automatically — run "npx playwright install chromium" later.');
}

// 5. Build the web UI
step(5, TOTAL, 'Building the web UI');
run('npm run build', join(ROOT, 'web'));
ok('Web UI built to web/dist');

// 6. Verify the claude CLI + prepare agent memory
step(6, TOTAL, 'Checking the Claude CLI & preparing local memory');
const claudeVersion = tryCmd('claude --version');
if (claudeVersion) {
  ok(`Claude CLI found — ${claudeVersion}`);
} else {
  warn('Claude CLI not found on PATH.');
  log(`    ${c.dim}Install it from https://claude.com/claude-code, then ensure "claude" is on your PATH.${c.reset}`);
  log(`    ${c.dim}FlowScout runs the agent on YOUR Claude subscription via this CLI.${c.reset}`);
}
const memoryDir = join(homedir(), '.claude', 'agent-memory', 'flowscout-journey-mapper');
if (!existsSync(memoryDir)) {
  mkdirSync(memoryDir, { recursive: true });
  ok('Created local agent-memory directory');
} else {
  ok('Local agent-memory directory present');
}

log(`\n${c.green}${c.bold}Setup complete.${c.reset}`);
log(`\nNext: ${c.bold}npm start${c.reset}  ${c.dim}— then open the printed http://127.0.0.1 address.${c.reset}\n`);
