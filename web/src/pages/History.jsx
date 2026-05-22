import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { getJSON } from '../lib/api.js';
import { Card, Badge, Spinner } from '../components/ui.jsx';

const TONE = { running: 'amber', completed: 'emerald', failed: 'red', stopped: 'slate' };

function when(iso) {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export default function History() {
  const [runs, setRuns] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    getJSON('/api/runs')
      .then((d) => setRuns(d.runs))
      .catch((e) => setError(e.message));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">Run history</h1>
        <p className="mt-1 text-sm text-slate-400">Every journey map FlowScout has produced on this machine.</p>
      </div>

      {error && <div className="text-sm text-red-400">{error}</div>}

      {!runs && !error && (
        <div className="flex items-center gap-2 text-sm text-slate-400">
          <Spinner /> Loading…
        </div>
      )}

      {runs && runs.length === 0 && (
        <Card className="px-5 py-8 text-center text-sm text-slate-400">
          No runs yet.{' '}
          <Link to="/run" className="text-amber-300 underline">
            Start your first journey map
          </Link>
          .
        </Card>
      )}

      {runs && runs.length > 0 && (
        <div className="space-y-2">
          {runs.map((r) => (
            <Link key={r.id} to={`/run/${r.id}`}>
              <Card className="flex items-center gap-4 px-5 py-3 transition hover:border-slate-700">
                <Badge tone={TONE[r.status] || 'slate'}>{r.status}</Badge>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-slate-200">{r.url || `Run ${r.id}`}</div>
                  {r.summary && (
                    <div className="truncate text-xs text-slate-500">{r.summary}</div>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-2 text-xs text-slate-500">
                  {r.artifacts?.figma && <span title="FigJam diagram">◈ FigJam</span>}
                  {r.artifacts?.notion && <span title="Notion document">▣ Notion</span>}
                  <span>{when(r.startedAt)}</span>
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
