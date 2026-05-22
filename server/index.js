/**
 * FlowScout local server.
 * Serves the web UI, the REST API, and a WebSocket for live run events.
 * Binds to localhost only — nothing is exposed off this machine.
 */
import Fastify from 'fastify';
import fastifyStatic from '@fastify/static';
import fastifyWebsocket from '@fastify/websocket';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, DATA_DIR, checkEnvironment } from './system.js';
import onboardingRoutes from './onboarding.js';
import mcpRoutes from './mcp.js';
import runsRoutes, { attachRunSocket } from './runs.js';
import memoryRoutes from './memory.js';

const PORT = Number(process.env.FLOWSCOUT_PORT || 4317);
const HOST = '127.0.0.1';
const WEB_DIST = join(ROOT, 'web', 'dist');
const pkgVersion = '0.1.0';

const app = Fastify({ logger: false });

await app.register(fastifyWebsocket);

// --- API ---------------------------------------------------------------
app.get('/api/health', async () => ({ ok: true, app: 'flowscout', version: pkgVersion }));

app.get('/api/status', async () => {
  const env = await checkEnvironment();
  return { ...env, version: pkgVersion };
});

await app.register(onboardingRoutes);
await app.register(mcpRoutes);
await app.register(runsRoutes);
await app.register(memoryRoutes);

// Run artifacts (screenshots) — served read-only from the runs directory.
await app.register(fastifyStatic, {
  root: join(DATA_DIR, 'runs'),
  prefix: '/api/runs-files/',
  decorateReply: false,
});

// Live run events: /ws?runId=<id> streams that run's events.
app.register(async (scope) => {
  scope.get('/ws', { websocket: true }, (socket, req) => {
    const runId = new URL(req.url, 'http://localhost').searchParams.get('runId');
    if (!runId) {
      socket.send(JSON.stringify({ type: 'error', error: 'missing_runId' }));
      socket.close();
      return;
    }
    attachRunSocket(runId, socket);
  });
});

// --- Web UI ------------------------------------------------------------
if (existsSync(WEB_DIST)) {
  await app.register(fastifyStatic, { root: WEB_DIST, prefix: '/' });
  // SPA fallback: any non-API route serves index.html.
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api') || req.url.startsWith('/ws')) {
      return reply.code(404).send({ error: 'not_found' });
    }
    return reply.sendFile('index.html');
  });
} else {
  app.get('/', async (req, reply) => {
    reply.type('text/html').send(
      '<h1>FlowScout</h1><p>The web UI is not built yet. Run <code>npm run setup</code> (or <code>npm run build</code>), then restart.</p>',
    );
  });
}

try {
  await app.listen({ port: PORT, host: HOST });
  const url = `http://${HOST}:${PORT}`;
  process.stdout.write(
    `\n  FlowScout is running.\n  Open \x1b[1m\x1b[36m${url}\x1b[0m in your browser.\n\n`,
  );
} catch (err) {
  process.stderr.write(`Failed to start FlowScout server: ${err.message}\n`);
  process.exit(1);
}
