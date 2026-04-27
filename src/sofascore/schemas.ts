import { z } from 'zod';

const teamSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    shortName: z.string().optional(),
    nameCode: z.string().optional(),
  })
  .passthrough();

const tournamentSchema = z
  .object({
    id: z.number(),
    name: z.string(),
    uniqueTournament: z
      .object({
        id: z.number(),
        name: z.string(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough();

const seasonSchema = z
  .object({
    id: z.number(),
    name: z.string().optional(),
    year: z.string().optional(),
  })
  .passthrough();

const statusSchema = z
  .object({
    code: z.number().optional(),
    type: z.string().optional(),
    description: z.string().optional(),
  })
  .passthrough();

const scoreSchema = z
  .object({
    current: z.number().optional(),
    display: z.number().optional(),
  })
  .passthrough()
  .optional();

const eventSchema = z
  .object({
    id: z.number(),
    tournament: tournamentSchema,
    season: seasonSchema.optional(),
    homeTeam: teamSchema,
    awayTeam: teamSchema,
    homeScore: scoreSchema,
    awayScore: scoreSchema,
    startTimestamp: z.number(),
    status: statusSchema.optional(),
    slug: z.string().optional(),
  })
  .passthrough();

export type SofaEvent = z.infer<typeof eventSchema>;

export const scheduledEventsSchema = z
  .object({
    events: z.array(eventSchema).default([]),
  })
  .passthrough();

const probPointSchema = z
  .object({
    homeWin: z.number(),
    draw: z.number(),
    awayWin: z.number(),
    minute: z.number().optional(),
    time: z.number().optional(),
  })
  .passthrough();

export const winProbabilitySchema = z
  .object({
    winProbability: z.array(probPointSchema).default([]),
  })
  .passthrough();

const statItemSchema = z
  .object({
    name: z.string(),
    home: z.union([z.string(), z.number()]).optional(),
    away: z.union([z.string(), z.number()]).optional(),
    homeValue: z.number().optional(),
    awayValue: z.number().optional(),
    compareCode: z.number().optional(),
    statisticsType: z.string().optional(),
  })
  .passthrough();

const statGroupSchema = z
  .object({
    groupName: z.string(),
    statisticsItems: z.array(statItemSchema).default([]),
  })
  .passthrough();

const statPeriodSchema = z
  .object({
    period: z.string(),
    groups: z.array(statGroupSchema).default([]),
  })
  .passthrough();

export const eventStatisticsSchema = z
  .object({
    statistics: z.array(statPeriodSchema).default([]),
  })
  .passthrough();

const standingRowSchema = z
  .object({
    team: teamSchema,
    position: z.number().optional(),
    matches: z.number().optional(),
    wins: z.number().optional(),
    draws: z.number().optional(),
    losses: z.number().optional(),
    scoresFor: z.number().optional(),
    scoresAgainst: z.number().optional(),
    points: z.number().optional(),
  })
  .passthrough();

const standingGroupSchema = z
  .object({
    type: z.string().optional(),
    name: z.string().optional(),
    rows: z.array(standingRowSchema).default([]),
  })
  .passthrough();

export const standingsSchema = z
  .object({
    standings: z.array(standingGroupSchema).default([]),
  })
  .passthrough();

const teamEventsSchema = z
  .object({
    events: z.array(eventSchema).default([]),
  })
  .passthrough();

export { teamEventsSchema };

const playerStatsSchema = z
  .object({
    rating: z.number().optional(),
    goals: z.number().optional(),
    assists: z.number().optional(),
    fouls: z.number().optional(),
    wasFouled: z.number().optional(),
    yellowCards: z.number().optional(),
    appearances: z.number().optional(),
  })
  .passthrough();

const topPlayerEntrySchema = z
  .object({
    statistics: playerStatsSchema,
    playedEnough: z.boolean().optional(),
    player: z
      .object({
        id: z.number(),
        name: z.string(),
        position: z.string().optional(),
      })
      .passthrough(),
    team: teamSchema,
  })
  .passthrough();

export const topPlayersSchema = z
  .object({
    topPlayers: z
      .object({
        rating: z.array(topPlayerEntrySchema).default([]),
        goals: z.array(topPlayerEntrySchema).default([]),
        assists: z.array(topPlayerEntrySchema).default([]),
        fouls: z.array(topPlayerEntrySchema).default([]),
        wasFouled: z.array(topPlayerEntrySchema).default([]),
        yellowCards: z.array(topPlayerEntrySchema).default([]),
      })
      .partial()
      .passthrough(),
  })
  .passthrough();

export const seasonsListSchema = z
  .object({
    seasons: z.array(seasonSchema).default([]),
  })
  .passthrough();

export const tournamentDetailSchema = z
  .object({
    uniqueTournament: z
      .object({
        id: z.number(),
        name: z.string(),
      })
      .passthrough(),
  })
  .passthrough();
