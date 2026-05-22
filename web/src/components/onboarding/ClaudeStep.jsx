import { useCallback, useEffect, useRef, useState } from 'react';
import { getJSON, postJSON } from '../../lib/api.js';
import { Card, Button, Spinner, Badge } from '../ui.jsx';

export default function ClaudeStep({ onDone }) {
  const [status, setStatus] = useState(null);
  const [checking, setChecking] = useState(true);
  const [loggingIn, setLoggingIn] = useState(false);
  const [error, setError] = useState(null);

  // Keep the latest onDone without making `check` depend on it.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const check = useCallback(async () => {
    setChecking(true);
    setError(null);
    try {
      const s = await getJSON('/api/onboarding/claude');
      setStatus(s);
      onDoneRef.current(!!s.connected);
      return s;
    } catch (e) {
      setError(e.message);
      onDoneRef.current(false);
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  // While a sign-in is in flight, poll until connected (max 3 min).
  useEffect(() => {
    if (!loggingIn) return undefined;
    const poll = setInterval(async () => {
      const s = await check();
      if (s?.connected) setLoggingIn(false);
    }, 3000);
    const giveUp = setTimeout(() => setLoggingIn(false), 180_000);
    return () => {
      clearInterval(poll);
      clearTimeout(giveUp);
    };
  }, [loggingIn, check]);

  async function signIn() {
    setError(null);
    try {
      const r = await postJSON('/api/onboarding/claude/login');
      if (r.started) setLoggingIn(true);
      else setError(r.error || 'Could not start sign-in.');
    } catch (e) {
      setError(e.message);
    }
  }

  const connected = status?.connected;

  return (
    <Card className="space-y-4 p-5">
      <p className="text-sm leading-relaxed text-slate-400">
        FlowScout runs the agent on your own Claude subscription through the local{' '}
        <code className="rounded bg-slate-800 px-1 py-0.5 text-xs">claude</code> CLI — no
        API key, no extra billing.
      </p>

      {checking && !status && (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Spinner /> Checking your Claude connection…
        </div>
      )}

      {connected && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
          <div className="text-sm font-medium text-emerald-300">Claude connected</div>
          <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
            {status.email}
            {status.subscriptionType && (
              <Badge tone="emerald">{status.subscriptionType} plan</Badge>
            )}
          </div>
          {!status.subscription && (
            <div className="mt-2 text-xs text-amber-300">
              You&apos;re signed in with API billing rather than a Claude subscription —
              runs will be charged per token.
            </div>
          )}
        </div>
      )}

      {status && !connected && (
        <div className="space-y-3">
          <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
            {status.error || 'Not signed in to Claude yet.'}
          </div>
          <div className="flex items-center gap-3">
            <Button onClick={signIn} disabled={loggingIn}>
              {loggingIn ? (
                <>
                  <Spinner /> Waiting for sign-in…
                </>
              ) : (
                'Sign in to Claude'
              )}
            </Button>
            <Button variant="secondary" onClick={check} disabled={checking}>
              Re-check
            </Button>
          </div>
          <p className="text-xs text-slate-500">
            A browser window opens to claude.ai. If it doesn&apos;t, run{' '}
            <code className="rounded bg-slate-800 px-1 py-0.5">claude auth login</code> in a
            terminal, then click Re-check.
          </p>
        </div>
      )}

      {error && <div className="text-sm text-red-400">{error}</div>}
    </Card>
  );
}
