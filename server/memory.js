/**
 * memory — read-only view of the FlowScout agent's local memory store
 * (~/.claude/agent-memory/flowscout-journey-mapper/), surfaced in the UI.
 */
import { readdirSync, readFileSync, existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { MEMORY_DIR } from './system.js';

const isMemoryFile = (f) => /^[\w.-]+\.md$/.test(f);

function frontmatter(text) {
  const fm = {};
  const block = text.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (block) {
    for (const line of block[1].split('\n')) {
      const m = line.match(/^(\w+):\s*(.+)$/);
      if (m) fm[m[1]] = m[2].trim();
    }
  }
  const typeM = text.match(/^\s*type:\s*(\w+)/m);
  if (typeM) fm.type = typeM[1];
  return fm;
}

export default async function memoryRoutes(app) {
  app.get('/api/memory', async () => {
    if (!existsSync(MEMORY_DIR)) {
      return { exists: false, dir: MEMORY_DIR, files: [] };
    }
    const names = readdirSync(MEMORY_DIR).filter(isMemoryFile);
    const files = names
      .filter((n) => n !== 'MEMORY.md')
      .map((name) => {
        const path = join(MEMORY_DIR, name);
        const text = readFileSync(path, 'utf8');
        const fm = frontmatter(text);
        return {
          name,
          size: statSync(path).size,
          description: fm.description || null,
          type: fm.type || null,
        };
      });
    const hasIndex = names.includes('MEMORY.md');
    return { exists: true, dir: MEMORY_DIR, hasIndex, files };
  });

  app.get('/api/memory/:file', async (req, reply) => {
    const file = req.params.file;
    if (!isMemoryFile(file)) return reply.code(400).send({ error: 'bad_name' });
    const path = join(MEMORY_DIR, file);
    if (!existsSync(path)) return reply.code(404).send({ error: 'not_found' });
    return { name: file, content: readFileSync(path, 'utf8') };
  });
}
