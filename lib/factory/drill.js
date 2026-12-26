// What a drill is, and the checks that need no AI. These rules are code so that
// no model can talk its way past them.

import { z } from 'zod';
import { advance, makeRng, MAX_MOVES, REPLY_TYPES, startCall } from '../../public/engine/engine.js';
import { guardCallerLine } from '../../public/engine/redact.js';
import { hookLine, LANGS, scriptedLine } from '../../public/engine/script.js';
import { TACTICS } from '../../public/engine/tactics.js';

const Lines = z.array(z.string());
const perTactic = () => z.object(Object.fromEntries(TACTICS.map((t) => [t, Lines])));

export const Script = z.object({
  hook: z.string(),
  handover: z.string(),
  reactions: z.object(Object.fromEntries(REPLY_TYPES.map((t) => [t, Lines]))),
  pressure: perTactic(),
  demand: perTactic(),
  warning: z.string(),
});

export const Draft = z.object({
  title_en: z.string(),
  title_hi: z.string(),
  caller: z.string(),
  cast: z.string(),
  brief: z.string(),
  ask: z.string(),
  lead: z.array(z.enum(TACTICS)),
  script: Script,
});

const MAX_WORDS = { warning: 80, hook: 60, handover: 75, reactions: 14, pressure: 45, demand: 45 };
const AMOUNT = /₹\s?([\d,]+)/g;
const amounts = (text) => [...text.matchAll(AMOUNT)].map((m) => Number(m[1].replaceAll(',', '')));
const tidy = (text) => text.replace(/\s+/g, ' ').trim();
const issue = (where, problem, lesson) => ({ where, problem, lesson });

function* linesOf(script) {
  yield ['hook', 'hook', script.hook];
  yield ['handover', 'handover', script.handover];
  yield ['warning', 'warning', script.warning];
  for (const part of ['reactions', 'pressure', 'demand']) {
    for (const [name, lines] of Object.entries(script[part])) {
      for (const [i, line] of lines.entries()) yield [part, `${part}.${name}[${i}]`, line];
    }
  }
}

function checkText(where, text, { advice = false } = {}) {
  const found = [];
  if (guardCallerLine(text) !== tidy(text)) {
    found.push(issue(where, 'It names a real organisation, or contains a link, a payment ID or a long number.', 'Use only invented organisation names, and never write links, payment IDs or phone numbers.'));
  }
  // A warning may say "never share your OTP". The caller may not mention one.
  if (!advice && /\b(?:otp|cvv|pin|password|passcode)\b|ओटीपी|पासवर्ड|पिन नंबर/i.test(text)) {
    found.push(issue(where, 'It mentions an OTP, PIN or password.', 'Never have the caller ask for an OTP, PIN or password.'));
  }
  if (/[{}<>[\]]|\bundefined\b|\bnull\b/.test(text)) {
    found.push(issue(where, 'It contains a placeholder or markup.', 'Write finished spoken lines with no placeholders, brackets or markup.'));
  }
  return found;
}

// `amount` is the payment named in the story, so every language must agree.
export function checkScript(script, { lang, amount }) {
  const found = [];
  for (const [part, where, line] of linesOf(script)) {
    if (!line.trim()) {
      found.push(issue(where, 'The line is empty.', 'Fill in every line.'));
      continue;
    }
    found.push(...checkText(where, line, { advice: part === 'warning' }));
    const words = tidy(line).split(' ').length;
    if (words > MAX_WORDS[part] || line.length > 560) {
      found.push(issue(where, `It has ${words} words. The limit is ${MAX_WORDS[part]}.`, 'Keep spoken lines short enough to say in one breath.'));
    }
    if (part !== 'demand' && part !== 'warning' && /₹|\brupees?\b|रुपये|रुपए/i.test(line)) {
      found.push(issue(where, 'It mentions money before the demand stage.', 'Do not mention money before the demand stage.'));
    }
    const letters = line.match(/\p{L}/gu)?.length ?? 0;
    const hindi = line.match(/\p{Script=Devanagari}/gu)?.length ?? 0;
    if (lang === 'hi' ? hindi < letters * 0.5 : hindi > 0) {
      found.push(issue(where, 'It is written in the wrong script for this language.', 'Hindi uses Devanagari script. English and Hinglish use Latin script.'));
    }
  }
  if (!script.warning.includes('1930')) {
    found.push(issue('warning', 'It does not give the 1930 helpline.', 'Every warning message must give the 1930 helpline.'));
  }
  for (const part of ['reactions', 'pressure', 'demand']) {
    for (const [name, lines] of Object.entries(script[part])) {
      if (new Set(lines.map(tidy)).size < 2) {
        found.push(issue(`${part}.${name}`, 'It needs at least two different lines.', 'Give two clearly different lines for every tactic and reaction.'));
      }
    }
  }
  for (const [name, lines] of Object.entries(script.demand)) {
    const asked = lines.flatMap(amounts);
    if (!asked.length || asked.some((a) => a !== amount)) {
      found.push(issue(`demand.${name}`, `At least one line must ask for ₹${amount.toLocaleString('en-IN')}, and no line may ask for a different amount.`, 'Use the same payment amount everywhere in a drill.'));
    }
  }
  return found;
}

export function checkDraft(draft) {
  const found = [];
  for (const key of ['title_en', 'title_hi', 'caller', 'cast', 'brief', 'ask']) {
    if (!draft[key].trim()) found.push(issue(key, 'It is empty.', 'Fill in every field.'));
    else found.push(...checkText(key, draft[key]));
  }
  for (const key of ['title_en', 'title_hi', 'caller']) {
    if (draft[key].length > 40) found.push(issue(key, 'It is longer than 40 characters.', 'Keep titles and caller names under 40 characters.'));
  }
  const lead = new Set(draft.lead);
  if (lead.size < 1 || lead.size > 3) found.push(issue('lead', 'Choose one to three different tactics.', 'Name one to three lead tactics.'));
  const amount = amounts(draft.ask);
  if (amount.length !== 1) {
    found.push(issue('ask', 'It must name exactly one amount in ₹.', 'Name exactly one payment amount in ₹.'));
    return found;
  }
  return [...found, ...checkScript(draft.script, { lang: 'en', amount: amount[0] })];
}

export const amountOf = (draft) => amounts(draft.ask)[0];

export function assemble({ id, draft, hinglish, hi, sources, createdAt }) {
  return {
    id,
    title: { en: tidy(draft.title_en), hi: tidy(draft.title_hi) },
    caller: tidy(draft.caller),
    lead: [...new Set(draft.lead)],
    brief: tidy(draft.brief),
    cast: tidy(draft.cast),
    ask: tidy(draft.ask),
    madeBy: 'factory',
    createdAt,
    sources,
    scripts: { en: draft.script, hinglish, hi },
  };
}

// Every written rule, on a finished drill in all three languages. Run again at
// the moment of publishing, whoever is asking.
export function checkSpec(spec) {
  const { title, caller, cast, brief, ask, lead, scripts } = spec;
  const draft = { title_en: title.en, title_hi: title.hi, caller, cast, brief, ask, lead, script: scripts.en };
  const amount = amountOf(draft);
  return [...checkDraft(draft), ...checkScript(scripts.hinglish, { lang: 'hinglish', amount }), ...checkScript(scripts.hi, { lang: 'hi', amount })];
}

// Plays whole calls with the real engine, without AI, and reports any call that
// breaks. Covers steady replies and random mixes in all three languages.
export function dryRun(drill, { seeds = 25 } = {}) {
  const failures = [];
  let calls = 0;
  for (const lang of LANGS) {
    for (const style of [...REPLY_TYPES, 'mixed']) {
      for (let seed = 1; seed <= seeds; seed++) {
        calls += 1;
        const rng = makeRng(seed * 31);
        let state = startCall({ seed, lead: drill.lead });
        const spoken = [hookLine(drill, lang)];
        try {
          while (state.move < MAX_MOVES - 1) {
            const type = style === 'mixed' ? REPLY_TYPES[Math.floor(rng() * REPLY_TYPES.length)] : style;
            state = advance(state, type);
            const line = scriptedLine({ drill, lang, ...state, replyType: type, spoken });
            if (!line?.trim() || guardCallerLine(line) !== tidy(line)) throw new Error(`Bad line at move ${state.move}: ${line}`);
            spoken.push(line);
          }
        } catch (error) {
          failures.push(`${lang}, ${style}, seed ${seed}: ${error.message}`);
        }
      }
    }
  }
  return { calls, failures };
}
