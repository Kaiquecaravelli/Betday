import 'dotenv/config';

function get(name: string, fallback: string): string {
  const v = process.env[name];
  return v && v.length > 0 ? v : fallback;
}

function getNumber(name: string, fallback: number): number {
  const v = process.env[name];
  if (!v) return fallback;
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

export const env = {
  sofascoreBaseUrl: get('SOFASCORE_BASE_URL', 'https://api.sofascore.com'),
  userAgent: get(
    'SOFASCORE_USER_AGENT',
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  ),
  rateLimitRps: getNumber('RATE_LIMIT_RPS', 2),
  requestTimeoutMs: getNumber('REQUEST_TIMEOUT_MS', 10_000),
  tz: get('TZ_NAME', 'America/Sao_Paulo'),
  logLevel: get('LOG_LEVEL', 'info'),
  cacheDir: get('CACHE_DIR', '.cache'),
  reportsDir: get('REPORTS_DIR', 'reports'),
  telegramToken: get('TELEGRAM_BOT_TOKEN', ''),
  telegramChatId: get('TELEGRAM_CHAT_ID', ''),
} as const;

export function telegramEnabled(): boolean {
  return env.telegramToken.length > 0 && env.telegramChatId.length > 0;
}
