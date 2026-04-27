import type { EnrichedMatch } from './enrich.js';

export interface MatchAnalysis {
  cot1: string;
  cot2: string;
  cot3: string;
  cot4: string;
  conclusion: string;
}

const fmt = (v: number | null, digits = 1, suffix = ''): string =>
  v === null || !Number.isFinite(v) ? '—' : `${v.toFixed(digits)}${suffix}`;

export function analyze(m: EnrichedMatch): MatchAnalysis {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;

  const cot1 = buildCot1(m, home, away);
  const cot2 = buildCot2(m, home, away);
  const cot3 = buildCot3(m, home, away);
  const cot4 = buildCot4(m, home, away);
  const conclusion = buildConclusion(m, home, away);

  return { cot1, cot2, cot3, cot4, conclusion };
}

function buildCot1(m: EnrichedMatch, home: string, away: string): string {
  const a = m.block1.home;
  const b = m.block1.away;
  const parts: string[] = [];

  const xgGap = (a.xG ?? 0) - (b.xG ?? 0);
  const possGap = (a.possession ?? 0) - (b.possession ?? 0);
  const ppdaGap = (b.ppda ?? 0) - (a.ppda ?? 0);

  let dominant = home;
  let weaker = away;
  let dominanceScore = 0;
  if (a.xG !== null && b.xG !== null) dominanceScore += xgGap;
  if (a.possession !== null && b.possession !== null) dominanceScore += possGap / 10;
  if (dominanceScore < 0) {
    dominant = away;
    weaker = home;
  }

  if (a.xG !== null && b.xG !== null) {
    parts.push(`${dominant} ${dominanceScore >= 0 ? 'lidera' : 'lidera'} xG (${fmt(a.xG, 2)} vs ${fmt(b.xG, 2)})`);
  }
  if (a.possession !== null && b.possession !== null) {
    parts.push(`posse ${fmt(a.possession, 1, '%')} x ${fmt(b.possession, 1, '%')}`);
  }
  if (a.ppda !== null && b.ppda !== null) {
    const press = ppdaGap > 0 ? `${dominant} pressiona mais alto` : `${weaker} pressiona mais alto`;
    parts.push(`PPDA ${fmt(a.ppda, 1)} x ${fmt(b.ppda, 1)} (${press})`);
  } else {
    const shotsHome = a.shots ?? null;
    const shotsAway = b.shots ?? null;
    if (shotsHome !== null && shotsAway !== null) {
      parts.push(`finalizacoes ${fmt(shotsHome, 1)} x ${fmt(shotsAway, 1)}`);
    }
  }

  if (parts.length === 0) return 'dados estatisticos insuficientes para comparativo direto.';
  return parts.join('; ') + '.';
}

function buildCot2(m: EnrichedMatch, home: string, away: string): string {
  const h = m.block2.homeRow;
  const a = m.block2.awayRow;
  const formH = m.block2.homeForm.join('') || '—';
  const formA = m.block2.awayForm.join('') || '—';
  const parts: string[] = [];

  if (h && a && h.position !== null && a.position !== null) {
    const gap = a.position - h.position;
    if (gap > 5) parts.push(`${home} (${h.position}o) ocupa posicao bem superior a ${away} (${a.position}o)`);
    else if (gap < -5) parts.push(`${away} (${a.position}o) ocupa posicao bem superior a ${home} (${h.position}o)`);
    else parts.push(`tabela equilibrada (${home} ${h.position}o, ${away} ${a.position}o)`);
  } else {
    parts.push('contexto de tabela parcial');
  }

  parts.push(`forma ${home}: ${formH}`);
  parts.push(`forma ${away}: ${formA}`);

  return parts.join('; ') + '.';
}

function buildCot3(m: EnrichedMatch, home: string, away: string): string {
  const hp = m.block3.homeProfile;
  const ap = m.block3.awayProfile;
  const parts: string[] = [];

  if (hp.goalsForAvg !== null) {
    parts.push(`${home} marca ${fmt(hp.goalsForAvg, 2)} em casa (sofre ${fmt(hp.goalsAgainstAvg, 2)})`);
  }
  if (ap.goalsForAvg !== null) {
    parts.push(`${away} marca ${fmt(ap.goalsForAvg, 2)} fora (sofre ${fmt(ap.goalsAgainstAvg, 2)})`);
  }

  const projGoals = (hp.goalsForAvg ?? 0) + (ap.goalsForAvg ?? 0) + ((hp.goalsAgainstAvg ?? 0) + (ap.goalsAgainstAvg ?? 0)) / 2;
  if (projGoals > 0) {
    const profile = projGoals >= 2.5 ? 'over 2.5 provavel' : projGoals >= 1.5 ? 'over 1.5 provavel, over 2.5 incerto' : 'jogo de poucos gols';
    parts.push(`projecao agregada ${fmt(projGoals, 2)} -> ${profile}`);
  }

  if (parts.length === 0) return 'amostra de gols casa/fora insuficiente.';
  return parts.join('; ') + '.';
}

function buildCot4(m: EnrichedMatch, home: string, away: string): string {
  const h = m.block4.home;
  const a = m.block4.away;
  const parts: string[] = [];

  if (h) {
    parts.push(`${home}: ${h.name} (rating ${fmt(h.rating, 2)}, ${h.goals}G/${h.assists}A)`);
  }
  if (a) {
    parts.push(`${away}: ${a.name} (rating ${fmt(a.rating, 2)}, ${a.goals}G/${a.assists}A)`);
  }

  const yellowRisk: string[] = [];
  if (h && h.yellowCards >= 5) yellowRisk.push(`${h.name} (${h.yellowCards} amarelos)`);
  if (a && a.yellowCards >= 5) yellowRisk.push(`${a.name} (${a.yellowCards} amarelos)`);
  if (yellowRisk.length > 0) parts.push(`risco de cartao: ${yellowRisk.join(', ')}`);

  if (parts.length === 0) return 'top players da liga indisponiveis para os dois clubes.';
  return parts.join('; ') + '.';
}

function buildConclusion(m: EnrichedMatch, home: string, away: string): string {
  const side = m.screening.approvedSide;
  const probPct = ((m.screening.approvedProbability ?? 0) * 100).toFixed(1);
  const sideLabel = side === 'home' ? `vitoria do ${home}` : side === 'away' ? `vitoria do ${away}` : 'empate';

  const advantage =
    (m.block1.home.xG ?? 0) > (m.block1.away.xG ?? 0)
      ? `${home} com vantagem de xG (${fmt(m.block1.home.xG, 2)} vs ${fmt(m.block1.away.xG, 2)})`
      : (m.block1.away.xG ?? 0) > (m.block1.home.xG ?? 0)
        ? `${away} com vantagem de xG (${fmt(m.block1.away.xG, 2)} vs ${fmt(m.block1.home.xG, 2)})`
        : 'equilibrio ofensivo entre os times';

  const star = m.block4.home && m.block4.away
    ? ((m.block4.home.rating ?? 0) >= (m.block4.away.rating ?? 0) ? m.block4.home.name : m.block4.away.name)
    : (m.block4.home?.name ?? m.block4.away?.name ?? '—');

  const projGoals =
    (m.block3.homeProfile.goalsForAvg ?? 0) +
    (m.block3.awayProfile.goalsForAvg ?? 0) +
    ((m.block3.homeProfile.goalsAgainstAvg ?? 0) + (m.block3.awayProfile.goalsAgainstAvg ?? 0)) / 2;
  const goalsPattern =
    projGoals >= 2.5 ? 'jogo aberto, over 2.5 mais provavel'
      : projGoals >= 1.5 ? 'over 1.5 confiavel, 2.5 marginal'
        : 'partida defensiva, under 2.5 favorito';

  const lines = [
    `Vantagem estatistica: ${advantage}.`,
    `Jogador diferencial: ${star}.`,
    `Padrao de gols: ${goalsPattern} (projecao ${fmt(projGoals, 2)}).`,
    `Outcome aprovado: ${sideLabel} com ${probPct}% (>=75%).`,
    `Confianca: ${probPct.startsWith('8') || probPct.startsWith('9') ? 'alta' : 'moderada'}.`,
  ];
  return lines.join(' ');
}
