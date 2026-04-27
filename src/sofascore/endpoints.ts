import { fetchJson } from './client.js';
import {
  eventStatisticsSchema,
  scheduledEventsSchema,
  seasonsListSchema,
  standingsSchema,
  teamEventsSchema,
  topPlayersSchema,
  tournamentDetailSchema,
  winProbabilitySchema,
  type SofaEvent,
} from './schemas.js';

const TTL = {
  scheduledEvents: 10 * 60 * 1000,
  winProbability: 5 * 60 * 1000,
  statistics: 60 * 60 * 1000,
  teamEvents: 60 * 60 * 1000,
  standings: 6 * 60 * 60 * 1000,
  topPlayers: 24 * 60 * 60 * 1000,
  seasons: 24 * 60 * 60 * 1000,
  tournament: 24 * 60 * 60 * 1000,
} as const;

export async function getScheduledEvents(date: string): Promise<SofaEvent[]> {
  const r = await fetchJson(
    `/api/v1/sport/football/scheduled-events/${date}`,
    scheduledEventsSchema,
    { ttlMs: TTL.scheduledEvents, notFoundIsEmpty: true },
  );
  return r.data?.events ?? [];
}

export interface WinProbabilityPoint {
  homeWin: number;
  draw: number;
  awayWin: number;
}

export async function getPreMatchWinProbability(eventId: number): Promise<WinProbabilityPoint | null> {
  const r = await fetchJson(`/api/v1/event/${eventId}/win-probability`, winProbabilitySchema, {
    ttlMs: TTL.winProbability,
    notFoundIsEmpty: true,
  });
  if (!r.data || r.notFound) return null;
  const series = r.data.winProbability ?? [];
  const first = series[0];
  if (!first) return null;
  return { homeWin: first.homeWin, draw: first.draw, awayWin: first.awayWin };
}

export async function getEventStatistics(eventId: number) {
  const r = await fetchJson(`/api/v1/event/${eventId}/statistics`, eventStatisticsSchema, {
    ttlMs: TTL.statistics,
    notFoundIsEmpty: true,
  });
  return r.data?.statistics ?? [];
}

export async function getTeamLastEvents(teamId: number, page = 0): Promise<SofaEvent[]> {
  const r = await fetchJson(`/api/v1/team/${teamId}/events/last/${page}`, teamEventsSchema, {
    ttlMs: TTL.teamEvents,
    notFoundIsEmpty: true,
  });
  return r.data?.events ?? [];
}

export async function getTeamNextEvents(teamId: number, page = 0): Promise<SofaEvent[]> {
  const r = await fetchJson(`/api/v1/team/${teamId}/events/next/${page}`, teamEventsSchema, {
    ttlMs: TTL.teamEvents,
    notFoundIsEmpty: true,
  });
  return r.data?.events ?? [];
}

export async function getStandings(utId: number, seasonId: number) {
  const r = await fetchJson(
    `/api/v1/unique-tournament/${utId}/season/${seasonId}/standings/total`,
    standingsSchema,
    { ttlMs: TTL.standings, notFoundIsEmpty: true },
  );
  return r.data?.standings ?? [];
}

export async function getTopPlayers(utId: number, seasonId: number) {
  const r = await fetchJson(
    `/api/v1/unique-tournament/${utId}/season/${seasonId}/top-players/overall`,
    topPlayersSchema,
    { ttlMs: TTL.topPlayers, notFoundIsEmpty: true },
  );
  return r.data?.topPlayers ?? null;
}

export async function getCurrentSeasonId(utId: number): Promise<number | null> {
  const r = await fetchJson(`/api/v1/unique-tournament/${utId}/seasons`, seasonsListSchema, {
    ttlMs: TTL.seasons,
    notFoundIsEmpty: true,
  });
  const seasons = r.data?.seasons ?? [];
  const first = seasons[0];
  return first?.id ?? null;
}

export async function getTournament(utId: number) {
  const r = await fetchJson(`/api/v1/unique-tournament/${utId}`, tournamentDetailSchema, {
    ttlMs: TTL.tournament,
    notFoundIsEmpty: true,
  });
  return r.data?.uniqueTournament ?? null;
}
