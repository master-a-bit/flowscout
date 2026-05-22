import { Routes, Route, Navigate, NavLink } from 'react-router-dom';
import Home from './pages/Home.jsx';
import Onboarding from './pages/Onboarding.jsx';
import RunConsole from './pages/RunConsole.jsx';
import RunView from './pages/RunView.jsx';
import History from './pages/History.jsx';
import Memory from './pages/Memory.jsx';

const NAV = [
  { to: '/', label: 'Home', end: true },
  { to: '/run', label: 'Run' },
  { to: '/history', label: 'History' },
  { to: '/memory', label: 'Memory' },
  { to: '/onboarding', label: 'Onboarding' },
];

function Header() {
  return (
    <header className="border-b border-slate-800/80">
      <div className="mx-auto flex max-w-4xl items-center gap-6 px-6 py-4">
        <div className="flex items-center gap-3">
          <span className="text-xl" aria-hidden>🧭</span>
          <div>
            <div className="font-semibold leading-tight text-slate-100">FlowScout</div>
            <div className="text-xs text-slate-500">Autonomous product-journey cartographer</div>
          </div>
        </div>
        <nav className="ml-auto flex gap-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className={({ isActive }) =>
                `rounded-lg px-3 py-1.5 text-sm transition ${
                  isActive
                    ? 'bg-slate-800 text-slate-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`
              }
            >
              {n.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </header>
  );
}

export default function App() {
  return (
    <div className="min-h-full">
      <Header />
      <main className="mx-auto max-w-4xl px-6 py-10">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/run" element={<RunConsole />} />
          <Route path="/run/:id" element={<RunView />} />
          <Route path="/history" element={<History />} />
          <Route path="/memory" element={<Memory />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
