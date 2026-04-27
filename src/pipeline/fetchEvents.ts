import { isTrackedLeague, leagueByUtId, type League } from '../config/leagues.js';
import { getScheduledEvents } from '../sofascore/endpoints.js';
import type { SofaEvent } from '../sofascore/schemas.js';
import { isInWindow, type Window, daysCovered } from '../utils/date.js';

export interface MatchInWindow {
  event: SofaEvent;
  league: League;
}

export async function fetchEventsInWindow(window: Window): Promise<MatchInWindow[]> {
  const days = daysCovered(window);
  const seen = new Set<number>();
  const out: MatchInWindow[] = [];

  for (const day of days) {
    const events = await getScheduledEvents(day);
    for (const ev of events) {
      const utId = ev.tournament.uniqueTournament?.id;
      if (utId === undefined) continue;
      if (!isTrackedLeague(utId)) continue;
      if (!isInWindow(ev.startTimestamp, window)) continue;
      if (seen.has(ev.id)) continue;
      seen.add(ev.id);
      const league = leagueByUtId(utId);
      if (!league) continue;
      const status = ev.status?.type;
      if (status === 'finished' || status === 'canceled' || status === 'postponed') continue;
      out.push({ event: ev, league });
    }
  }

  out.sort((a, b) => a.event.startTimestamp - b.event.startTimestamp);
  return out;
}
