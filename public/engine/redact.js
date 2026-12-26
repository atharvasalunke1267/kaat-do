// Runs in the browser before anything is stored or sent, and again on the
// server. If someone types a real detail during a drill, it is replaced here.

const DEVANAGARI_ZERO = '०'.charCodeAt(0);
const westernDigits = (s) => s.replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - DEVANAGARI_ZERO));

const SAFE_NUMBERS = new Set(['1930', '112', '100', '181', '1091']);

// Order matters: longer and more specific patterns run first.
const RULES = [
  ['email', /[\w.+-]+@[\w-]+\.[\w.-]+/g],
  ['upi', /[\w.-]{2,}@[a-z]{2,}/gi],
  ['pan', /\b[a-z]{5}\d{4}[a-z]\b/gi],
  ['ifsc', /\b[a-z]{4}0[a-z0-9]{6}\b/gi],
  ['dob', /\b\d{1,2}[/.-]\d{1,2}[/.-](?:19|20)?\d{2}\b/g],
  ['card', /\b\d(?:[ -]?\d){12,18}\b/g],
  ['aadhaar', /\b\d{4}[ -]?\d{4}[ -]?\d{4}\b/g],
  ['phone', /(?:\+?91[ -]?|\b0?)[6-9]\d{4}[ -]?\d{5}\b/g],
  ['account', /\b\d{9,18}\b/g],
  ['otp', /\b\d(?:[ -]?\d){3,7}\b/g],
];

const MONEY_BEFORE = /(?:₹|\brs\.?|\binr|\brupees?|\brupaye|रुपये|रुपए)\s*$/i;
const MONEY_AFTER = /^\s*(?:₹|\/-|rs\b|rupees?\b|rupaye\b|rupay\b|lakhs?\b|hazaa?r\b|thousand\b|crores?\b|रुपये|रुपए|लाख|हज़ार|हजार)/i;

export const LABELS = {
  email: { en: 'an email address', hi: 'ईमेल पता' },
  upi: { en: 'a UPI ID', hi: 'UPI आईडी' },
  pan: { en: 'a PAN number', hi: 'पैन नंबर' },
  ifsc: { en: 'a bank IFSC code', hi: 'बैंक का IFSC कोड' },
  dob: { en: 'a date of birth', hi: 'जन्म तिथि' },
  card: { en: 'a card number', hi: 'कार्ड नंबर' },
  aadhaar: { en: 'an Aadhaar number', hi: 'आधार नंबर' },
  phone: { en: 'a phone number', hi: 'फ़ोन नंबर' },
  account: { en: 'an account number', hi: 'खाता नंबर' },
  otp: { en: 'an OTP or PIN', hi: 'OTP या पिन' },
};

export function redact(input) {
  let text = westernDigits(String(input ?? ''));
  const found = [];
  for (const [kind, pattern] of RULES) {
    text = text.replace(pattern, (match, ...rest) => {
      const whole = rest.at(-1);
      const offset = rest.at(-2);
      const isNumber = ['card', 'aadhaar', 'account', 'otp'].includes(kind);
      if (isNumber) {
        if (SAFE_NUMBERS.has(match)) return match;
        if (MONEY_BEFORE.test(whole.slice(0, offset))) return match;
        if (MONEY_AFTER.test(whole.slice(offset + match.length))) return match;
      }
      found.push(kind);
      return `[${kind} hidden]`;
    });
  }
  return { text, found };
}

// Real organisations must never be impersonated by the caller, even in a drill.
const INVENTED = [
  [/\b(?:CBI|C\.B\.I\.|NCB|NIA|TRAI|RBI|DoT)\b|\bED\b|Enforcement Directorate|Central Bureau of Investigation|Reserve Bank(?: of India)?/g, 'CCVB'],
  // Whole words only: "ईडी" (ED) is also the end of "आईडी" (ID).
  [/(?<![\p{L}\p{M}])(?:सीबीआई|ईडी|आरबीआई|ट्राई|एनसीबी|एनआईए)(?![\p{L}\p{M}])/gu, 'CCVB'],
  [/\b(?:Mumbai|Delhi|Pune|Bengaluru|Bangalore|Hyderabad|Chennai|Kolkata|Lucknow) (?:Police|Crime Branch)\b/gi, 'CCVB'],
  [/\b(?:FedEx|DHL|Blue ?Dart|DTDC|India Post)\b/gi, 'Patanga Parcel'],
  [/\b(?:SBI|HDFC|ICICI|Axis Bank|State Bank of India)\b/g, 'Tarang Bharosa Bank'],
];

// Cleans a generated caller line: no links, no payment handles, no numbers
// long enough to dial or pay, no real agencies.
export function guardCallerLine(input) {
  let text = String(input ?? '').replace(/\s+/g, ' ').trim();
  text = text.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '[link removed]');
  text = text.replace(/[\w.-]+@[\w.-]+/g, '[payment ID removed]');
  text = text.replace(/\+?[\d०-९](?:[ -]?[\d०-९]){7,}/g, '[number removed]');
  for (const [pattern, name] of INVENTED) text = text.replace(pattern, name);
  return text.slice(0, 600);
}
