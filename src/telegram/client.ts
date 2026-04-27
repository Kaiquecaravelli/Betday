import { request } from 'undici';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

export class TelegramError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'TelegramError';
  }
}

const API_BASE = 'https://api.telegram.org';

interface TelegramApiResponse<T> {
  ok: boolean;
  description?: string;
  error_code?: number;
  result?: T;
}

async function callApi<T>(method: string, body: Record<string, unknown>): Promise<T> {
  const url = `${API_BASE}/bot${env.telegramToken}/${method}`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), env.requestTimeoutMs);
  try {
    const res = await request(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: ac.signal,
    });
    const json = (await res.body.json()) as TelegramApiResponse<T>;
    if (!json.ok) {
      throw new TelegramError(`Telegram API ${method} falhou: ${json.description ?? '?'}`, res.statusCode);
    }
    return json.result as T;
  } finally {
    clearTimeout(timer);
  }
}

export interface SendMessageOptions {
  parseMode?: 'HTML' | 'MarkdownV2';
  disableWebPagePreview?: boolean;
}

export async function sendMessage(text: string, opts: SendMessageOptions = {}): Promise<void> {
  if (text.length > 4096) {
    logger.warn({ length: text.length }, 'mensagem Telegram excede 4096 chars, sera truncada');
    text = text.slice(0, 4090) + '\n…';
  }
  await callApi('sendMessage', {
    chat_id: env.telegramChatId,
    text,
    parse_mode: opts.parseMode ?? 'HTML',
    disable_web_page_preview: opts.disableWebPagePreview ?? true,
  });
}

interface TelegramUser {
  id: number;
  first_name: string;
  username?: string;
}

interface TelegramChat {
  id: number;
  type: 'private' | 'group' | 'supergroup' | 'channel';
  title?: string;
  username?: string;
  first_name?: string;
}

interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: TelegramChat;
  text?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  channel_post?: TelegramMessage;
}

export async function getUpdates(): Promise<TelegramUpdate[]> {
  return callApi<TelegramUpdate[]>('getUpdates', { timeout: 0, limit: 100 });
}

export async function getMe(): Promise<{ id: number; username?: string; first_name: string }> {
  return callApi('getMe', {});
}
