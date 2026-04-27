import type { MatchAnalysis } from '../pipeline/analyze.js';
import type { EnrichedMatch } from '../pipeline/enrich.js';
import { fmtKickoff } from '../utils/date.js';

const escapeHtml = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const fmt = (v: number | null, digits = 1, suffix = ''): string => {
  if (v === null || !Number.isFinite(v)) return '—';
  return `${v.toFixed(digits)}${suffix}`;
};

const fmtInt = (v: number | null): string => {
  if (v === null || !Number.isFinite(v)) return '—';
  return String(Math.round(v));
};

function sideEmoji(approvedSide: 'home' | 'draw' | 'away' | null): string {
  if (approvedSide === 'home') return '🏠';
  if (approvedSide === 'away') return '✈️';
  if (approvedSide === 'draw') return '🤝';
  return '🎯';
}

function approvedSideLabel(m: EnrichedMatch): string {
  const side = m.screening.approvedSide;
  if (side === 'home') return `Vit. ${m.screening.event.homeTeam.name}`;
  if (side === 'away') return `Vit. ${m.screening.event.awayTeam.name}`;
  if (side === 'draw') return 'Empate';
  return '—';
}

function timeUntilKickoffLabel(startTimestampSec: number): string {
  const diffMin = Math.round((startTimestampSec * 1000 - Date.now()) / 60_000);
  if (diffMin <= 0) return 'em curso ou iniciado';
  if (diffMin < 60) return `${diffMin} min até o kickoff`;
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  return m === 0 ? `${h}h até o kickoff` : `${h}h${m}m até o kickoff`;
}

export function formatMatchSignal(m: EnrichedMatch, analysis: MatchAnalysis): string {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;
  const probPct = ((m.screening.approvedProbability ?? 0) * 100).toFixed(1);
  const kickoffLabel = fmtKickoff(m.screening.event.startTimestamp);
  const countdown = timeUntilKickoffLabel(m.screening.event.startTimestamp);

  const lines: string[] = [];
  lines.push(`🟢 <b>BETDAY</b> • ${escapeHtml(m.screening.league.name)}`);
  lines.push(`<b>${escapeHtml(home)} x ${escapeHtml(away)}</b>`);
  lines.push(`🕒 ${escapeHtml(kickoffLabel)} • ${escapeHtml(countdown)}`);
  lines.push(`${sideEmoji(m.screening.approvedSide)} ${escapeHtml(approvedSideLabel(m))} <b>${probPct}%</b> (≥75%)`);
  lines.push('');

  lines.push(`📊 <b>Compare Teams</b> (média últimos ${m.block1.sampleSizeHome}/${m.block1.sampleSizeAway} jogos)`);
  const a = m.block1.home;
  const b = m.block1.away;
  if (a.possession !== null || b.possession !== null) {
    lines.push(`Posse: ${fmt(a.possession, 1, '%')} x ${fmt(b.possession, 1, '%')}`);
  }
  if (a.xG !== null || b.xG !== null) {
    lines.push(`xG: ${fmt(a.xG, 2)} x ${fmt(b.xG, 2)}`);
  }
  if (a.shots !== null || b.shots !== null) {
    lines.push(`Chutes: ${fmt(a.shots, 1)} x ${fmt(b.shots, 1)}`);
  }
  if (a.ppda !== null || b.ppda !== null) {
    lines.push(`PPDA: ${fmt(a.ppda, 1)} x ${fmt(b.ppda, 1)}`);
  }
  lines.push(`<i>${escapeHtml(analysis.cot1)}</i>`);
  lines.push('');

  lines.push('🏆 <b>Tabela e forma</b>');
  const h2 = m.block2.homeRow;
  const a2 = m.block2.awayRow;
  lines.push(
    `${escapeHtml(home)}: ${fmtInt(h2?.position ?? null)}º (${fmtInt(h2?.points ?? null)} pt) — ${m.block2.homeForm.join('') || '—'}`,
  );
  lines.push(
    `${escapeHtml(away)}: ${fmtInt(a2?.position ?? null)}º (${fmtInt(a2?.points ?? null)} pt) — ${m.block2.awayForm.join('') || '—'}`,
  );
  lines.push(`<i>${escapeHtml(analysis.cot2)}</i>`);
  lines.push('');

  lines.push('⚽ <b>Gols casa/fora</b>');
  const hp = m.block3.homeProfile;
  const ap = m.block3.awayProfile;
  lines.push(
    `${escapeHtml(home)} (casa): ${fmt(hp.goalsForAvg, 2)} marc / ${fmt(hp.goalsAgainstAvg, 2)} sof — Over 2.5 ${fmt(hp.over25Pct, 0, '%')}`,
  );
  lines.push(
    `${escapeHtml(away)} (fora): ${fmt(ap.goalsForAvg, 2)} marc / ${fmt(ap.goalsAgainstAvg, 2)} sof — Over 2.5 ${fmt(ap.over25Pct, 0, '%')}`,
  );
  lines.push(`<i>${escapeHtml(analysis.cot3)}</i>`);
  lines.push('');

  lines.push('⭐ <b>Top players</b>');
  if (m.block4.home) {
    lines.push(
      `${escapeHtml(home)}: ${escapeHtml(m.block4.home.name)} (rating ${fmt(m.block4.home.rating, 2)}, ${m.block4.home.goals}G/${m.block4.home.assists}A)`,
    );
  }
  if (m.block4.away) {
    lines.push(
      `${escapeHtml(away)}: ${escapeHtml(m.block4.away.name)} (rating ${fmt(m.block4.away.rating, 2)}, ${m.block4.away.goals}G/${m.block4.away.assists}A)`,
    );
  }
  lines.push(`<i>${escapeHtml(analysis.cot4)}</i>`);
  lines.push('');

  lines.push(`✅ <b>Conclusão:</b> ${escapeHtml(analysis.conclusion)}`);

  let msg = lines.join('\n');
  if (msg.length > 4090) msg = msg.slice(0, 4080) + '\n…';
  return msg;
}
