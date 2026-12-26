// Runs one call from the first line to the end. Knows nothing about the page.
import { classifyReply, wantsOut } from './engine/classify.js';
import { isFinalMove, planBranches, startCall } from './engine/engine.js';
import { redact } from './engine/redact.js';
import { hookLine, scriptedLine } from './engine/script.js';

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const slim = ({ stage, tactic }) => ({ stage, tactic });

export class Call {
  constructor({ drill, lang, ai, profile, seed = crypto.getRandomValues(new Uint32Array(1))[0], now = Date.now, delay = 900 }) {
    Object.assign(this, { drill, lang, ai, now, delay });
    this.state = startCall({ seed, profile, lead: drill.lead });
    this.turns = [];
    this.outcome = null;
    this.usedAi = false;
    this.usedScript = false;
    this.startedAt = now();
    this.addCaller(hookLine(drill, lang));
  }

  get seconds() {
    return ((this.endedAt ?? this.now()) - this.startedAt) / 1000;
  }

  addCaller(text) {
    this.turns.push({ role: 'caller', text, stage: this.state.stage, tactic: this.state.tactic, at: this.seconds });
  }

  end(outcome) {
    if (this.outcome) return;
    this.outcome = outcome;
    this.endedAt = this.now();
  }

  async askAi(branches, reply) {
    const res = await fetch('/api/turn', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: AbortSignal.timeout(20_000),
      body: JSON.stringify({
        drill: this.drill.id,
        lang: this.lang,
        branches: Object.fromEntries(Object.entries(branches).map(([k, v]) => [k, slim(v)])),
        history: this.turns.map(({ role, text }) => ({ role, text })),
        reply,
      }),
    });
    if (!res.ok) throw new Error(`Caller service returned ${res.status}`);
    return res.json();
  }

  // Returns what the page needs to show: { hidden, line, aiLost }.
  // `onHidden` fires straight away so the warning does not wait for the caller.
  async reply(raw, onReply = () => {}) {
    const { text, found } = redact(raw);
    const branches = planBranches(this.state);
    const at = this.seconds;
    onReply({ text, hidden: found });

    // Someone who is not all right never has to wait for the AI's opinion.
    let judged = wantsOut(text) ? { reply_type: 'resisting', agreed_to_pay: false, leaving: true } : null;
    let aiLost = false;
    if (judged) {
      this.end('hung_up');
    } else if (this.ai) {
      try {
        judged = await this.askAi(branches, text);
        this.usedAi = true;
      } catch (error) {
        console.warn(error);
        this.ai = false;
        aiLost = true;
      }
    } else {
      await pause(this.delay);
    }
    if (!judged) {
      judged = classifyReply(text, { stage: this.state.stage, disclosed: found.length > 0 });
      this.usedScript = true;
    }

    const type = judged.reply_type;
    this.turns.push({ role: 'you', text, type, hidden: found, leaving: judged.leaving, at });
    if (this.outcome) return { aiLost };

    if (judged.leaving) this.end('hung_up');
    else if (judged.agreed_to_pay && this.state.stage === 'demand') this.end('caught');
    else if (isFinalMove(this.state)) this.end('outlasted');
    if (this.outcome) {
      // Still learn from the last reply so the next drill starts from it.
      this.state = branches[type];
      return { aiLost };
    }

    this.state = branches[type];
    const spoken = this.turns.filter((t) => t.role === 'caller').map((t) => t.text);
    const line = judged.line ?? scriptedLine({ drill: this.drill, lang: this.lang, ...this.state, replyType: type, spoken });
    this.addCaller(line);
    return { line, aiLost };
  }

  toSession(person) {
    return {
      person,
      scenario: this.drill.id,
      title: this.drill.title,
      lang: this.lang,
      mode: this.usedAi ? (this.usedScript ? 'mixed' : 'ai') : 'scripted',
      startedAt: this.startedAt,
      heldSeconds: this.seconds,
      outcome: this.outcome,
      turns: this.turns,
    };
  }
}
