import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, StatusIcon } from '../components/ui.jsx';
import ClaudeStep from '../components/onboarding/ClaudeStep.jsx';
import McpStep from '../components/onboarding/McpStep.jsx';

const STEPS = [
  {
    id: 'claude',
    title: 'Connect Claude',
    subtitle: 'Your Claude subscription powers every run.',
    Component: ClaudeStep,
  },
  {
    id: 'notion',
    title: 'Link Notion',
    subtitle: 'Where FlowScout writes the journey document.',
    Component: McpStep,
    props: { service: 'notion' },
  },
  {
    id: 'figma',
    title: 'Link Figma',
    subtitle: 'Where FlowScout renders the flow diagram.',
    Component: McpStep,
    props: { service: 'figma' },
  },
];

export default function Onboarding() {
  const [current, setCurrent] = useState(0);
  const [done, setDone] = useState({});
  const navigate = useNavigate();

  const step = STEPS[current];
  const isLast = current === STEPS.length - 1;

  return (
    <div className="grid grid-cols-[200px_1fr] gap-8">
      <aside className="space-y-1">
        <h2 className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
          Setup
        </h2>
        {STEPS.map((s, i) => (
          <button
            key={s.id}
            onClick={() => setCurrent(i)}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition ${
              i === current
                ? 'bg-slate-800 text-slate-100'
                : 'text-slate-400 hover:bg-slate-800/50'
            }`}
          >
            <StatusIcon state={done[s.id] ? 'ok' : i === current ? 'active' : 'pending'} />
            <span>{s.title}</span>
          </button>
        ))}
      </aside>

      <section className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-100">{step.title}</h1>
          <p className="mt-1 text-sm text-slate-400">{step.subtitle}</p>
        </div>

        <step.Component
          {...(step.props || {})}
          onDone={(v) => setDone((d) => ({ ...d, [step.id]: v }))}
        />

        <div className="flex items-center justify-between border-t border-slate-800 pt-4">
          <Button
            variant="ghost"
            disabled={current === 0}
            onClick={() => setCurrent((c) => Math.max(0, c - 1))}
          >
            Back
          </Button>
          {isLast ? (
            <Button onClick={() => navigate('/')}>Finish setup</Button>
          ) : (
            <Button onClick={() => setCurrent((c) => c + 1)}>Next</Button>
          )}
        </div>
      </section>
    </div>
  );
}
