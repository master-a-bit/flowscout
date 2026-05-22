import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { getJSON, postJSON } from '../lib/api.js';
import { Card, Button, Spinner, Badge } from '../components/ui.jsx';

const STATUS_TONE = {
  running: 'amber',
  completed: 'emerald',
  failed: 'red',
  stopped: 'slate',
};

const URL_SPLIT = /(https?:\/\/[^\s)<>"']+)/g;

/** Render text with bare URLs turned into clickable links. */
function Linkify({ text }) {
  return String(text || '')
    .split(URL_SPLIT)
    .map((part, i) =>
      /^https?:\/\//.test(part) ? (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noreferrer"
          className="break-all text-amber-300 underline underline-offset-2 hover:text-amber-200"
        >
          {part}
        </a>
      ) : (
        part
      ),
    );
}

const stripResult = (t) =>
  String(t || '').replace(/<FLOWSCOUT_RESULT>[\s\S]*?<\/FLOWSCOUT_RESULT>/g, '').trim();

/** A human label for an artifact button, derived from the URL. */
function artifactLabel(url = '') {
  if (/figma\.com/.test(url)) return 'Open FigJam diagram';
  if (/notion\.so/.test(url)) return 'Open Notion document';
  if (/docs\.google\.com/.test(url)) return 'Open Google Doc';
  return 'Open document';
}

function toolGlyph(tool = '') {
  if (tool === 'Bash') return '❯';
  if (tool === 'Write' || tool === 'Edit') return '✎';
  if (tool === 'Read') return '▤';
  if (tool === 'WebFetch' || tool === 'WebSearch') return '🔎';
  if (tool.startsWith('mcp__')) return '⚙';
  return '•';
}

function prettyTool(tool = '') {
  if (tool.startsWith('mcp__')) {
    const parts = tool.split('__');
    return parts[parts.length - 1].replace(/_/g, ' ');
  }
  return tool;
}

function EventRow({ ev }) {
  if (ev.kind === 'status') {
    return <div className="py-1 text-xs uppercase tracking-wider text-slate-600">Run started</div>;
  }
  if (ev.kind === 'error') {
    return (
      <div className="rounded border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-300">
        {ev.message}
      </div>
    );
  }
  if (ev.kind === 'text') {
    const text = stripResult(ev.text);
    if (!text) return null;
    return (
      <div className="border-l-2 border-slate-700 py-1 pl-3 text-sm leading-relaxed whitespace-pre-wrap text-slate-300">
        <Linkify text={text} />
      </div>
    );
  }
  if (ev.kind === 'tool') {
    return (
      <div className="flex items-baseline gap-2 py-0.5 text-sm">
        <span className="text-slate-600" aria-hidden>
          {toolGlyph(ev.tool)}
        </span>
        <span className="font-medium text-amber-300/90">{prettyTool(ev.tool)}</span>
        {ev.summary && (
          <span className="truncate font-mono text-xs text-slate-500">{ev.summary}</span>
        )}
      </div>
    );
  }
  return null;
}

function ResultPanel({ detail }) {
  const { artifacts = {}, summary, coverage, error, status, screenshots = [] } = detail;
  return (
    <div className="space-y-5">
      {(artifacts.figma || artifacts.notion) && (
        <Card className="p-5">
          <div className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Deliverables
          </div>
          <div className="flex flex-wrap gap-3">
            {artifacts.figma && (
              <a href={artifacts.figma} target="_blank" rel="noreferrer">
                <Button>{artifactLabel(artifacts.figma)} ↗</Button>
              </a>
            )}
            {artifacts.notion && (
              <a href={artifacts.notion} target="_blank" rel="noreferrer">
                <Button variant="secondary">{artifactLabel(artifacts.notion)} ↗</Button>
              </a>
            )}
          </div>
        </Card>
      )}

      {summary && (
        <Card className="p-5">
          <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Summary
          </div>
          <p className="text-sm leading-relaxed text-slate-300">
            <Linkify text={summary} />
          </p>
          {coverage && (
            <p className="mt-2 text-xs text-slate-500">Coverage estimate: {coverage}</p>
          )}
        </Card>
      )}

      {status === 'failed' && error && (
        <Card className="border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">{error}</Card>
      )}

      {screenshots.length > 0 && (
        <div>
          <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            Screenshots ({screenshots.length})
          </div>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4">
            {screenshots.map((src) => (
              <a key={src} href={src} target="_blank" rel="noreferrer">
                <img
                  src={src}
                  alt="screen capture"
                  className="aspect-video w-full rounded-lg border border-slate-800 object-cover transition hover:border-amber-400/50"
                />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RunView() {
  const { id } = useParams();
  const [detail, setDetail] = useState(null);
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('running');
  const [stopping, setStopping] = useState(false);
  const logRef = useRef(null);
  const seen = useRef(new Set());

  const refreshDetail = () =>
    getJSON(`/api/runs/${id}`)
      .then((d) => {
        setDetail(d);
        setStatus(d.status);
      })
      .catch(() => {});

  useEffect(() => {
    refreshDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    seen.current = new Set();
    setEvents([]);
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws?runId=${id}`);
    ws.onmessage = (m) => {
      let msg;
      try {
        msg = JSON.parse(m.data);
      } catch {
        return;
      }
      if (msg.type === 'init') {
        setStatus(msg.run.status);
      } else if (msg.type === 'event') {
        const e = msg.event;
        if (seen.current.has(e.seq)) return;
        seen.current.add(e.seq);
        setEvents((prev) => [...prev, e]);
        if (e.kind === 'status') setStatus('running');
      } else if (msg.type === 'end') {
        setStatus(msg.status);
        refreshDetail();
      }
    };
    return () => ws.close();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [events]);

  async function stop() {
    setStopping(true);
    try {
      await postJSON(`/api/runs/${id}/stop`);
    } catch {
      /* ignore */
    }
  }

  const running = status === 'running';
  const url = detail?.input?.url;
  const logEvents = events.filter((e) => e.kind !== 'result');

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold text-slate-100">Journey map</h1>
            <Badge tone={STATUS_TONE[status] || 'slate'}>{status}</Badge>
            {running && <Spinner />}
          </div>
          <div className="mt-1 text-sm text-slate-500">
            {url ? <span className="break-all">{url}</span> : `Run ${id}`}
          </div>
        </div>
        <div className="flex shrink-0 gap-2">
          {running && (
            <Button variant="danger" onClick={stop} disabled={stopping}>
              {stopping ? 'Stopping…' : 'Stop'}
            </Button>
          )}
          <Link to="/run">
            <Button variant="secondary">New run</Button>
          </Link>
        </div>
      </div>

      {!running && detail && <ResultPanel detail={detail} />}

      <div>
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Activity
        </div>
        <Card className="p-0">
          <div ref={logRef} className="max-h-[26rem] space-y-1.5 overflow-y-auto p-4">
            {logEvents.length === 0 && (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Spinner /> Waiting for the agent to start…
              </div>
            )}
            {logEvents.map((e) => (
              <EventRow key={e.seq} ev={e} />
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
