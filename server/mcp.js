/**
 * Onboarding — Notion & Figma integrations.
 * FlowScout writes its outputs through the official remote MCP servers.
 * We add them to the user's Claude config; the one-time OAuth happens
 * interactively in the `claude` CLI (`/mcp`) — it cannot be done headlessly.
 */
import { spawn } from 'node:child_process';
import { platform } from 'node:os';
import { claude } from './system.js';

export const SERVICES = {
  notion: {
    name: 'notion',
    label: 'Notion',
    url: 'https://mcp.notion.com/mcp',
    match: 'mcp.notion.com',
  },
  figma: {
    name: 'figma',
    label: 'Figma',
    url: 'https://mcp.figma.com/mcp',
    match: 'mcp.figma.com',
  },
};

/** Parse `claude mcp list` lines: "name: url (TRANSPORT) - STATUS". */
function parseMcpList(stdout) {
  const servers = [];
  for (const raw of stdout.split('\n')) {
    const line = raw.trim();
    const m = line.match(/^(.+?):\s+(\S+)(?:\s+\([^)]+\))?\s+-\s+(.+)$/);
    if (!m) continue;
    const [, name, url, status] = m;
    servers.push({ name, url, status: status.trim(), connected: /connected/i.test(status) });
  }
  return servers;
}

async function listServers() {
  const res = await claude(['mcp', 'list'], { timeout: 45_000 });
  if (!res.ok) return { ok: false, error: res.stderr?.trim() || 'Could not list MCP servers' };
  return { ok: true, servers: parseMcpList(res.stdout) };
}

function serviceState(servers, svc) {
  const found = servers.find((s) => s.url.includes(svc.match));
  if (!found) return { added: false, connected: false };
  return {
    added: true,
    connected: found.connected,
    status: found.status,
    serverName: found.name,
  };
}

/** Status of the Notion & Figma integrations. */
export async function getMcpStatus() {
  const list = await listServers();
  if (!list.ok) {
    return { error: list.error, notion: { added: false, connected: false }, figma: { added: false, connected: false } };
  }
  return {
    notion: serviceState(list.servers, SERVICES.notion),
    figma: serviceState(list.servers, SERVICES.figma),
  };
}

export default async function mcpRoutes(app) {
  app.get('/api/onboarding/mcp', async () => getMcpStatus());

  // Add a service's remote MCP server (user scope). Idempotent.
  app.post('/api/onboarding/mcp/add', async (req) => {
    const svc = SERVICES[req.body?.service];
    if (!svc) return { ok: false, error: 'Unknown service' };
    const res = await claude(
      ['mcp', 'add', '--scope', 'user', '--transport', 'http', svc.name, svc.url],
      { timeout: 30_000 },
    );
    const text = `${res.stdout || ''}\n${res.stderr || ''}`;
    const already = /already exists/i.test(text);
    return { ok: res.ok || already, alreadyExisted: already, output: text.trim() };
  });

  // Best-effort: open an interactive `claude` session so the user can run `/mcp`.
  app.post('/api/onboarding/mcp/open-terminal', async () => {
    try {
      if (platform() === 'darwin') {
        spawn(
          'osascript',
          ['-e', 'tell application "Terminal" to do script "claude"', '-e', 'tell application "Terminal" to activate'],
          { detached: true, stdio: 'ignore' },
        ).unref();
        return { opened: true };
      }
      return { opened: false, reason: 'unsupported_platform' };
    } catch (err) {
      return { opened: false, reason: String(err?.message || err) };
    }
  });
}
