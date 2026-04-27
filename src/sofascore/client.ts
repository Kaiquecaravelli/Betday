import pLimit from 'p-limit';
import { request } from 'undici';
import { z } from 'zod';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';
import { readCache, writeCacheValue } from './cache.js';

export class SofascoreError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly url: string,
  ) {
    super(message);
    this.name = 'SofascoreError';
  }
}

export class SofascoreNotFoundError extends SofascoreError {
  constructor(url: string) {
    super(`Recurso indisponivel (404): ${url}`, 404, url);
    this.name = 'SofascoreNotFoundError';
  }
}

const concurrency = Math.max(1, Math.floor(env.rateLimitRps));
const limit = pLimit(concurrency);
const minSpacingMs = Math.ceil(1000 / concurrency);
let nextSlot = 0;

async function paced<T>(fn: () => Promise<T>): Promise<T> {
  return limit(async () => {
    const now = Date.now();
    const wait = Math.max(0, nextSlot - now);
    nextSlot = Math.max(now, nextSlot) + minSpacingMs;
    if (wait > 0) await new Promise((r) => setTimeout(r, wait));
    return fn();
  });
}

const HEADERS = {
  'User-Agent': env.userAgent,
  Referer: 'https://www.sofascore.com/',
  Origin: 'https://www.sofascore.com',
  Accept: '*/*',
  'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.8',
  'Accept-Encoding': 'gzip, deflate, br',
  'Cache-Control': 'no-cache',
  Pragma: 'no-cache',
  'Sec-Ch-Ua': '"Chromium";v="131", "Not_A Brand";v="24", "Google Chrome";v="131"',
  'Sec-Ch-Ua-Mobile': '?0',
  'Sec-Ch-Ua-Platform': '"Windows"',
  'Sec-Fetch-Dest': 'empty',
  'Sec-Fetch-Mode': 'cors',
  'Sec-Fetch-Site': 'same-site',
  'X-Requested-With': 'XMLHttpRequest',
};

interface FetchOptions {
  ttlMs: number;
  notFoundIsEmpty?: boolean;
}

export interface FetchResult<T> {
  data: T | null;
  notFound: boolean;
}

async function rawFetch(url: string): Promise<{ status: number; body: unknown }> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), env.requestTimeoutMs);
  try {
    const res = await request(url, { method: 'GET', headers: HEADERS, signal: ac.signal });
    const status = res.statusCode;
    if (status === 204) return { status, body: null };
    if (status === 404) return { status, body: null };
    if (status >= 500 || status === 429 || status === 408) {
      const text = await res.body.text();
      throw new SofascoreError(`HTTP ${status}: ${text.slice(0, 200)}`, status, url);
    }
    if (status >= 400) {
      const text = await res.body.text();
      const hint =
        status === 403
          ? ' [Sofascore bloqueou esta requisicao. Causas comuns: (1) IP residencial em CGNAT detectado pelo Cloudflare, (2) TLS fingerprint do Node.js diferente de um browser real. Solucoes: rodar via VPN, em servidor cloud, ou usar uma API esportiva oficial paga.]'
          : '';
      throw new SofascoreError(`HTTP ${status}: ${text.slice(0, 200)}${hint}`, status, url);
    }
    const body = await res.body.json();
    return { status, body };
  } finally {
    clearTimeout(timer);
  }
}

async function withRetry<T>(fn: () => Promise<T>, url: string): Promise<T> {
  const delays = [500, 2000, 8000];
  let lastErr: unknown;
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const retriable =
        err instanceof SofascoreError && (err.status === 429 || err.status >= 500 || err.status === 408);
      if (!retriable || attempt === delays.length) break;
      const wait = delays[attempt] ?? 8000;
      logger.warn({ url, attempt: attempt + 1, status: (err as SofascoreError).status, wait }, 'retrying request');
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw lastErr;
}

export async function fetchJson<T>(
  pathname: string,
  schema: z.ZodType<T>,
  opts: FetchOptions,
): Promise<FetchResult<T>> {
  const url = `${env.sofascoreBaseUrl}${pathname}`;

  const cached = await readCache<unknown>(url);
  if (cached !== null) {
    const parsed = schema.safeParse(cached);
    if (parsed.success) {
      logger.debug({ url }, 'cache hit');
      return { data: parsed.data, notFound: false };
    }
    logger.debug({ url, issues: parsed.error.issues.length }, 'cache hit but schema mismatch, refetching');
  }

  const result = await paced(() => withRetry(() => rawFetch(url), url));

  if (result.status === 404) {
    if (opts.notFoundIsEmpty) {
      return { data: null, notFound: true };
    }
    throw new SofascoreNotFoundError(url);
  }

  const parsed = schema.safeParse(result.body);
  if (!parsed.success) {
    logger.error({ url, issues: parsed.error.issues.slice(0, 3) }, 'schema validation failed');
    throw new SofascoreError(
      `Resposta nao bate com o schema esperado (${parsed.error.issues.length} problemas)`,
      result.status,
      url,
    );
  }

  await writeCacheValue(url, parsed.data, opts.ttlMs);
  return { data: parsed.data, notFound: false };
}
