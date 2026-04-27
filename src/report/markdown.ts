import type { EnrichedMatch } from '../pipeline/enrich.js';
import type { MatchAnalysis } from '../pipeline/analyze.js';
import type { ScreenedMatch } from '../pipeline/triage.js';
import { fmtKickoff } from '../utils/date.js';
import { fmtInt, fmtNum, fmtPct, mdTable } from './tables.js';

const probabilityCellFor = (s: ScreenedMatch): string => {
  if (s.approved && s.approvedProbability !== null && s.approvedSide !== null) {
    const sideLabel =
      s.approvedSide === 'home'
        ? `Vit. ${s.event.homeTeam.name}`
        : s.approvedSide === 'away'
          ? `Vit. ${s.event.awayTeam.name}`
          : 'Empate';
    return `${(s.approvedProbability * 100).toFixed(1)}% (${sideLabel})`;
  }
  if (s.probability) {
    const max = Math.max(s.probability.homeWin, s.probability.draw, s.probability.awayWin);
    return `${(max * 100).toFixed(1)}% (max)`;
  }
  return '—';
};

export function renderTriagePanel(screened: ScreenedMatch[]): string {
  if (screened.length === 0) {
    return '## Painel de triagem\n\n_Nenhum jogo encontrado nas 10 ligas dentro da janela analisada._';
  }
  const rows = screened.map((s) => {
    const jogo = `${s.event.homeTeam.name} x ${s.event.awayTeam.name} — ${s.league.name} — ${fmtKickoff(s.event.startTimestamp)}`;
    const prob = probabilityCellFor(s);
    const status = s.approved ? '✅ Aprovado' : `❌ Descartado${s.rejectionReason ? ` (${s.rejectionReason})` : ''}`;
    return [jogo, prob, status];
  });
  return ['## Painel de triagem', '', mdTable(['Jogo', 'Prob. Resultado', 'Status'], rows)].join('\n');
}

function renderBlock1(m: EnrichedMatch): string {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;
  const a = m.block1.home;
  const b = m.block1.away;
  const rows: (string | number)[][] = [
    ['Posse (%)', fmtPct(a.possession), fmtPct(b.possession)],
    ['Chutes totais', fmtNum(a.shots, 1), fmtNum(b.shots, 1)],
    ['Chutes certos', fmtNum(a.shotsOnTarget, 1), fmtNum(b.shotsOnTarget, 1)],
    ['xG', fmtNum(a.xG, 2), fmtNum(b.xG, 2)],
    ['Passes precisos (%)', fmtPct(a.passAccuracy), fmtPct(b.passAccuracy)],
    ['Duelos ganhos (%)', fmtPct(a.duelsWonPct), fmtPct(b.duelsWonPct)],
    ['Escanteios', fmtNum(a.corners, 1), fmtNum(b.corners, 1)],
    ['Cartões amarelos', fmtNum(a.yellowCards, 1), fmtNum(b.yellowCards, 1)],
    ['PPDA', fmtNum(a.ppda, 1), fmtNum(b.ppda, 1)],
  ];
  const subtitle = `_Médias dos últimos ${m.block1.sampleSizeHome} jogos (${home}) e ${m.block1.sampleSizeAway} jogos (${away})._`;
  return [
    '### BLOCO 1 — STATISTICS / COMPARE TEAMS',
    subtitle,
    '',
    mdTable(['Indicador', home, away], rows),
  ].join('\n');
}

function renderBlock2(m: EnrichedMatch, analysisCot: string): string {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;
  const h = m.block2.homeRow;
  const a = m.block2.awayRow;
  const rows: (string | number)[][] = [
    ['Posição', fmtInt(h?.position ?? null), fmtInt(a?.position ?? null)],
    ['Pontos', fmtInt(h?.points ?? null), fmtInt(a?.points ?? null)],
    ['V / E / D', `${fmtInt(h?.wins ?? null)}/${fmtInt(h?.draws ?? null)}/${fmtInt(h?.losses ?? null)}`, `${fmtInt(a?.wins ?? null)}/${fmtInt(a?.draws ?? null)}/${fmtInt(a?.losses ?? null)}`],
    ['Saldo de gols', fmtInt(h?.goalDiff ?? null), fmtInt(a?.goalDiff ?? null)],
    ['Forma (últimos 5)', m.block2.homeForm.join('') || '—', m.block2.awayForm.join('') || '—'],
  ];

  const upcoming: string[] = [];
  if (m.block2.nextHome) {
    upcoming.push(
      `- **${home}** -> ${m.block2.nextHome.homeTeam.name} x ${m.block2.nextHome.awayTeam.name} em ${fmtKickoff(m.block2.nextHome.startTimestamp)}`,
    );
  }
  if (m.block2.nextAway) {
    upcoming.push(
      `- **${away}** -> ${m.block2.nextAway.homeTeam.name} x ${m.block2.nextAway.awayTeam.name} em ${fmtKickoff(m.block2.nextAway.startTimestamp)}`,
    );
  }
  if (upcoming.length === 0) upcoming.push('- _sem proximos confrontos publicados_');

  return [
    '### BLOCO 2 — STANDINGS + UPCOMING',
    '',
    mdTable(['Indicador', home, away], rows),
    '',
    '**Próximos confrontos:**',
    ...upcoming,
    '',
    `→ CoT: ${analysisCot}`,
  ].join('\n');
}

function renderBlock3(m: EnrichedMatch, analysisCot: string): string {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;
  const hp = m.block3.homeProfile;
  const ap = m.block3.awayProfile;
  const rows: (string | number)[][] = [
    [`${home} (em casa, ${hp.matches} jogos)`, fmtNum(hp.goalsForAvg, 2), fmtNum(hp.goalsAgainstAvg, 2), fmtPct(hp.over15Pct, 0), fmtPct(hp.over25Pct, 0), fmtPct(hp.cleanSheetPct, 0)],
    [`${away} (fora, ${ap.matches} jogos)`, fmtNum(ap.goalsForAvg, 2), fmtNum(ap.goalsAgainstAvg, 2), fmtPct(ap.over15Pct, 0), fmtPct(ap.over25Pct, 0), fmtPct(ap.cleanSheetPct, 0)],
  ];
  return [
    '### BLOCO 3 — ANÁLISE DE GOLS: CASA × FORA',
    '',
    mdTable(['Equipe', 'Gols marcados', 'Gols sofridos', 'Over 1.5', 'Over 2.5', 'Clean sheet'], rows),
    '',
    `→ CoT: ${analysisCot}`,
  ].join('\n');
}

function renderBlock4(m: EnrichedMatch, analysisCot: string): string {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;
  const formatPlayer = (p: NonNullable<EnrichedMatch['block4']['home']> | null): (string | number)[] => {
    if (!p) return ['_n/d_', '—', '—', '—', '—', '—', '—'];
    return [p.name, p.position ?? '—', fmtInt(p.goals), fmtInt(p.assists), fmtInt(p.wasFouled), fmtInt(p.fouls), fmtNum(p.rating, 2)];
  };
  const rows: (string | number)[][] = [
    [home, ...formatPlayer(m.block4.home).slice(0)],
    [away, ...formatPlayer(m.block4.away).slice(0)],
  ];
  return [
    '### BLOCO 4 — TOP PLAYERS',
    '',
    mdTable(
      ['Equipe', 'Jogador', 'Posição', 'Gols', 'Assist.', 'Faltas sofridas', 'Faltas cometidas', 'Rating'],
      rows,
    ),
    '',
    `→ CoT: ${analysisCot}`,
  ].join('\n');
}

export function renderApprovedMatch(m: EnrichedMatch, analysis: MatchAnalysis): string {
  const home = m.screening.event.homeTeam.name;
  const away = m.screening.event.awayTeam.name;
  const header = `## ✅ ${home} x ${away} — ${m.screening.league.name}`;
  const meta = `_Kickoff: ${fmtKickoff(m.screening.event.startTimestamp)} • outcome aprovado: ${labelSide(m.screening, home, away)} (${((m.screening.approvedProbability ?? 0) * 100).toFixed(1)}%)_`;

  return [
    header,
    meta,
    '',
    renderBlock1(m),
    '',
    `→ CoT: ${analysis.cot1}`,
    '',
    renderBlock2(m, analysis.cot2),
    '',
    renderBlock3(m, analysis.cot3),
    '',
    renderBlock4(m, analysis.cot4),
    '',
    '### CONCLUSÃO DO JOGO',
    '',
    analysis.conclusion,
    '',
    '---',
  ].join('\n');
}

function labelSide(s: ScreenedMatch, home: string, away: string): string {
  if (s.approvedSide === 'home') return `Vitória ${home}`;
  if (s.approvedSide === 'away') return `Vitória ${away}`;
  if (s.approvedSide === 'draw') return 'Empate';
  return '—';
}

export interface ReportSections {
  generatedAtIso: string;
  windowLabel: string;
  triagePanel: string;
  approvedSections: string[];
  approvedCount: number;
  totalCount: number;
}

export function renderReport(sections: ReportSections): string {
  const intro = [
    '# BETDAY — Relatório do Analista Esportivo',
    '',
    `_Gerado em ${sections.generatedAtIso} • janela analisada: ${sections.windowLabel} • jogos avaliados: ${sections.totalCount} • aprovados (≥75%): ${sections.approvedCount}_`,
    '',
    '> Filtro obrigatório: somente jogos com Win Probability ≥ 75% para qualquer outcome (mandante, empate, visitante) recebem análise completa.',
    '',
  ];
  const body = sections.approvedCount > 0
    ? ['## Análise dos jogos aprovados', '', ...sections.approvedSections]
    : ['## Análise dos jogos aprovados', '', '_Nenhum jogo aprovado nesta janela. Repita a execução mais perto do horário das partidas (o modelo de probabilidade do Sofascore costuma ser publicado nas horas que antecedem o jogo)._'];

  return [...intro, sections.triagePanel, '', ...body].join('\n') + '\n';
}
