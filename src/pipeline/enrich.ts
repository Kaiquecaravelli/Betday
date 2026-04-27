import {
  getCurrentSeasonId,
  getStandings,
  getTeamLastEvents,
  getTeamNextEvents,
  getTopPlayers,
} from '../sofascore/endpoints.js';
import type { SofaEvent } from '../sofascore/schemas.js';
import { logger } from '../utils/logger.js';
import {
  computeForm,
  computeGoalsProfile,
  computeTeamAverages,
  type GoalsProfile,
  type TeamAverages,
} from './stats.js';
import type { ScreenedMatch } from './triage.js';

export interface StandingRow {
  position: number | null;
  played: number | null;
  wins: number | null;
  draws: number | null;
  losses: number | null;
  goalDiff: number | null;
  points: number | null;
}

export interface PlayerSummary {
  name: string;
  position: string | null;
  goals: number;
  assists: number;
  fouls: number;
  wasFouled: number;
  yellowCards: number;
  rating: number | null;
}

export interface Block1 {
  home: TeamAverages;
  away: TeamAverages;
  sampleSizeHome: number;
  sampleSizeAway: number;
}

export interface Block2 {
  homeRow: StandingRow | null;
  awayRow: StandingRow | null;
  homeForm: ('W' | 'D' | 'L')[];
  awayForm: ('W' | 'D' | 'L')[];
  nextHome: SofaEvent | null;
  nextAway: SofaEvent | null;
}

export interface Block3 {
  homeProfile: GoalsProfile;
  awayProfile: GoalsProfile;
}

export interface Block4 {
  home: PlayerSummary | null;
  away: PlayerSummary | null;
}

export interface EnrichedMatch {
  screening: ScreenedMatch;
  block1: Block1;
  block2: Block2;
  block3: Block3;
  block4: Block4;
}

function rowFromStandings(standings: Awaited<ReturnType<typeof getStandings>>, teamId: number): StandingRow | null {
  const total = standings.find((g) => g.type === 'total') ?? standings[0];
  if (!total) return null;
  const rows = total.rows ?? [];
  const r = rows.find((row) => row.team.id === teamId);
  if (!r) return null;
  const gf = r.scoresFor ?? null;
  const ga = r.scoresAgainst ?? null;
  return {
    position: r.position ?? null,
    played: r.matches ?? null,
    wins: r.wins ?? null,
    draws: r.draws ?? null,
    losses: r.losses ?? null,
    goalDiff: gf !== null && ga !== null ? gf - ga : null,
    points: r.points ?? null,
  };
}

function pickTopPlayer(
  topPlayers: Awaited<ReturnType<typeof getTopPlayers>>,
  teamId: number,
): PlayerSummary | null {
  if (!topPlayers) return null;
  const ratingList = topPlayers.rating ?? [];
  const candidate = ratingList.find((p) => p.team.id === teamId);
  if (!candidate) return null;
  const stats = candidate.statistics;
  const goalsList = topPlayers.goals ?? [];
  const assistsList = topPlayers.assists ?? [];
  const foulsList = topPlayers.fouls ?? [];
  const wasFouledList = topPlayers.wasFouled ?? [];
  const yellowList = topPlayers.yellowCards ?? [];

  const findFor = (list: typeof ratingList, key: keyof typeof stats): number => {
    const entry = list.find((p) => p.player.id === candidate.player.id);
    const v = entry?.statistics[key];
    return typeof v === 'number' ? v : 0;
  };

  return {
    name: candidate.player.name,
    position: candidate.player.position ?? null,
    rating: stats.rating ?? null,
    goals: stats.goals ?? findFor(goalsList, 'goals'),
    assists: stats.assists ?? findFor(assistsList, 'assists'),
    fouls: stats.fouls ?? findFor(foulsList, 'fouls'),
    wasFouled: stats.wasFouled ?? findFor(wasFouledList, 'wasFouled'),
    yellowCards: stats.yellowCards ?? findFor(yellowList, 'yellowCards'),
  };
}

export async function enrichMatch(screen: ScreenedMatch, lastN: number): Promise<EnrichedMatch> {
  const homeId = screen.event.homeTeam.id;
  const awayId = screen.event.awayTeam.id;
  const utId = screen.league.utId;

  const seasonId = screen.event.season?.id ?? (await getCurrentSeasonId(utId));
  if (seasonId === null) {
    logger.warn({ utId, league: screen.league.slug }, 'sem seasonId; standings/top-players ficarao vazios');
  }

  const [
    homeAverages,
    awayAverages,
    homeLast,
    awayLast,
    homeNextList,
    awayNextList,
    standings,
    topPlayers,
  ] = await Promise.all([
    computeTeamAverages(homeId, lastN),
    computeTeamAverages(awayId, lastN),
    getTeamLastEvents(homeId, 0),
    getTeamLastEvents(awayId, 0),
    getTeamNextEvents(homeId, 0),
    getTeamNextEvents(awayId, 0),
    seasonId !== null ? getStandings(utId, seasonId) : Promise.resolve([]),
    seasonId !== null ? getTopPlayers(utId, seasonId) : Promise.resolve(null),
  ]);

  const block1: Block1 = {
    home: homeAverages.averages,
    away: awayAverages.averages,
    sampleSizeHome: homeAverages.sampleSize,
    sampleSizeAway: awayAverages.sampleSize,
  };

  const nextHome = homeNextList.find((e) => e.id !== screen.event.id) ?? null;
  const nextAway = awayNextList.find((e) => e.id !== screen.event.id) ?? null;

  const block2: Block2 = {
    homeRow: rowFromStandings(standings, homeId),
    awayRow: rowFromStandings(standings, awayId),
    homeForm: computeForm(homeLast, homeId, 5),
    awayForm: computeForm(awayLast, awayId, 5),
    nextHome,
    nextAway,
  };

  const block3: Block3 = {
    homeProfile: computeGoalsProfile(homeLast, homeId, 'home', lastN),
    awayProfile: computeGoalsProfile(awayLast, awayId, 'away', lastN),
  };

  const block4: Block4 = {
    home: pickTopPlayer(topPlayers, homeId),
    away: pickTopPlayer(topPlayers, awayId),
  };

  return { screening: screen, block1, block2, block3, block4 };
}
