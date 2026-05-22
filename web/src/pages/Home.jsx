import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getJSON } from '../lib/api.js';
import { Card, StatusIcon, Spinner, Button } from '../components/ui.jsx';

function Row({ state, label, detail }) {
  return (
    <div className="flex items-center justify-between border-b border-slate-800/70 px-5 py-3 last:border-0">
      <div className="flex items-center gap-3">
        <StatusIcon state={state} />
        <span className="text-sm text-slate-200">{label}</span>
      </div>
      <span className="text-xs text-slate-500">{detail}</span>
    </div>
  );
}

export default function Home() {
  const [status, setStatus] = useState(null);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    getJSON('/api/status').then(setStatus).catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-8">
      <section>
        <h1 className="text-2xl font-semibold text-slate-100">
          Map any product&apos;s user journey.
        </h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
          FlowScout logs into a product, explores it like a careful human, and turns what it
          finds into a FigJam flow diagram and a Notion document — running entirely on your
          machine and your own Claude subscription.
        </p>
      </section>

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          System status
        </h2>
        <Card>
          {error && <div className="px-5 py-4 text-sm text-red-400">{error}</div>}
          {!status && !error && (
            <div className="flex items-center gap-3 px-5 py-4 text-sm text-slate-400">
              <Spinner /> Checking your environment…
            </div>
          )}
          {status && (
            <>
              <Row state="ok" label="Node.js runtime" detail={status.node} />
              <Row
                state={status.claudeCli.present ? 'ok' : 'warn'}
                label="Claude CLI"
                detail={status.claudeCli.present ? status.claudeCli.version : 'not found on PATH'}
              />
              <Row
                state={status.agentDefinition.exists ? 'ok' : 'warn'}
                label="FlowScout agent definition"
                detail={status.agentDefinition.exists ? 'bundled' : 'missing'}
              />
              <Row
                state={status.memoryDir.exists ? 'ok' : 'warn'}
                label="Local memory"
                detail={status.memoryDir.exists ? 'ready' : 'not created'}
              />
            </>
          )}
        </Card>
      </section>

      <section className="flex flex-wrap items-center gap-3">
        <Button onClick={() => navigate('/run')}>Start a journey map</Button>
        <Button variant="secondary" onClick={() => navigate('/onboarding')}>
          Onboarding
        </Button>
        <span className="text-sm text-slate-500">
          New here? Run onboarding first to connect Claude, Notion, and Figma.
        </span>
      </section>
    </div>
  );
}
