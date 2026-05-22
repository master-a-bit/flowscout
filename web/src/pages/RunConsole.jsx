import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { getJSON, postJSON } from '../lib/api.js';
import { Card, Button, Field, TextInput, Textarea, Spinner } from '../components/ui.jsx';

const MODES = [
  { id: 'A', label: 'Single account', desc: 'Map one product with one login.' },
  { id: 'B', label: 'Multiple personas', desc: 'Compare roles — e.g. teacher vs. student.' },
  { id: 'C', label: 'Concept', desc: 'Design a flow from a spec — no live product.' },
];

const DEPTHS = [
  {
    id: 'stop',
    label: 'Stop before any submission',
    desc: 'Map every action button, but never submit, buy, or change anything.',
  },
  {
    id: 'complete',
    label: 'Complete core actions',
    desc: 'Finish practice tests and lessons to map result flows. No purchases or settings changes.',
  },
  {
    id: 'full',
    label: 'Full exploration',
    desc: 'Also explore settings and billing flows. Never deletes the account.',
  },
];

function Check({ checked, onChange, label }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm text-slate-200">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 accent-amber-400"
      />
      {label}
    </label>
  );
}

const blankPersona = () => ({ role: '', id: '', password: '' });

export default function RunConsole() {
  const navigate = useNavigate();
  const [mode, setMode] = useState('A');
  const [url, setUrl] = useState('');
  const [needsLogin, setNeedsLogin] = useState(true);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [personas, setPersonas] = useState([blankPersona(), blankPersona()]);
  const [conceptName, setConceptName] = useState('');
  const [spec, setSpec] = useState('');
  const [figma, setFigma] = useState(true);
  const [notion, setNotion] = useState(true);
  const [actionDepth, setActionDepth] = useState('complete');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [activeRunId, setActiveRunId] = useState(null);
  const [claudeOk, setClaudeOk] = useState(null);

  useEffect(() => {
    getJSON('/api/onboarding/claude')
      .then((s) => setClaudeOk(!!s.connected))
      .catch(() => setClaudeOk(false));
  }, []);

  function setPersona(i, field, val) {
    setPersonas((ps) => ps.map((p, idx) => (idx === i ? { ...p, [field]: val } : p)));
  }

  async function submit(e) {
    e.preventDefault();
    setError(null);
    setActiveRunId(null);
    setSubmitting(true);
    try {
      let payload = { mode, outputs: { figma, notion }, notes: notes.trim() };
      if (mode === 'C') {
        payload = { ...payload, conceptName: conceptName.trim(), spec: spec.trim() };
      } else {
        payload = { ...payload, url: url.trim(), actionDepth };
        if (mode === 'B') {
          payload.personas = personas
            .filter((p) => p.id.trim())
            .map((p) => ({ role: p.role.trim(), id: p.id.trim(), password: p.password }));
        } else {
          payload.credentials = needsLogin ? { id: loginId.trim(), password } : null;
        }
      }
      const r = await postJSON('/api/runs', payload);
      navigate(`/run/${r.runId}`);
    } catch (err) {
      if (err.status === 409 && err.data?.runId) setActiveRunId(err.data.runId);
      setError(err.message);
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-100">New journey map</h1>
        <p className="mt-1 text-sm text-slate-400">
          FlowScout explores the product and renders the journey to FigJam and Notion.
        </p>
      </div>

      {claudeOk === false && (
        <Card className="border-amber-500/30 bg-amber-500/10 px-5 py-3 text-sm text-amber-200">
          Claude isn&apos;t connected yet.{' '}
          <Link to="/onboarding" className="underline">
            Finish onboarding
          </Link>{' '}
          before starting a run.
        </Card>
      )}

      <div className="grid grid-cols-3 gap-3">
        {MODES.map((m) => (
          <button
            key={m.id}
            onClick={() => setMode(m.id)}
            className={`rounded-xl border p-4 text-left transition ${
              mode === m.id
                ? 'border-amber-400/50 bg-amber-400/5'
                : 'border-slate-800 hover:border-slate-700'
            }`}
          >
            <div className="text-sm font-medium text-slate-100">{m.label}</div>
            <div className="mt-0.5 text-xs text-slate-500">{m.desc}</div>
          </button>
        ))}
      </div>

      <form onSubmit={submit} className="space-y-6">
        {/* --- Mode-specific inputs --- */}
        {mode === 'C' ? (
          <Card className="space-y-5 p-5">
            <Field label="Product / feature name" hint="What you're designing the flow for.">
              <TextInput
                placeholder="e.g. Team onboarding wizard"
                value={conceptName}
                onChange={(e) => setConceptName(e.target.value)}
              />
            </Field>
            <Field label="Requirements / spec" hint="The more detail, the more faithful the proposed flow.">
              <Textarea
                rows={8}
                required
                placeholder="Describe the product or feature, its users, and what should happen…"
                value={spec}
                onChange={(e) => setSpec(e.target.value)}
              />
            </Field>
          </Card>
        ) : (
          <Card className="space-y-5 p-5">
            <Field label="Product URL" hint="The page FlowScout should open and explore.">
              <TextInput
                type="url"
                required
                placeholder="https://app.example.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
              />
            </Field>

            {mode === 'A' && (
              <div className="space-y-3">
                <Check
                  checked={needsLogin}
                  onChange={setNeedsLogin}
                  label="This product needs a login"
                />
                {needsLogin && (
                  <div className="grid grid-cols-2 gap-4 rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                    <Field label="Username / email">
                      <TextInput
                        autoComplete="off"
                        value={loginId}
                        onChange={(e) => setLoginId(e.target.value)}
                      />
                    </Field>
                    <Field label="Password">
                      <TextInput
                        type="password"
                        autoComplete="off"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                    </Field>
                    <p className="col-span-2 text-xs text-slate-500">
                      Credentials go straight to the local agent process — never saved to
                      disk or logs. Use a test account where possible.
                    </p>
                  </div>
                )}
              </div>
            )}

            {mode === 'B' && (
              <div className="space-y-3">
                <div className="text-sm font-medium text-slate-200">
                  Personas <span className="text-slate-500">(one credential set per role)</span>
                </div>
                {personas.map((p, i) => (
                  <div key={i} className="space-y-3 rounded-lg border border-slate-800 bg-slate-950/60 p-4">
                    <div className="flex items-center gap-3">
                      <TextInput
                        placeholder="Role label — e.g. Teacher"
                        value={p.role}
                        onChange={(e) => setPersona(i, 'role', e.target.value)}
                      />
                      {personas.length > 2 && (
                        <button
                          type="button"
                          onClick={() => setPersonas((ps) => ps.filter((_, idx) => idx !== i))}
                          className="shrink-0 text-xs text-slate-500 hover:text-red-400"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <TextInput
                        autoComplete="off"
                        placeholder="Username / email"
                        value={p.id}
                        onChange={(e) => setPersona(i, 'id', e.target.value)}
                      />
                      <TextInput
                        type="password"
                        autoComplete="off"
                        placeholder="Password"
                        value={p.password}
                        onChange={(e) => setPersona(i, 'password', e.target.value)}
                      />
                    </div>
                  </div>
                ))}
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setPersonas((ps) => [...ps, blankPersona()])}
                >
                  Add persona
                </Button>
              </div>
            )}
          </Card>
        )}

        {/* --- Common options --- */}
        <Card className="space-y-5 p-5">
          <div>
            <div className="mb-2 text-sm font-medium text-slate-200">Deliverables</div>
            <div className="flex gap-6">
              <Check checked={figma} onChange={setFigma} label="FigJam flow diagram" />
              <Check checked={notion} onChange={setNotion} label="Notion document" />
            </div>
          </div>

          {mode !== 'C' && (
            <div>
              <div className="mb-2 text-sm font-medium text-slate-200">How far should it go?</div>
              <div className="space-y-2">
                {DEPTHS.map((d) => (
                  <label
                    key={d.id}
                    className={`flex cursor-pointer gap-3 rounded-lg border p-3 transition ${
                      actionDepth === d.id
                        ? 'border-amber-400/50 bg-amber-400/5'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="depth"
                      checked={actionDepth === d.id}
                      onChange={() => setActionDepth(d.id)}
                      className="mt-0.5 h-4 w-4 accent-amber-400"
                    />
                    <span>
                      <span className="block text-sm text-slate-200">{d.label}</span>
                      <span className="block text-xs text-slate-500">{d.desc}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <Field label="Notes for the agent (optional)" hint="Anything specific to focus on or avoid.">
            <Textarea
              rows={3}
              placeholder="e.g. Focus on the checkout flow; skip the blog."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>
        </Card>

        {error && (
          <div className="text-sm text-red-400">
            {error}{' '}
            {activeRunId && (
              <Link to={`/run/${activeRunId}`} className="underline">
                View the run in progress
              </Link>
            )}
          </div>
        )}

        <div className="flex items-center gap-3">
          <Button type="submit" disabled={submitting}>
            {submitting ? (
              <>
                <Spinner /> Starting…
              </>
            ) : (
              'Start mapping'
            )}
          </Button>
          <span className="text-xs text-slate-500">
            Runs take roughly 5–20 minutes depending on the product.
          </span>
        </div>
      </form>
    </div>
  );
}
