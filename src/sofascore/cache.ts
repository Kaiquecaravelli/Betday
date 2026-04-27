import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env.js';

interface CacheEntry<T> {
  expiresAt: number;
  value: T;
}

let cacheReady = false;

async function ensureCacheDir(): Promise<void> {
  if (cacheReady) return;
  await mkdir(env.cacheDir, { recursive: true });
  cacheReady = true;
}

function keyFor(url: string): string {
  return createHash('sha1').update(url).digest('hex');
}

export async function readCache<T>(url: string): Promise<T | null> {
  await ensureCacheDir();
  const path = join(env.cacheDir, `${keyFor(url)}.json`);
  try {
    const raw = await readFile(path, 'utf8');
    const parsed = JSON.parse(raw) as CacheEntry<T>;
    if (parsed.expiresAt < Date.now()) return null;
    return parsed.value;
  } catch {
    return null;
  }
}

export async function writeCacheValue<T>(url: string, value: T, ttlMs: number): Promise<void> {
  await ensureCacheDir();
  const path = join(env.cacheDir, `${keyFor(url)}.json`);
  const entry: CacheEntry<T> = { expiresAt: Date.now() + ttlMs, value };
  await writeFile(path, JSON.stringify(entry), 'utf8');
}
