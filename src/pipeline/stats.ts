import {
  getEventStatistics,
  getTeamLastEvents,
} from '../sofascore/endpoints.js';
import type { SofaEvent } from '../sofascore/schemas.js';

export interface TeamAverages {
  possession: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  xG: number | null;
  passAccuracy: number | null;
  duelsWonPct: number | null;
  corners: number | null;
  yellowCards: number | null;
  ppda: number | null;
}

const STAT_KEYS: Record<keyof TeamAverages, string[]> = {
  possession: ['Ball possession'],
  shots: ['Total shots'],
  shotsOnTarget: ['Shots on target'],
  xG: ['Expected goals'],
  passAccuracy: ['Passes'],
  duelsWonPct: ['Duels won', 'Duels'],
  corners: ['Corner kicks'],
  yellowCards: ['Yellow cards'],
  ppda: ['Passes per defensive action', 'PPDA'],
};

function parseStatValue(raw: unknown): { value: number | null; pct: boolean } {
  if (raw === undefined || raw === null) return { value: null, pct: false };
  if (typeof raw === 'number') return { value: raw, pct: false };
  if (typeof raw !== 'string') return { value: null, pct: false };
  const trimmed = raw.trim();
  if (trimmed === '') return { value: null, pct: false };
  const pct = trimmed.endsWith('%');
  const cleaned = trimmed.replace('%', '').trim();
  if (cleaned.includes('/')) {
    const [num, den] = cleaned.split('/').map((x) => Number(x.trim()));
    if (Number.isFinite(num) && Number.isFinite(den) && den! > 0) {
      return { value: (num! / den!) * 100, pct: true };
    }
  }
  if (cleaned.includes('(') && cleaned.includes(')')) {
    const insideMatch = cleaned.match(/\(([^)]*)\)/);
    if (insideMatch) {
      const inside = insideMatch[1]!;
      const insidePct = inside.endsWith('%');
      const insideNum = Number(inside.replace('%', '').trim());
      if (Number.isFinite(insideNum)) return { value: insideNum, pct: insidePct };
    }
    const beforeParens = cleaned.split('(')[0]!.trim();
    const n = Number(beforeParens);
    if (Number.isFinite(n)) return { value: n, pct };
  }
  const n = Number(cleaned);
  if (Number.isFinite(n)) return { value: n, pct };
  return { value: null, pct: false };
}

function findStatForTeam(
  statistics: Awaited<ReturnType<typeof getEventStatistics>>,
  candidateNames: string[],
  side: 'home' | 'away',
): number | null {
  const all = statistics.find((s) => s.period === 'ALL') ?? statistics[0];
  if (!all) return null;
  const groups = all.groups ?? [];
  for (const group of groups) {
    const items = group.statisticsItems ?? [];
    for (const item of items) {
      if (!candidateNames.some((n) => item.name.toLowerCase() === n.toLowerCase())) continue;
      const raw = side === 'home' ? item.home : item.away;
      const parsed = parseStatValue(raw);
      if (parsed.value !== null) return parsed.value;
    }
  }
  return null;
}

function avg(values: (number | null)[]): number | null {
  const valid = values.filter((v): v is number => v !== null && Number.isFinite(v));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

export async function computeTeamAverages(
  teamId: number,
  lastN: number,
): Promise<{ averages: TeamAverages; sampleSize: number; usedEvents: SofaEvent[] }> {
  const events = await getTeamLastEvents(teamId, 0);
  const finished = events.filter((e) => e.status?.type === 'finished').slice(0, lastN);

  const series: Record<keyof TeamAverages, (number | null)[]> = {
    possession: [],
    shots: [],
    shotsOnTarget: [],
    xG: [],
    passAccuracy: [],
    duelsWonPct: [],
    corners: [],
    yellowCards: [],
    ppda: [],
  };

  for (const ev of finished) {
    const side: 'home' | 'away' = ev.homeTeam.id === teamId ? 'home' : 'away';
    const stats = await getEventStatistics(ev.id);
    if (stats.length === 0) continue;
    for (const key of Object.keys(series) as (keyof TeamAverages)[]) {
      series[key].push(findStatForTeam(stats, STAT_KEYS[key], side));
    }
  }

  const averages: TeamAverages = {
    possession: avg(series.possession),
    shots: avg(series.shots),
    shotsOnTarget: avg(series.shotsOnTarget),
    xG: avg(series.xG),
    passAccuracy: avg(series.passAccuracy),
    duelsWonPct: avg(series.duelsWonPct),
    corners: avg(series.corners),
    yellowCards: avg(series.yellowCards),
    ppda: avg(series.ppda),
  };

  return { averages, sampleSize: finished.length, usedEvents: finished };
}

export interface GoalsProfile {
  matches: number;
  goalsForAvg: number | null;
  goalsAgainstAvg: number | null;
  over15Pct: number | null;
  over25Pct: number | null;
  cleanSheetPct: number | null;
}

export function computeGoalsProfile(
  events: SofaEvent[],
  teamId: number,
  side: 'home' | 'away',
  lastN: number,
): GoalsProfile {
  const filtered = events
    .filter((e) => e.status?.type === 'finished')
    .filter((e) => (side === 'home' ? e.homeTeam.id === teamId : e.awayTeam.id === teamId))
    .slice(0, lastN);

  if (filtered.length === 0) {
    return {
      matches: 0,
      goalsForAvg: null,
      goalsAgainstAvg: null,
      over15Pct: null,
      over25Pct: null,
      cleanSheetPct: null,
    };
  }

  let gf = 0;
  let ga = 0;
  let over15 = 0;
  let over25 = 0;
  let clean = 0;
  for (const ev of filtered) {
    const homeGoals = ev.homeScore?.current ?? 0;
    const awayGoals = ev.awayScore?.current ?? 0;
    const total = homeGoals + awayGoals;
    const teamGoals = ev.homeTeam.id === teamId ? homeGoals : awayGoals;
    const oppGoals = ev.homeTeam.id === teamId ? awayGoals : homeGoals;
    gf += teamGoals;
    ga += oppGoals;
    if (total >= 2) over15 += 1;
    if (total >= 3) over25 += 1;
    if (oppGoals === 0) clean += 1;
  }

  const n = filtered.length;
  return {
    matches: n,
    goalsForAvg: gf / n,
    goalsAgainstAvg: ga / n,
    over15Pct: (over15 / n) * 100,
    over25Pct: (over25 / n) * 100,
    cleanSheetPct: (clean / n) * 100,
  };
}

export function computeForm(events: SofaEvent[], teamId: number, n: number): ('W' | 'D' | 'L')[] {
  const finished = events.filter((e) => e.status?.type === 'finished').slice(0, n);
  return finished.map((ev) => {
    const homeGoals = ev.homeScore?.current ?? 0;
    const awayGoals = ev.awayScore?.current ?? 0;
    const teamIsHome = ev.homeTeam.id === teamId;
    const teamGoals = teamIsHome ? homeGoals : awayGoals;
    const oppGoals = teamIsHome ? awayGoals : homeGoals;
    if (teamGoals > oppGoals) return 'W';
    if (teamGoals < oppGoals) return 'L';
    return 'D';
  });
}
