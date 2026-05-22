import { useEffect, useState } from 'react';
import { getJSON } from '../lib/api.js';
import { Card, Badge, Spinner } from '../components/ui.jsx';

const TYPE_TONE = { user: 'amber', feedback: 'emerald', project: 'slate', reference: 'slate' };

export default function Memory() {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState('MEMORY.md');
  const [content, setContent] = useState(null);
  const [loadingContent, setLoadingContent] = useState(false);

  useEffect(() => {
    getJSON('/api/memory')
      .then((d) => {
        setData(d);
        if (d.exists && !d.hasIndex && d.files[0]) setSelected(d.files[0].name);
      })
      .catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!data?.exists) return;
    setLoadingContent(true);
    getJSON(`/api/memory/${selected}`)
      .then((r) => setContent(r.content))
      .catch(() => setContent('Could not load this file.'))
      .finally(() => setLoadingContent(false));
  }, [selected, data]);

  const empty = data?.exists && !data.hasIndex && data.files.length === 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">Agent memory</h1>
        <p className="mt-1 text-sm text-slate-400">
          What FlowScout has learned across runs — product route maps, preferences, and
          lessons. Stored locally on this machine.
        </p>
      </div>

      {error && <div className="text-sm text-red-400">{error}</div>}

      {data && !data.exists && (
        <Card className="px-5 py-8 text-center text-sm text-slate-400">
          No memory directory yet — it&apos;s created on first run.
        </Card>
      )}

      {empty && (
        <Card className="px-5 py-8 text-center text-sm text-slate-400">
          Memory is empty. FlowScout will start recording what it learns after your first run.
        </Card>
      )}

      {data?.exists && !empty && (
        <div className="grid grid-cols-[240px_1fr] gap-6">
          <aside className="space-y-1">
            {data.hasIndex && (
              <button
                onClick={() => setSelected('MEMORY.md')}
                className={`w-full rounded-lg px-3 py-2 text-left text-sm transition ${
                  selected === 'MEMORY.md'
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/50'
                }`}
              >
                Index
              </button>
            )}
            {data.files.map((f) => (
              <button
                key={f.name}
                onClick={() => setSelected(f.name)}
                className={`w-full rounded-lg px-3 py-2 text-left transition ${
                  selected === f.name
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2">
                  {f.type && <Badge tone={TYPE_TONE[f.type] || 'slate'}>{f.type}</Badge>}
                  <span className="truncate text-sm">{f.name.replace(/\.md$/, '')}</span>
                </div>
                {f.description && (
                  <div className="mt-0.5 truncate text-xs text-slate-500">{f.description}</div>
                )}
              </button>
            ))}
          </aside>

          <Card className="p-5">
            {loadingContent ? (
              <div className="flex items-center gap-2 text-sm text-slate-400">
                <Spinner /> Loading…
              </div>
            ) : (
              <pre className="overflow-x-auto whitespace-pre-wrap font-mono text-xs leading-relaxed text-slate-300">
                {content}
              </pre>
            )}
          </Card>
        </div>
      )}
    </div>
  );
}
