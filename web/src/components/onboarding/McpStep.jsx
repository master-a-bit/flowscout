import { useCallback, useEffect, useRef, useState } from 'react';
import { getJSON, postJSON } from '../../lib/api.js';
import { Card, Button, Spinner } from '../ui.jsx';

const COPY = {
  notion: {
    label: 'Notion',
    blurb: 'FlowScout writes the structured journey document into your Notion workspace.',
  },
  figma: {
    label: 'Figma',
    blurb: 'FlowScout renders the user-flow diagram into a FigJam board.',
  },
};

export default function McpStep({ service, onDone }) {
  const copy = COPY[service];
  const [state, setState] = useState(null); // { added, connected, status }
  const [busy, setBusy] = useState('check'); // 'check' | 'add' | null
  const [error, setError] = useState(null);
  const [skipped, setSkipped] = useState(false);

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const refresh = useCallback(async () => {
    setBusy('check');
    setError(null);
    try {
      const data = await getJSON('/api/onboarding/mcp');
      const s = data[service] || {};
      setState(s);
      onDoneRef.current(!!s.connected);
      if (data.error) setError(data.error);
      return s;
    } catch (e) {
      setError(e.message);
      return null;
    } finally {
      setBusy(null);
    }
  }, [service]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function add() {
    setBusy('add');
    setError(null);
    try {
      const r = await postJSON('/api/onboarding/mcp/add', { service });
      if (!r.ok) setError(r.error || r.output || 'Could not add the integration.');
      await refresh();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(null);
    }
  }

  async function openTerminal() {
    setError(null);
    try {
      const r = await postJSON('/api/onboarding/mcp/open-terminal');
      if (!r.opened) {
        setError('Could not open a terminal automatically — open one yourself and run `claude`.');
      }
    } catch (e) {
      setError(e.message);
    }
  }

  function skip() {
    setSkipped(true);
    onDoneRef.current(true);
  }

  const connected = state?.connected;
  const added = state?.added;

  return (
    <Card className="space-y-4 p-5">
      <p className="text-sm leading-relaxed text-slate-400">{copy.blurb}</p>

      {busy === 'check' && !state && (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Spinner /> Checking {copy.label}…
        </div>
      )}

      {connected && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          {copy.label} connected and authorized.
        </div>
      )}

      {state && !connected && (
        <div className="space-y-4">
          {!added ? (
            <div className="space-y-3">
              <p className="text-sm text-slate-400">
                The {copy.label} integration isn&apos;t added yet.
              </p>
              <Button onClick={add} disabled={busy === 'add'}>
                {busy === 'add' ? (
                  <>
                    <Spinner /> Adding…
                  </>
                ) : (
                  `Add ${copy.label}`
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
                {copy.label} is added but needs a one-time authorization.
              </div>
              <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-400">
                <li>
                  Open a terminal and run{' '}
                  <code className="rounded bg-slate-800 px-1 py-0.5">claude</code>
                </li>
                <li>
                  Type <code className="rounded bg-slate-800 px-1 py-0.5">/mcp</code>, choose{' '}
                  <span className="text-slate-200">{service}</span>, and approve in the browser
                </li>
                <li>
                  Come back and click <span className="text-slate-200">Verify</span>
                </li>
              </ol>
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={openTerminal}>
                  Open a terminal with Claude
                </Button>
                <Button onClick={refresh} disabled={busy === 'check'}>
                  {busy === 'check' ? (
                    <>
                      <Spinner /> Verifying…
                    </>
                  ) : (
                    'Verify'
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {error && <div className="text-sm text-red-400">{error}</div>}

      {!connected && !skipped && (
        <button
          onClick={skip}
          className="text-xs text-slate-500 underline underline-offset-2 hover:text-slate-300"
        >
          Skip {copy.label} for now
        </button>
      )}
      {skipped && !connected && (
        <div className="text-xs text-slate-500">
          Skipped — you can connect {copy.label} later from this page.
        </div>
      )}
    </Card>
  );
}
