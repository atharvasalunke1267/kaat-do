// Decides what is worth building. Plain code, so the reasons can be shown and
// tested. Models find and describe scams; they do not choose what gets built.

import { TACTICS } from '../../public/engine/tactics.js';

const OFFICIAL = [/\.gov\.in$/, /\.nic\.in$/, /(?:^|\.)rbi\.org\.in$/, /(?:^|\.)cert-in\.org\.in$/, /(?:^|\.)npci\.org\.in$/];
const host = (url) => new URL(url).hostname.replace(/^www\./, '');
export const isOfficial = (url) => OFFICIAL.some((p) => p.test(host(url)));

export function normaliseUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  url.hash = '';
  for (const key of [...url.searchParams.keys()]) if (/^utm_|^(?:fbclid|gclid)$/.test(key)) url.searchParams.delete(key);
  return `${host(url.href)}${url.pathname.replace(/\/+$/, '')}${url.search}`;
}

// Pages the search really returned. Anything a model cites is checked against these.
export function collectSources(content) {
  const found = new Map();
  const errors = [];
  const add = (url, title, age) => {
    const key = normaliseUrl(url);
    if (key && !found.has(key)) found.set(key, { url, title: String(title ?? '').slice(0, 160) || key, age: age ? String(age).slice(0, 40) : null });
  };
  for (const block of content) {
    if (block.type === 'web_search_tool_result') {
      if (Array.isArray(block.content)) for (const r of block.content) add(r.url, r.title, r.page_age);
      else errors.push(block.content?.error_code ?? 'unknown');
    }
    for (const c of block.citations ?? []) if (c.type === 'web_search_result_location') add(c.url, c.title);
  }
  return { sources: [...found.values()], errors };
}

const clean = (text, max) => String(text).replace(/\s+/g, ' ').trim().slice(0, max);
const slugify = (text) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);

// People send drills to their parents and children, so scams built on sexual
// blackmail are left to services that can handle them with more care.
export const NOT_FOR_FAMILIES = /\b(?:nudes?|nudity|porn\w*|sex\w*|obscene|escorts?)\b/i;

// Drops reports we cannot stand behind, and says why.
export function vetReports(reports, { sources, known }) {
  const real = new Map(sources.map((s) => [normaliseUrl(s.url), s]));
  const knownIds = new Set(known.map((k) => k.id));
  const kept = [];
  const dropped = [];
  for (const r of reports) {
    const name = clean(r.name, 80);
    const id = slugify(r.slug || r.name);
    const cited = [...new Set(r.sources.map(normaliseUrl))].map((u) => real.get(u)).filter(Boolean);
    if (!id || !name) dropped.push({ name: name || 'Unnamed report', why: 'It has no usable name.' });
    else if (NOT_FOR_FAMILIES.test(`${name} ${r.how_it_works} ${r.asks_for}`)) dropped.push({ name, why: 'It is about sexual blackmail, which does not suit a family app.' });
    else if (!cited.length) dropped.push({ name, why: 'None of its sources were in the search results.' });
    else if (knownIds.has(r.same_as)) dropped.push({ name, why: `It teaches the same trick as “${r.same_as}”.` });
    else if (knownIds.has(id) || kept.some((k) => k.id === id)) dropped.push({ name, why: 'A drill with this name already exists.' });
    else {
      kept.push({
        id,
        name,
        how: clean(r.how_it_works, 900),
        pretends: clean(r.pretends_to_be, 160),
        asks: clean(r.asks_for, 200),
        pressure: [...new Set(r.pressure)].slice(0, 3),
        sources: cited.slice(0, 4),
      });
    }
  }
  return { kept, dropped };
}

const MIN_RESULTS = 5;

// Higher is more worth building. Each part is at most 3 points.
function scoreReport(report, { wins, drills }) {
  const hosts = new Set(report.sources.map((s) => host(s.url)));
  const official = report.sources.some((s) => isOfficial(s.url));
  const trust = (official ? 2 : 1) + (hosts.size > 1 ? 1 : 0);

  // How often each tactic has been the one that worked on people who practised.
  const total = Object.values(wins).reduce((s, n) => s + n, 0);
  const top = Math.max(1, ...Object.values(wins));
  const need = total >= MIN_RESULTS && report.pressure.length ? 3 * Math.max(...report.pressure.map((t) => (wins[t] ?? 0) / top)) : 0;

  // Tactics that few existing drills lean on.
  const uses = Object.fromEntries(TACTICS.map((t) => [t, drills.filter((d) => d.lead.includes(t)).length]));
  const most = Math.max(1, ...Object.values(uses));
  const gap = report.pressure.length ? 3 * Math.max(...report.pressure.map((t) => 1 - uses[t] / most)) : 0;

  const reasons = [
    official ? 'has an official source' : 'has a news source',
    hosts.size > 1 && `is reported by ${hosts.size} sites`,
    need >= 1.5 && `uses ${report.pressure.reduce((a, b) => ((wins[b] ?? 0) > (wins[a] ?? 0) ? b : a))}, which works often on people who practised`,
    gap >= 1.5 && `covers ${report.pressure.reduce((a, b) => (uses[b] < uses[a] ? b : a))}, which few drills practise`,
  ].filter(Boolean);
  return { score: trust + need + gap, trust, need, gap, reasons };
}

export function chooseReports(reports, context, limit) {
  return reports
    .map((report) => ({ report, ...scoreReport(report, context) }))
    .sort((a, b) => b.score - a.score || a.report.id.localeCompare(b.report.id))
    .slice(0, limit);
}
