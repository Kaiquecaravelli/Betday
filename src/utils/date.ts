import { addHours, addMinutes, format } from 'date-fns';
import { formatInTimeZone, toZonedTime } from 'date-fns-tz';
import { env } from '../config/env.js';

export interface Window {
  startUtc: Date;
  endUtc: Date;
}

export function rollingWindow(hours: number, anchor: Date = new Date()): Window {
  return { startUtc: anchor, endUtc: addHours(anchor, hours) };
}

export function windowForDate(dateStr: string): Window {
  const [yStr, mStr, dStr] = dateStr.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) {
    throw new Error(`Data invalida: "${dateStr}". Use YYYY-MM-DD.`);
  }
  const startLocal = new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
  const startUtc = zonedDateToUtc(startLocal, env.tz);
  return { startUtc, endUtc: addHours(startUtc, 24) };
}

function zonedDateToUtc(zonedAsIfUtc: Date, tz: string): Date {
  const offsetStr = formatInTimeZone(zonedAsIfUtc, tz, 'XXX');
  const sign = offsetStr.startsWith('-') ? -1 : 1;
  const [hh, mm] = offsetStr.replace(/^[+-]/, '').split(':');
  const offsetMin = sign * (Number(hh) * 60 + Number(mm ?? '0'));
  return addMinutes(zonedAsIfUtc, -offsetMin);
}

export function daysCovered(window: Window): string[] {
  const days = new Set<string>();
  const startLocal = toZonedTime(window.startUtc, env.tz);
  const endLocal = toZonedTime(window.endUtc, env.tz);
  const cursor = new Date(startLocal);
  cursor.setHours(0, 0, 0, 0);
  while (cursor <= endLocal) {
    days.add(format(cursor, 'yyyy-MM-dd'));
    cursor.setDate(cursor.getDate() + 1);
  }
  return Array.from(days);
}

export function fmtKickoff(utcEpochSeconds: number): string {
  return formatInTimeZone(new Date(utcEpochSeconds * 1000), env.tz, 'dd/MM HH:mm');
}

export function fmtTimestampSlug(d: Date = new Date()): string {
  return formatInTimeZone(d, env.tz, 'yyyy-MM-dd-HHmm');
}

export function isInWindow(utcEpochSeconds: number, window: Window): boolean {
  const t = utcEpochSeconds * 1000;
  return t >= window.startUtc.getTime() && t <= window.endUtc.getTime();
}
