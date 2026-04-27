#!/usr/bin/env node
import { Command } from 'commander';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { formatInTimeZone } from 'date-fns-tz';
import { env, telegramEnabled } from './config/env.js';
import { LEAGUES, leagueBySlug } from './config/leagues.js';
import { analyze } from './pipeline/analyze.js';
import { enrichMatch, type EnrichedMatch } from './pipeline/enrich.js';
import { fetchEventsInWindow } from './pipeline/fetchEvents.js';
import { screenMatches } from './pipeline/triage.js';
import { renderApprovedMatch, renderReport, renderTriagePanel } from './report/markdown.js';
import { MOCK_ENRICHED, MOCK_SCREENED } from './mocks/fixtures.js';
import {
  getCurrentSeasonId,
  getTournament,
} from './sofascore/endpoints.js';
import { getMe, getUpdates, sendMessage } from './telegram/client.js';
import { markAsSent, wasSent } from './telegram/dedup.js';
import { formatMatchSignal } from './telegram/formatter.js';
import { fmtTimestampSlug, rollingWindow, windowForDate } from './utils/date.js';
import { logger } from './utils/logger.js';

async function maybeSendToTelegram(enriched: EnrichedMatch): Promise<void> {
  if (!telegramEnabled()) return;
  const eventId = enriched.screening.event.id;
  if (await wasSent(eventId)) {
    logger.debug({ eventId }, 'jogo ja enviado ao Telegram, pulando');
    return;
  }
  try {
    const text = formatMatchSignal(enriched, analyze(enriched));
    await sendMessage(text);
    await markAsSent(eventId);
    logger.info({ eventId }, 'sinal enviado ao Telegram');
  } catch (err) {
    logger.error({ eventId, err: String(err) }, 'falha ao enviar para Telegram');
  }
}

const program = new Command();
program.name('betday').description('Analista Esportivo CLI baseado no Sofascore').version('0.1.0');

program
  .command('today')
  .description('Gera relatorio dos jogos que comecam dentro da janela pre-jogo (padrao: 1h)')
  .option('--hours <N>', 'Tamanho da janela em horas a partir de agora (default 1)', '1')
  .option('--date <YYYY-MM-DD>', 'Forca janela de 24h ancorada em uma data especifica (sobrescreve --hours)')
  .option('--last-n <number>', 'Quantidade de jogos passados para medias (default 5)', '5')
  .option('--leagues <slugs>', 'Filtra ligas por slug (separadas por virgula)')
  .option('--output <dir>', `Diretorio de saida (default ${env.reportsDir})`, env.reportsDir)
  .action(async (opts: { date?: string; hours: string; lastN: string; leagues?: string; output: string }) => {
    const lastN = Math.max(1, Math.min(20, Number(opts.lastN) || 5));
    const hoursWindow = Math.max(1, Math.min(72, Number(opts.hours) || 1));
    const window = opts.date ? windowForDate(opts.date) : rollingWindow(hoursWindow);
    const leagueFilter = opts.leagues
      ? new Set(
          opts.leagues
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        )
      : null;

    const allowedUtIds = new Set(
      LEAGUES.filter((l) => !leagueFilter || leagueFilter.has(l.slug)).map((l) => l.utId),
    );

    const startLabel = formatInTimeZone(window.startUtc, env.tz, 'dd/MM HH:mm');
    const endLabel = formatInTimeZone(window.endUtc, env.tz, 'dd/MM HH:mm');
    const modeLabel = opts.date ? `data ${opts.date}` : `proximas ${hoursWindow}h pre-jogo`;
    const windowLabel = `${startLabel} → ${endLabel} (${env.tz}, ${modeLabel})`;

    logger.info({ windowLabel, lastN, leagues: leagueFilter ? [...leagueFilter] : 'todas' }, 'iniciando coleta');

    const inWindow = (await fetchEventsInWindow(window)).filter((m) => allowedUtIds.has(m.league.utId));
    logger.info({ total: inWindow.length }, 'eventos encontrados na janela');

    const screened = await screenMatches(inWindow);
    const approved = screened.filter((s) => s.approved);
    logger.info({ aprovados: approved.length, descartados: screened.length - approved.length }, 'triagem concluida');

    const approvedSections: string[] = [];
    for (const s of approved) {
      logger.info({ eventId: s.event.id, jogo: `${s.event.homeTeam.name} x ${s.event.awayTeam.name}` }, 'enriquecendo dados');
      try {
        const enriched = await enrichMatch(s, lastN);
        const analysis = analyze(enriched);
        approvedSections.push(renderApprovedMatch(enriched, analysis));
        await maybeSendToTelegram(enriched);
      } catch (err) {
        logger.error({ eventId: s.event.id, err: String(err) }, 'falha ao enriquecer jogo aprovado');
        approvedSections.push(
          `## ✅ ${s.event.homeTeam.name} x ${s.event.awayTeam.name} — ${s.league.name}\n\n_Falha ao enriquecer dados (${String(err)}). Tente novamente em alguns minutos._\n\n---`,
        );
      }
    }

    const md = renderReport({
      generatedAtIso: formatInTimeZone(new Date(), env.tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      windowLabel,
      triagePanel: renderTriagePanel(screened),
      approvedSections,
      approvedCount: approved.length,
      totalCount: screened.length,
    });

    await mkdir(opts.output, { recursive: true });
    const filename = `betday-${fmtTimestampSlug()}.md`;
    const path = join(opts.output, filename);
    await writeFile(path, md, 'utf8');

    logger.info({ path }, 'relatorio gerado');
    process.stdout.write(`\nRelatorio: ${path}\n`);
  });

program
  .command('mock-telegram')
  .description('Imprime no stdout o conteudo HTML que seria enviado ao Telegram (sem enviar)')
  .action(async () => {
    for (const m of MOCK_ENRICHED) {
      const text = formatMatchSignal(m, analyze(m));
      process.stdout.write('\n----- MENSAGEM TELEGRAM -----\n');
      process.stdout.write(text);
      process.stdout.write('\n----- FIM -----\n');
    }
  });

program
  .command('mock-report')
  .description('Gera um relatorio com dados sinteticos (sem chamar a API). Util para validar o formato.')
  .option('--output <dir>', `Diretorio de saida (default ${env.reportsDir})`, env.reportsDir)
  .action(async (opts: { output: string }) => {
    const approvedSections = MOCK_ENRICHED.map((m) => renderApprovedMatch(m, analyze(m)));
    const md = renderReport({
      generatedAtIso: formatInTimeZone(new Date(), env.tz, "yyyy-MM-dd'T'HH:mm:ssXXX"),
      windowLabel: 'mock (dados sinteticos)',
      triagePanel: renderTriagePanel(MOCK_SCREENED),
      approvedSections,
      approvedCount: MOCK_ENRICHED.length,
      totalCount: MOCK_SCREENED.length,
    });
    await mkdir(opts.output, { recursive: true });
    const filename = `betday-mock-${fmtTimestampSlug()}.md`;
    const path = join(opts.output, filename);
    await writeFile(path, md, 'utf8');
    process.stdout.write(`\nRelatorio mock: ${path}\n`);
  });

program
  .command('telegram-discover')
  .description('Lista chats que falaram com seu bot recentemente (mostra os chat_id para configurar)')
  .action(async () => {
    if (env.telegramToken.length === 0) {
      process.stderr.write('Defina TELEGRAM_BOT_TOKEN no .env antes de rodar este comando.\n');
      process.exitCode = 1;
      return;
    }
    const me = await getMe();
    process.stdout.write(`Bot autenticado: @${me.username ?? '?'} (id=${me.id})\n\n`);
    const updates = await getUpdates();
    if (updates.length === 0) {
      process.stdout.write(
        'Nenhum chat encontrado. Va ao Telegram, abra o seu bot (https://t.me/' +
          (me.username ?? 'seu_bot') +
          ') e mande qualquer mensagem (ex.: "/start"). Em seguida rode este comando novamente.\n',
      );
      return;
    }
    const seen = new Map<number, string>();
    for (const u of updates) {
      const msg = u.message ?? u.channel_post;
      if (!msg) continue;
      const chat = msg.chat;
      const label = chat.title ?? chat.username ?? chat.first_name ?? '?';
      seen.set(chat.id, `${chat.type} • ${label}`);
    }
    process.stdout.write(`Chats vistos nas ultimas mensagens:\n`);
    for (const [id, label] of seen) {
      process.stdout.write(`  chat_id=${id}  (${label})\n`);
    }
    process.stdout.write(`\nCopie o chat_id desejado e cole em TELEGRAM_CHAT_ID no .env.\n`);
  });

program
  .command('telegram-test')
  .description('Envia uma mensagem de teste para o chat configurado')
  .action(async () => {
    if (!telegramEnabled()) {
      process.stderr.write('TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID nao configurados.\n');
      process.exitCode = 1;
      return;
    }
    await sendMessage(
      '🟢 <b>BETDAY</b>\nIntegracao com Telegram funcionando. Voce recebera os sinais aprovados (≥75%) por aqui.',
    );
    process.stdout.write('Mensagem de teste enviada com sucesso.\n');
  });

program
  .command('debug-league')
  .description('Smoke test: confirma utId de uma liga e busca a temporada atual')
  .requiredOption('--slug <slug>', 'Slug da liga (ex.: premier-league, brasileirao)')
  .action(async (opts: { slug: string }) => {
    const league = leagueBySlug(opts.slug);
    if (!league) {
      logger.error({ slug: opts.slug, validos: LEAGUES.map((l) => l.slug) }, 'slug invalido');
      process.exitCode = 1;
      return;
    }
    const tournament = await getTournament(league.utId);
    const seasonId = await getCurrentSeasonId(league.utId);
    process.stdout.write(
      `slug=${league.slug} utId=${league.utId} nomeLocal=${league.name} nomeAPI=${tournament?.name ?? '?'} seasonId=${seasonId ?? '?'}\n`,
    );
  });

program.parseAsync(process.argv).catch((err) => {
  logger.fatal({ err: String(err), stack: err instanceof Error ? err.stack : undefined }, 'falha geral');
  process.exitCode = 1;
});
