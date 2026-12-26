// Small HTTP helpers: replies, body limits, who is calling, and how often.

import { createHash, timingSafeEqual } from 'node:crypto';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }).end(JSON.stringify(body));
}

export async function readJson(req, max = 32_000) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > max) throw new HttpError(413, 'The request was too large.');
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'The request was not valid JSON.');
  }
}

const forwardedFor = (req) => String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean);

// Counts back from the server through the proxies we trust. Anything further
// out was written by the visitor and could say anything.
export function visitorOf(req, proxyHops) {
  const chain = [...forwardedFor(req), req.socket.remoteAddress ?? 'unknown'];
  return chain[Math.max(0, chain.length - 1 - proxyHops)];
}

// Hosts rarely say how many proxies they use. With PROXY_HOPS too low, everyone
// looks like the same visitor and they all share one limit.
export function proxyWarning(req, proxyHops) {
  const seen = forwardedFor(req).length;
  if (seen <= proxyHops) return null;
  return `A request passed through ${seen} ${seen === 1 ? 'proxy' : 'proxies'}, but PROXY_HOPS is ${proxyHops}, so visitors may be sharing one limit. If that was an ordinary visit, set PROXY_HOPS=${seen}.`;
}

const DAY_MS = 86_400_000;

export function makeLimiter({ perVisitor, perDay, windowMs = 600_000, now = Date.now }) {
  const visitors = new Map();
  let day = { start: now(), count: 0 };
  return (visitor) => {
    const t = now();
    if (t - day.start > DAY_MS) day = { start: t, count: 0 };
    if (visitors.size > 5000) visitors.clear();
    const recent = (visitors.get(visitor) ?? []).filter((x) => t - x < windowMs);
    if (recent.length >= perVisitor || day.count >= perDay) return false;
    recent.push(t);
    visitors.set(visitor, recent);
    day.count += 1;
    return true;
  };
}

// Browsers always send Origin on a cross-site POST, so another web page cannot
// press buttons here on someone's behalf.
export function sameOrigin(req) {
  const { origin, host } = req.headers;
  if (!origin) return true;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_NAMES = new Set(['localhost', '127.0.0.1', '[::1]']);
const digest = (text) => createHash('sha256').update(text).digest();

// With OPERATOR_KEY set, only its holder can start runs or publish. Without it,
// only someone using this computer directly can.
export function isOperator(req, key) {
  if (key) return timingSafeEqual(digest(req.headers.authorization ?? ''), digest(`Bearer ${key}`));
  return LOOPBACK.has(req.socket.remoteAddress)
    && !req.headers['x-forwarded-for']
    && LOCAL_NAMES.has((req.headers.host ?? '').replace(/:\d+$/, ''));
}
