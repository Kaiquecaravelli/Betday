import type { EnrichedMatch } from '../pipeline/enrich.js';
import type { ScreenedMatch } from '../pipeline/triage.js';
import type { SofaEvent } from '../sofascore/schemas.js';

const tomorrow = Math.floor(Date.now() / 1000) + 6 * 3600;

const liverpool: SofaEvent = {
  id: 1,
  homeTeam: { id: 44, name: 'Liverpool', shortName: 'Liverpool' },
  awayTeam: { id: 30, name: 'Burnley', shortName: 'Burnley' },
  startTimestamp: tomorrow,
  tournament: {
    id: 1,
    name: 'Premier League',
    uniqueTournament: { id: 17, name: 'Premier League' },
  },
  season: { id: 76986, name: '2025/2026' },
  status: { type: 'notstarted', code: 0 },
};

const bayer: SofaEvent = {
  id: 2,
  homeTeam: { id: 2681, name: 'Bayer Leverkusen', shortName: 'Leverkusen' },
  awayTeam: { id: 2719, name: 'RB Leipzig', shortName: 'Leipzig' },
  startTimestamp: tomorrow + 7200,
  tournament: {
    id: 42,
    name: 'Bundesliga',
    uniqueTournament: { id: 35, name: 'Bundesliga' },
  },
  season: { id: 77333, name: '2025/2026' },
  status: { type: 'notstarted', code: 0 },
};

export const MOCK_SCREENED: ScreenedMatch[] = [
  {
    event: liverpool,
    league: { slug: 'premier-league', name: 'Premier League', utId: 17 },
    probability: { homeWin: 0.83, draw: 0.11, awayWin: 0.06 },
    approved: true,
    approvedSide: 'home',
    approvedProbability: 0.83,
    rejectionReason: null,
  },
  {
    event: bayer,
    league: { slug: 'bundesliga', name: 'Bundesliga', utId: 35 },
    probability: { homeWin: 0.42, draw: 0.28, awayWin: 0.30 },
    approved: false,
    approvedSide: null,
    approvedProbability: 0.42,
    rejectionReason: 'prob 42.0% < 75%',
  },
];

export const MOCK_ENRICHED: EnrichedMatch[] = [
  {
    screening: MOCK_SCREENED[0]!,
    block1: {
      home: {
        possession: 62.4,
        shots: 17.8,
        shotsOnTarget: 6.2,
        xG: 2.34,
        passAccuracy: 87.1,
        duelsWonPct: 53.2,
        corners: 7.4,
        yellowCards: 1.8,
        ppda: 8.6,
      },
      away: {
        possession: 38.0,
        shots: 8.6,
        shotsOnTarget: 2.4,
        xG: 0.78,
        passAccuracy: 71.5,
        duelsWonPct: 46.8,
        corners: 3.1,
        yellowCards: 2.4,
        ppda: 14.2,
      },
      sampleSizeHome: 5,
      sampleSizeAway: 5,
    },
    block2: {
      homeRow: { position: 2, played: 32, wins: 22, draws: 6, losses: 4, goalDiff: 41, points: 72 },
      awayRow: { position: 18, played: 32, wins: 6, draws: 8, losses: 18, goalDiff: -28, points: 26 },
      homeForm: ['W', 'W', 'D', 'W', 'W'],
      awayForm: ['L', 'D', 'L', 'L', 'L'],
      nextHome: null,
      nextAway: null,
    },
    block3: {
      homeProfile: {
        matches: 5,
        goalsForAvg: 2.6,
        goalsAgainstAvg: 0.6,
        over15Pct: 100,
        over25Pct: 80,
        cleanSheetPct: 60,
      },
      awayProfile: {
        matches: 5,
        goalsForAvg: 0.8,
        goalsAgainstAvg: 2.2,
        over15Pct: 80,
        over25Pct: 60,
        cleanSheetPct: 0,
      },
    },
    block4: {
      home: {
        name: 'Mohamed Salah',
        position: 'F',
        rating: 7.84,
        goals: 22,
        assists: 11,
        fouls: 14,
        wasFouled: 38,
        yellowCards: 2,
      },
      away: {
        name: 'Lyle Foster',
        position: 'F',
        rating: 6.92,
        goals: 7,
        assists: 2,
        fouls: 27,
        wasFouled: 16,
        yellowCards: 6,
      },
    },
  },
];
