# BETDAY

Analista esportivo CLI que gera um relatório Markdown a partir do Sofascore, aplicando o filtro **Win Probability ≥ 75%** em qualquer outcome (vitória mandante, empate ou vitória visitante) sobre 10 ligas.

## Ligas cobertas

Premier League, LaLiga, Serie A (Itália), Bundesliga, Ligue 1, Liga Portugal, Brasileirão, Copa do Brasil, Liga J1 (Japão), Liga Profissional Saudita.

## Pré-requisitos

- Node.js 20+ LTS
- Acesso à internet (consome `api.sofascore.com`)

## Instalação

```bash
cd C:\BETDAY
npm install
cp .env.example .env
```

Edite `.env` se quiser ajustar timezone, rate-limit ou diretórios. Os defaults funcionam para uso pessoal.

## Uso

### Validar formato do relatório (sem rede)

```bash
npm run dev -- mock-report
```

Gera `reports/betday-mock-YYYY-MM-DD-HHmm.md` com 2 jogos sintéticos (1 aprovado, 1 descartado). Útil para conferir o formato exato antes de tentar resolver acesso à API.

### Smoke test (valida liga e temporada)

```bash
npm run dev -- debug-league --slug premier-league
```

Saída esperada (exemplo):
```
slug=premier-league utId=17 nomeLocal=Premier League nomeAPI=Premier League seasonId=76986
```

Se receber `403` ou `nomeAPI=?`, o Cloudflare está bloqueando o User-Agent — ajuste `SOFASCORE_USER_AGENT` em `.env`.

### Gerar relatório da próxima 1h (pré-jogo)

```bash
npm run dev -- today
```

Janela default: **1 hora pré-jogo** — só são analisados jogos cujo kickoff cai entre `agora` e `agora + 1h`. Esse é o ponto em que a Win Probability do Sofascore está mais estável e os escalações já costumam estar publicadas.

Gera `reports/betday-YYYY-MM-DD-HHmm.md` com:
- **Painel de triagem**: tabela com TODOS os jogos avaliados (✅ Aprovado / ❌ Descartado + probabilidade)
- Para cada **✅ aprovado**: blocos 1–4 (Compare Teams, Standings + Upcoming, Gols Casa × Fora, Top Players) + Conclusão (≤ 5 linhas)

### Outros recortes de janela

```bash
# 3h pré-jogo
npm run dev -- today --hours 3

# 24h pré-jogo (planejamento do dia)
npm run dev -- today --hours 24

# Dia específico (00:00 -> 23:59 do TZ configurado)
npm run dev -- today --date 2026-04-28
```

### Flags

| Flag | Default | Descrição |
|------|---------|-----------|
| `--hours N` | `1` | Tamanho da janela rolante em horas a partir de agora (1–72). Recomendado 1–3h para análise pré-jogo |
| `--date YYYY-MM-DD` | `null` | Sobrescreve `--hours` e usa janela de 24h ancorada na data |
| `--last-n N` | `5` | Quantos jogos passados são usados para médias do bloco 1 e perfil de gols |
| `--leagues slug1,slug2` | todas | Filtra ligas; slugs válidos: `premier-league`, `laliga`, `serie-a-it`, `bundesliga`, `ligue-1`, `liga-portugal`, `brasileirao`, `copa-do-brasil`, `j1`, `saudi-pro` |
| `--output dir` | `reports` | Diretório de saída |

### Build de produção

```bash
npm run build
node dist/cli.js today
```

### Análise automática "1h antes do jogo"

A janela default de 1h significa que **todo jogo que aparece no relatório está a ≤ 1h do kickoff**. Para capturar todos os jogos exatamente nesse horizonte sem deixar nenhum passar, agende o `today` para rodar **a cada 15–30 minutos** — quanto menor o intervalo, menor a chance de um jogo ser detectado já com kickoff em curso.

**Opção 1 — Windows Task Scheduler (recomendado)**

```powershell
$action = New-ScheduledTaskAction -Execute "cmd.exe" `
  -Argument "/c cd /d C:\BETDAY && npm run dev -- today" `
  -WorkingDirectory "C:\BETDAY"
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) `
  -RepetitionInterval (New-TimeSpan -Minutes 15) `
  -RepetitionDuration (New-TimeSpan -Days 365)
Register-ScheduledTask -TaskName "BETDAY pre-kickoff" -Action $action -Trigger $trigger
```

Isso roda `today` (janela 1h) a cada 15 minutos. Cada jogo aprovado vai aparecer em pelo menos 4 relatórios dentro da sua janela de 1h pré-jogo (margem confortável).

**Opção 2 — Loop simples no terminal**

Se preferir deixar um terminal aberto:

```bash
while true; do
  npm run dev -- today
  sleep 900   # 15 min
done
```

**Opção 3 — Claude Code `/schedule`**

Se você usa o Claude Code regularmente, peça `/schedule run "cd C:\BETDAY && npm run dev -- today" every 15 minutes` que ele cria um agente recorrente.

**Sobre o filtro Win Probability ≥ 75%**

O filtro 75% é aplicado dentro do `today`: cada jogo na janela tem a Win Probability consultada, e só os que ultrapassam 75% (em qualquer outcome — vitória mandante, empate ou vitória visitante) recebem os 4 blocos analíticos. Os demais aparecem no painel de triagem como `❌ Descartado`.

## Estrutura

```
src/
├── cli.ts                    # entry point
├── config/
│   ├── env.ts                # leitura de .env
│   └── leagues.ts            # mapa das 10 ligas (utId)
├── sofascore/
│   ├── client.ts             # HTTP + rate-limit + retry + cache
│   ├── endpoints.ts          # funções tipadas por endpoint
│   ├── schemas.ts            # zod schemas das respostas
│   └── cache.ts              # cache em disco JSON com TTL
├── pipeline/
│   ├── fetchEvents.ts        # lista jogos das 10 ligas na janela
│   ├── triage.ts             # filtro Win Prob ≥75%
│   ├── stats.ts              # médias de estatísticas + perfil de gols
│   ├── enrich.ts             # busca dados dos 4 blocos para aprovados
│   └── analyze.ts            # gera linhas "→ CoT" determinísticas
├── report/
│   ├── markdown.ts           # render do relatório
│   └── tables.ts             # helpers de tabela MD
└── utils/
    ├── date.ts               # janela 24h, TZ-aware
    └── logger.ts             # pino
```

## Sinais via Telegram

O BETDAY envia automaticamente um sinal para o Telegram **a cada jogo aprovado** (≥75%) detectado pelo `today`. Cada jogo vai para o chat exatamente **uma vez** dentro de 24h (deduplicação por `eventId` em `.cache/telegram-sent.json`), evitando spam mesmo com agendamento a cada 15 minutos.

### Setup do bot (passo-a-passo)

1. **Criar o bot**
   - No Telegram, abra um chat com **@BotFather**
   - Envie `/newbot`
   - Escolha um nome (ex.: "BETDAY Sinais") e um username terminado em `bot` (ex.: `betday_sinais_bot`)
   - O BotFather responde com o `BOT_TOKEN` no formato `123456789:ABC...` — copie

2. **Configurar o token**
   - Edite o `.env` na raiz do projeto:
     ```
     TELEGRAM_BOT_TOKEN=123456789:ABC...
     ```

3. **Iniciar conversa com o bot**
   - No Telegram, abra `https://t.me/seu_bot_username`
   - Clique em **Start** (ou envie `/start`) — isso é necessário para o bot poder te escrever depois

4. **Descobrir seu `chat_id`**
   ```bash
   npm run dev -- telegram-discover
   ```
   A saída lista os chats que falaram com seu bot:
   ```
   Bot autenticado: @betday_sinais_bot (id=123456789)
   Chats vistos nas ultimas mensagens:
     chat_id=987654321  (private • Felipe)
   ```
   Copie o `chat_id` e cole no `.env`:
   ```
   TELEGRAM_CHAT_ID=987654321
   ```

5. **Validar com mensagem de teste**
   ```bash
   npm run dev -- telegram-test
   ```
   Você deve receber `🟢 BETDAY — Integracao com Telegram funcionando.` no Telegram.

6. **Pronto.** Da próxima vez que rodar `npm run dev -- today` e houver jogos aprovados, eles serão enviados automaticamente.

### Enviar para um grupo ou canal

- **Grupo**: adicione o bot ao grupo, mande qualquer mensagem mencionando `@seu_bot_username`, depois rode `telegram-discover`. O `chat_id` de grupos é negativo (ex.: `-1001234567890`).
- **Canal**: adicione o bot como administrador do canal, poste algo no canal, e rode `telegram-discover`.

### Pré-visualizar mensagem sem enviar

```bash
npm run dev -- mock-telegram
```

Imprime no terminal o HTML que seria enviado ao Telegram para um jogo sintético (útil para conferir formato antes de configurar o bot).

### Como a deduplicação funciona

- Após enviar um sinal, o `eventId` do jogo vai para `.cache/telegram-sent.json` com timestamp
- Em execuções seguintes, o BETDAY consulta esse arquivo e **pula** jogos já enviados
- Entradas com mais de 24h são limpas automaticamente
- Para forçar reenvio (ex.: testes): apague o arquivo `.cache/telegram-sent.json`

### Desabilitar o Telegram

Deixe `TELEGRAM_BOT_TOKEN` ou `TELEGRAM_CHAT_ID` em branco no `.env`. O `today` continua gerando o relatório em arquivo `.md` normalmente, só não envia ao Telegram.

## Deploy em servidor cloud (rodando 24/7)

Por que: rodar o BETDAY num VPS resolve dois problemas de uma vez — (1) IPs de cloud passam pelo Cloudflare/Sofascore, e (2) o servidor fica sempre ligado, então os sinais chegam no Telegram mesmo com o seu PC desligado.

### Opção 1: Hetzner Cloud CX22 (€3.79/mês, recomendado)

1. **Criar VM**
   - Crie conta em [https://www.hetzner.com/cloud](https://www.hetzner.com/cloud)
   - Project → Add Server → Image **Ubuntu 22.04** → Type **CX22** (€3.79/mês)
   - Region: Helsinki ou Falkenstein (Europa funciona bem)
   - SSH Key: cole sua chave pública (ou use senha)
   - Create & Buy

2. **Copiar projeto pro servidor** (do seu Windows, PowerShell ou Git Bash):
   ```bash
   # Substitua <IP_DA_VM> pelo IP que a Hetzner deu
   scp -r C:/BETDAY/{src,deploy,package.json,package-lock.json,tsconfig.json,.env.example} root@<IP_DA_VM>:/opt/betday/
   ```
   (Crie /opt/betday primeiro: `ssh root@<IP> "mkdir -p /opt/betday"`)

3. **Rodar bootstrap no servidor**:
   ```bash
   ssh root@<IP_DA_VM>
   cd /opt/betday
   bash deploy/bootstrap.sh
   ```
   O script instala Node 20, cria usuário `betday`, faz build, instala systemd. Ao final imprime os próximos passos.

4. **Configurar `.env`** (no servidor):
   ```bash
   sudo -u betday cp /opt/betday/.env.example /opt/betday/.env
   sudo -u betday nano /opt/betday/.env
   # Preencha TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID
   ```

5. **Smoke test**:
   ```bash
   sudo -u betday /usr/bin/node /opt/betday/dist/cli.js debug-league --slug premier-league
   ```
   Esperado: `utId=17 ... seasonId=<numero>`. Se voltar 403, este IP do servidor também está bloqueado — abra ticket no Hetzner pedindo um IP novo, ou troque a região.

6. **Telegram funciona?**
   ```bash
   sudo -u betday /usr/bin/node /opt/betday/dist/cli.js telegram-test
   ```

7. **Ativar agendamento (a cada 15 min)**:
   ```bash
   sudo systemctl enable --now betday.timer
   systemctl list-timers betday.timer
   ```

8. **Acompanhar logs**:
   ```bash
   tail -f /var/log/betday/betday.log
   ```

Pronto. Toda partida aprovada vai cair no seu Telegram automaticamente.

### Opção 2: Oracle Cloud Always Free (vitalício)

Mesmas etapas, mas a VM é grátis para sempre (limite: 4 ARM vCPU + 24 GB RAM). Cadastro em [https://www.oracle.com/cloud/free](https://www.oracle.com/cloud/free) — pede cartão de crédito apenas para validação (não cobra). Use **Ampere A1 Compute** com Ubuntu 22.04. Depois siga os passos 2–8 acima.

### Opção 3: Docker (qualquer host com Docker)

Se preferir não mexer com systemd:

```bash
# No servidor:
cd /opt/betday
docker compose build
docker compose up -d betday-loop          # roda today a cada 15 min, restart automatico
docker compose logs -f betday-loop        # acompanhar logs
```

O serviço `betday-loop` no `docker-compose.yml` já tem o while-true embutido.

### Manutenção

| Operação | Comando |
|---------|---------|
| Atualizar código | `cd /opt/betday && git pull && npm ci && npm run build && sudo systemctl restart betday.timer` |
| Pausar | `sudo systemctl stop betday.timer` |
| Retomar | `sudo systemctl start betday.timer` |
| Forçar execução agora | `sudo systemctl start betday.service` |
| Ver últimos sinais enviados | `cat /opt/betday/.cache/telegram-sent.json \| python3 -m json.tool` |
| Reset dedup (reenvia todos) | `sudo -u betday rm /opt/betday/.cache/telegram-sent.json` |

## Sobre os dados (Sofascore)

O Sofascore **não oferece API pública oficial**. O BETDAY usa `api.sofascore.com/api/v1/*`, que é uma API interna não documentada, tolerada em volume baixo.

- **Rate-limit**: 2 req/s por padrão (ajustável em `RATE_LIMIT_RPS`)
- **Cache**: respostas são gravadas em `.cache/` com TTL por endpoint (5 min para Win Probability, 6h para standings, 24h para top players)
- **Termos de uso**: o ToS do Sofascore proíbe scraping comercial. Este projeto é para **uso pessoal e estudo**. Para uso em produto, migre para uma API paga (SportMonks, API-Football, Sportradar)

### Win Probability indisponível

O endpoint `/event/{id}/win-probability` pode retornar 404 se o modelo do Sofascore ainda não publicou predição para o jogo (acontece comumente >12h antes do kickoff). Nesses casos o jogo aparece como `❌ Descartado (modelo indisponivel)` no painel de triagem — rode novamente mais perto do horário da partida.

### Erro 403 / Cloudflare

Se receber `HTTP 403 ... Forbidden`, o Cloudflare bloqueou a requisição (vale tanto pra Node quanto pra `curl`). Causas comuns:

1. **IP residencial em CGNAT** (típico de operadoras brasileiras): o WAF da Sofascore às vezes filtra ranges inteiros.
2. **TLS fingerprint do Node.js** difere de Chrome real — o JA3 do Node não bate.

Caminhos para contornar (em ordem crescente de complexidade):

- **Rodar via VPN** (CloudFlare WARP, Mullvad, qualquer comercial). Simples e geralmente resolve.
- **Rodar em servidor cloud** (Linode, Hetzner, etc.) — ranges de cloud passam.
- **Usar uma biblioteca de TLS impersonation** (`cycletls`, `node-curl-impersonate`) — adiciona binário Go/C, fica fora do escopo desta versão.
- **Migrar para uma API esportiva oficial** (SportMonks ~US$30/mês, API-Football, Sportradar) — solução definitiva para uso comercial.

Enquanto não resolver, use `npm run dev -- mock-report` para validar a aplicação e o formato do relatório.

## Sobre as linhas "→ CoT"

O prompt original do Analista Esportivo pede uma **CoT** (Chain of Thought) por bloco. Como o BETDAY é **determinístico** (sem LLM), as linhas CoT são geradas por regras simples sobre os números coletados — não é raciocínio livre. O objetivo é entregar dados confiáveis e síntese formatada; o juízo final fica com você.

Se quiser CoT generativa, há um caminho de extensão: alimentar os blocos como contexto para a Anthropic API usando o prompt original como system message. Não está incluído nesta versão.

## Licença e responsabilidade

Uso por sua conta e risco. Apostas envolvem risco financeiro; este projeto é uma ferramenta analítica, não recomendação de aposta.
