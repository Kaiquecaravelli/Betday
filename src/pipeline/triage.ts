import { getPreMatchWinProbability, type WinProbabilityPoint } from '../sofascore/endpoints.js';
import { logger } from '../utils/logger.js';
import type { MatchInWindow } from './fetchEvents.js';

export type Outcome = 'home' | 'draw' | 'away';

export interface ScreenedMatch {
  event: MatchInWindow['event'];
  league: MatchInWindow['league'];
  probability: WinProbabilityPoint | null;
  approved: boolean;
  approvedSide: Outcome | null;
  approvedProbability: number | null;
  rejectionReason: string | null;
}

const THRESHOLD = 0.75;

export async function screenMatches(matches: MatchInWindow[]): Promise<ScreenedMatch[]> {
  const out: ScreenedMatch[] = [];
  for (const m of matches) {
    try {
      const prob = await getPreMatchWinProbability(m.event.id);
      if (!prob) {
        out.push({
          event: m.event,
          league: m.league,
          probability: null,
          approved: false,
          approvedSide: null,
          approvedProbability: null,
          rejectionReason: 'modelo indisponivel',
        });
        continue;
      }
      const entries: { side: Outcome; v: number }[] = [
        { side: 'home', v: prob.homeWin },
        { side: 'draw', v: prob.draw },
        { side: 'away', v: prob.awayWin },
      ];
      entries.sort((a, b) => b.v - a.v);
      const top = entries[0]!;
      const approved = top.v >= THRESHOLD;
      out.push({
        event: m.event,
        league: m.league,
        probability: prob,
        approved,
        approvedSide: approved ? top.side : null,
        approvedProbability: approved ? top.v : top.v,
        rejectionReason: approved ? null : `prob ${(top.v * 100).toFixed(1)}% < 75%`,
      });
    } catch (err) {
      logger.warn({ eventId: m.event.id, err: String(err) }, 'falha ao buscar win probability');
      out.push({
        event: m.event,
        league: m.league,
        probability: null,
        approved: false,
        approvedSide: null,
        approvedProbability: null,
        rejectionReason: 'erro ao consultar modelo',
      });
    }
  }
  return out;
}

export function labelSide(side: Outcome, homeName: string, awayName: string): string {
  if (side === 'home') return `Vitoria ${homeName}`;
  if (side === 'away') return `Vitoria ${awayName}`;
  return 'Empate';
}
