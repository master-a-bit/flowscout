/**
 * Onboarding — Claude subscription connection.
 * FlowScout runs the agent on the user's own Claude subscription via the
 * `claude` CLI, so onboarding's first job is confirming that CLI is signed in.
 */
import { spawn } from 'node:child_process';
import { claude } from './system.js';

/** Read the Claude CLI auth status. Never throws. */
export async function getClaudeStatus() {
  const res = await claude(['auth', 'status', '--json'], { timeout: 15_000 });
  if (!res.ok) {
    return { connected: false, error: res.stderr?.trim() || 'Claude CLI unavailable' };
  }
  let s;
  try {
    s = JSON.parse(res.stdout.trim());
  } catch {
    return { connected: false, error: 'Could not read Claude auth status' };
  }
  return {
    connected: !!s.loggedIn,
    subscription: s.authMethod === 'claude.ai', // false ⇒ signed in with API billing
    authMethod: s.authMethod || null,
    subscriptionType: s.subscriptionType || null,
    email: s.email || null,
  };
}

export default async function onboardingRoutes(app) {
  // Current Claude connection status.
  app.get('/api/onboarding/claude', async () => getClaudeStatus());

  // Kick off interactive sign-in. `claude auth login` opens a browser and runs
  // its own loopback callback server; we spawn it detached and let the UI poll.
  app.post('/api/onboarding/claude/login', async () => {
    try {
      const child = spawn('claude', ['auth', 'login', '--claudeai'], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
      return { started: true };
    } catch (err) {
      return { started: false, error: String(err?.message || err) };
    }
  });
}
