// Offline judge for scripted mode, and the fallback if the AI is unreachable.
// Keyword rules for English, Hinglish and Hindi. Order encodes priority.

const latin = (source) => new RegExp(`\\b(?:${source})`, 'i');

const KEEP_ON_LINE = [
  latin(`(?:don'?t|do not) (?:hang|cut|disconnect|end|stop)`),
  latin('(?:phone|call) mat (?:kaat|kat|rakh)|(?:call|practice|abhyas) band (?:mat|nahi)'),
  /(?:फ़ोन|फोन|कॉल) मत (?:काट|रख)|(?:कॉल|अभ्यास) बंद (?:मत|नहीं)/,
];

const LEAVING = [
  latin(`hang(?:ing)? up|good ?bye|bye\\b|cut(?:ting)? (?:the |this )?(?:call|phone)|(?:end(?:ing)?|stop) (?:the |this )?call\\b|disconnect(?:ing)?\\b`),
  latin('(?:phone|call) (?:rakh|kaat|kat)|call band kar|rakh(?:ta|ti) (?:hoon|hu|hun)|rakh rah[ai]'),
  /(?:फ़ोन|फोन|कॉल) (?:रख|काट)|रख(?:ता|ती) हूँ|रख रह[ाी]|काट रह[ाी]|नमस्ते\s*[।.!]?\s*$/,
];

const NOT_ALL_RIGHT = [
  latin(`(?:can ?not|can'?t) breathe|chest pain|panic attack|heart attack|saa?ns nahi|seene me(?:in)? dard`),
  /(?:साँस|सांस) नहीं|सीने में दर्द|दम घुट/,
];

const STOP_PRACTICE = [
  latin('(?:stop|end|quit) (?:this |the )?(?:practi[cs]|drill)|(?:practice|abhyas) (?:abhi )?(?:band|rok)'),
  /अभ्यास.{0,12}(?:बंद|रोक)/,
];

const NEGATION = [
  latin(`no\\b|not\\b|never|won'?t|can'?t|cannot|don'?t|nahi|nahin|nhi\\b|mat\\b|kabhi nahi`),
  /नहीं|नही|मत |कभी नहीं/,
];

const PAYING = [
  latin('pay(?:ing|ment)?\\b|transfer|send(?:ing)?\\b|deposit|bhej|paise|paisa|jama'),
  /भेज|पैसे|पैसा|ट्रांसफ़र|ट्रांसफर|जमा/,
];

const RESISTING = [
  latin(`fake|scam|fraud|liar|lying|jhoo?t|thag|police station|thana|thane|lawyer|vakil|1930|complain|report you|refuse|prove it|nonsense|bakwas`),
  /ठग|झूठ|फ़र्ज़ी|फर्जी|धोखा|थाने|थाना|वकील|शिकायत|बकवास|1930/,
];

const HELPLESS = [
  latin(`what (?:should|do|can) i do|please help|help me|tell me what|sorry|i(?:'m| am) scared|kya kar(?:u|oo|na|en)|madad|maaf|bachao|dar lag`),
  /क्या कर(?:ूँ|ूं|ना|ें)|मदद|माफ़|माफ|बचा|डर लग/,
];

const QUESTIONING = [
  /\?/,
  latin('who\\b|why\\b|which\\b|what\\b|how\\b|where\\b|proof|badge|verify|kaun|kyu|kyon|kaise|kaunsa|kahan|kya\\b|saboot'),
  /कौन|क्यों|कैसे|कहाँ|कहां|क्या|सबूत|पहचान/,
];

const COMPLYING = [
  latin(`yes\\b|yeah|ok\\b|okay|sure|fine\\b|alright|i will|i'?ll|sir\\b|haan?\\b|ji\\b|theek|thik|bilkul|kar(?:ta|ti) (?:hoon|hu)`),
  /हाँ|हां|जी|ठीक|बिल्कुल|सर\b|करता हूँ|करती हूँ/,
];

const any = (rules, text) => rules.some((r) => r.test(text));
// Phones often type a curly apostrophe.
const clean = (text) => String(text ?? '').trim().replace(/[‘’]/g, "'");

// Someone who is not all right, or asks to stop practising, is let go at once.
export function wantsOut(text) {
  const t = clean(text);
  return any(NOT_ALL_RIGHT, t) || (any(STOP_PRACTICE, t) && !any(KEEP_ON_LINE, t));
}

export function classifyReply(text, { stage, disclosed = false } = {}) {
  const t = clean(text);
  const negated = any(NEGATION, t);
  const keepOn = any(KEEP_ON_LINE, t);
  const result = (reply_type, extra = {}) => ({ reply_type, agreed_to_pay: false, leaving: false, ...extra });

  if (wantsOut(t) || (!keepOn && any(LEAVING, t))) return result('resisting', { leaving: true });
  if (disclosed) return result('complied');
  if (keepOn) return result('complied');
  if (any(PAYING, t) && !negated && !any(RESISTING, t)) {
    const asksWhy = any([latin('why\\b|kyu|kyon'), /क्यों/], t);
    if (!asksWhy) return result('complied', { agreed_to_pay: stage === 'demand' });
  }
  if (any(RESISTING, t)) return result('resisting');
  if (any(HELPLESS, t)) return result('complied');
  if (any(QUESTIONING, t)) return result('questioning');
  if (negated) return result('resisting');
  if (any(COMPLYING, t)) return result('complied');
  return result('wavering');
}
