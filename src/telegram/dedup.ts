import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { env } from '../config/env.js';

interface SentEntry {
  eventId: number;
  sentAt: number;
}

const TTL_MS = 24 * 60 * 60 * 1000;
const FILE_NAME = 'telegram-sent.json';

async function load(): Promise<SentEntry[]> {
  const path = join(env.cacheDir, FILE_NAME);
  try {
    const raw = await readFile(path, 'utf8');
    const parsed = JSON.parse(raw) as SentEntry[];
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter((e) => typeof e.eventId === 'number' && now - e.sentAt < TTL_MS);
  } catch {
    return [];
  }
}

async function save(entries: SentEntry[]): Promise<void> {
  await mkdir(env.cacheDir, { recursive: true });
  const path = join(env.cacheDir, FILE_NAME);
  await writeFile(path, JSON.stringify(entries), 'utf8');
}

export async function wasSent(eventId: number): Promise<boolean> {
  const entries = await load();
  return entries.some((e) => e.eventId === eventId);
}

export async function markAsSent(eventId: number): Promise<void> {
  const entries = await load();
  if (entries.some((e) => e.eventId === eventId)) return;
  entries.push({ eventId, sentAt: Date.now() });
  await save(entries);
}
