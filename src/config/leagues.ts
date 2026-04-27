export interface League {
  slug: string;
  name: string;
  utId: number;
}

export const LEAGUES: readonly League[] = [
  { slug: 'premier-league', name: 'Premier League', utId: 17 },
  { slug: 'laliga', name: 'LaLiga', utId: 8 },
  { slug: 'serie-a-it', name: 'Serie A', utId: 23 },
  { slug: 'bundesliga', name: 'Bundesliga', utId: 35 },
  { slug: 'ligue-1', name: 'Ligue 1', utId: 34 },
  { slug: 'liga-portugal', name: 'Liga Portugal', utId: 238 },
  { slug: 'brasileirao', name: 'Brasileirão', utId: 325 },
  { slug: 'copa-do-brasil', name: 'Copa do Brasil', utId: 373 },
  { slug: 'j1', name: 'Liga J1', utId: 196 },
  { slug: 'saudi-pro', name: 'Liga Profissional Saudita', utId: 955 },
] as const;

const BY_UT_ID = new Map<number, League>(LEAGUES.map((l) => [l.utId, l]));
const BY_SLUG = new Map<string, League>(LEAGUES.map((l) => [l.slug, l]));

export function leagueByUtId(utId: number): League | undefined {
  return BY_UT_ID.get(utId);
}

export function leagueBySlug(slug: string): League | undefined {
  return BY_SLUG.get(slug);
}

export function isTrackedLeague(utId: number): boolean {
  return BY_UT_ID.has(utId);
}
