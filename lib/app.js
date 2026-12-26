// Puts the parts together. Takes its settings as an argument, so tests can run
// several copies side by side.

import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApi } from './api.js';
import { openDb } from './factory/db.js';
import { Factory } from './factory/factory.js';
import { News } from './factory/news.js';
import { geminiClient } from './gemini.js';
import { proxyWarning } from './http.js';
import { Breaker, Llm, onFreeTier, usesGemini } from './llm.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const SEED = join(ROOT, 'seed', 'factory.db');

const HEADERS = {
  'content-security-policy':
    "default-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'permissions-policy': 'camera=(), geolocation=(), microphone=(self)',
};
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};
const PAGES = { '/': 'index.html', '/factory': 'factory.html', '/refunds': 'refunds.html' };

async function serveFile(res, path) {
  const file = normalize(join(PUBLIC, PAGES[path] ?? path));
  if (!file.startsWith(PUBLIC + sep)) return res.writeHead(404).end('Not found');
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-cache' }).end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
}

// A new install starts from the saved snapshot if there is one, so drills and
// past runs survive on hosts that wipe the disk. See scripts/snapshot.js.
function seedDatabase({ dbPath: path, standIn }) {
  if (standIn || path === ':memory:' || existsSync(path) || !existsSync(SEED)) return;
  mkdirSync(dirname(path), { recursive: true });
  copyFileSync(SEED, path);
}

export function createApp(config, { live, factoryLlm, news = usesGemini() ? new News() : null, runnerOptions } = {}) {
  seedDatabase(config);
  const db = openDb(config.dbPath);
  // Two separate clients, so trouble in the factory cannot pause live calls. A
  // live call gets one short try, because the browser can speak a scripted line
  // at once and a phone call cannot wait for a retry.
  let clients;
  const gemini = (options) => (usesGemini() ? geminiClient({ ...options, perMinute: onFreeTier() ? config.geminiPerMinute : 0 }) : undefined);
  const lazy = () => (clients ??= {
    live: live ?? new Llm({ client: gemini({ timeout: 15_000 }), timeout: 15_000, maxRetries: 0, breaker: new Breaker({ coolMs: 30_000 }) }),
    factory: factoryLlm ?? new Llm({ client: gemini({ timeout: 300_000 }), timeout: 300_000, maxRetries: 1 }),
  });
  const { runBudget, dailyBudget, drillsPerRun, everyHours, askFirst } = config;
  const factory = new Factory({ db, llm: { ask: (o) => lazy().factory.ask(o) }, runBudget, dailyBudget, drillsPerRun, everyHours, askFirst, news, runnerOptions });
  const api = createApi({ db, factory, live: { ask: (o) => lazy().live.ask(o) }, config });

  let warned = false;
  const server = createServer(async (req, res) => {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    let url;
    let path;
    try {
      url = new URL(req.url, 'http://localhost');
      path = decodeURIComponent(url.pathname);
    } catch {
      return res.writeHead(400).end('Bad request');
    }
    if (path === '/healthz') return res.writeHead(200).end('ok');
    if (!warned) {
      const warning = proxyWarning(req, config.proxyHops);
      if (warning) console.warn(warning);
      warned = Boolean(warning);
    }
    if (path.startsWith('/api/')) return api(req, res, url);
    return serveFile(res, path);
  });
  return { server, db, factory };
}
