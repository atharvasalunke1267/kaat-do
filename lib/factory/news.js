// Finds scam stories without a paid search. Code reads news feeds, which these
// sites publish for programs and which hold the whole story, and the scout
// chooses which ones to study. No web page is ever opened.

import { NOT_FOR_FAMILIES } from './plan.js';

export const FEEDS = [
  'https://www.siasat.com/tag/digital-arrest/feed/',
  'https://www.siasat.com/tag/cyber-fraud/feed/',
  'https://www.siasat.com/tag/cyber-crime/feed/',
  'https://telanganatoday.com/tag/digital-arrest/feed',
  'https://telanganatoday.com/tag/cyber-fraud/feed',
  'https://www.the420.in/feed/',
];

const FRAUD = /scam|fraud|digital arrest|impersonat|duped|cheated|fake (?:call|cop|police|cbi|officer|official)|swindl|sim swap/i;
const CALL = /\bcall|phone|whatsapp|video|impersonat|digital arrest|sim swap/i;
const DAY = 86_400_000;
const MAX_TEXT = 3500;

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: ', ' };
export const plain = (html = '') => html
  .replace(/<!\[CDATA\[|\]\]>/g, '')
  .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#(x?)([\da-f]+);/gi, (_, hex, n) => String.fromCodePoint(Math.min(parseInt(n, hex ? 16 : 10) || 32, 0x10ffff)))
  .replace(/&(\w+);/g, (all, name) => ENTITIES[name] ?? ' ')
  .replace(/\s+/g, ' ')
  .trim();

export function readFeed(xml) {
  return [...xml.matchAll(/<item[\s>][\s\S]*?<\/item>/gi)].map(([item]) => {
    const get = (tag) => plain(item.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'))?.[1]);
    const about = get('description').slice(0, 300);
    return { title: get('title'), url: get('link'), about, text: (get('content:encoded') || about).slice(0, MAX_TEXT), at: Date.parse(get('pubDate')) || null };
  });
}

export class News {
  constructor({ feeds = FEEDS, get = fetch, now = Date.now, timeout = 12_000, days = 100 } = {}) {
    Object.assign(this, { feeds, get, now, timeout, days });
  }

  async load(url) {
    const res = await this.get(url, { signal: AbortSignal.timeout(this.timeout), headers: { 'user-agent': 'KaatDo/1.0 (feed reader)' } });
    if (!res.ok) throw new Error(`answered ${res.status}`);
    return res.text();
  }

  // Recent stories about scam calls, newest first.
  async stories(limit = 60) {
    const loaded = await Promise.allSettled(this.feeds.map((f) => this.load(f)));
    const errors = loaded.flatMap((r, i) => (r.status === 'rejected' ? [`${new URL(this.feeds[i]).host}: ${r.reason.message}`] : []));
    const found = new Map();
    for (const item of loaded.flatMap((r) => (r.status === 'fulfilled' ? readFeed(r.value) : []))) {
      const words = `${item.title} ${item.about}`;
      const fresh = item.at === null || this.now() - item.at < this.days * DAY;
      if (item.url.startsWith('https://') && fresh && FRAUD.test(words) && CALL.test(words) && !NOT_FOR_FAMILIES.test(words) && !found.has(item.url)) found.set(item.url, item);
    }
    return { stories: [...found.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, limit), errors };
  }
}
