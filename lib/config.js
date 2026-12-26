// Every setting, read once and checked, so a typo stops the server at start-up
// instead of surprising someone later.

export function readConfig(env = process.env) {
  const number = (name, fallback) => {
    const raw = env[name]?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0) throw new Error(`${name} must be a number that is 0 or more, not "${raw}".`);
    return value;
  };
  return {
    port: number('PORT', 3000),
    dbPath: env.DB_PATH || 'data/kaat-do.db',
    operatorKey: env.OPERATOR_KEY || null,
    // How many proxies sit in front of the server. 0 ignores X-Forwarded-For,
    // because anyone can send that header.
    proxyHops: number('PROXY_HOPS', 0),
    dailyTurns: number('DAILY_TURN_LIMIT', 500),
    liveBudget: number('LIVE_DAILY_BUDGET_USD', 3),
    runBudget: number('RUN_BUDGET_USD', 5),
    dailyBudget: number('FACTORY_DAILY_BUDGET_USD', 10),
    drillsPerRun: number('DRILLS_PER_RUN', 2),
    everyHours: number('FACTORY_EVERY_HOURS', 0),
    geminiPerMinute: number('GEMINI_PER_MINUTE', 12),
    askFirst: env.FACTORY_ASK_FIRST === '1',
    standIn: env.KAAT_DO_STANDIN === '1',
  };
}
