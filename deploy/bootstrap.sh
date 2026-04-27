#!/usr/bin/env bash
# BETDAY VPS bootstrap (Ubuntu 22.04+/Debian 12).
# Uso:
#   1. Suba o projeto para /opt/betday (ou clone do GitHub) — veja README.
#   2. Execute como root: sudo bash deploy/bootstrap.sh
#
# O script:
#   - cria usuario `betday` sem shell de login
#   - instala Node.js 20 (NodeSource)
#   - instala dependencias com `npm ci` e roda `npm run build`
#   - prepara /var/log/betday e ajusta permissoes
#   - copia/ativa systemd units
#   - imprime os proximos passos manuais (configurar .env e validar)

set -euo pipefail

PROJECT_DIR="${PROJECT_DIR:-/opt/betday}"
SERVICE_USER="${SERVICE_USER:-betday}"
NODE_MAJOR="20"

if [[ $EUID -ne 0 ]]; then
  echo "[BETDAY] Rode como root: sudo bash $0" >&2
  exit 1
fi

echo "[BETDAY] PROJECT_DIR=$PROJECT_DIR SERVICE_USER=$SERVICE_USER"

if [[ ! -d "$PROJECT_DIR" ]]; then
  echo "[BETDAY] Diretorio $PROJECT_DIR nao existe. Suba o projeto antes (ver README)." >&2
  exit 1
fi

if [[ ! -f "$PROJECT_DIR/package.json" ]]; then
  echo "[BETDAY] $PROJECT_DIR nao parece um projeto BETDAY (sem package.json)." >&2
  exit 1
fi

echo "[BETDAY] 1/6  Atualizando apt e instalando dependencias do sistema..."
apt-get update -y
apt-get install -y curl ca-certificates gnupg tzdata

if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | sed 's/v//' | cut -d. -f1)" -lt "$NODE_MAJOR" ]]; then
  echo "[BETDAY] 2/6  Instalando Node.js $NODE_MAJOR.x via NodeSource..."
  curl -fsSL https://deb.nodesource.com/setup_${NODE_MAJOR}.x | bash -
  apt-get install -y nodejs
else
  echo "[BETDAY] 2/6  Node.js ja instalado: $(node -v)"
fi

if ! id -u "$SERVICE_USER" >/dev/null 2>&1; then
  echo "[BETDAY] 3/6  Criando usuario $SERVICE_USER..."
  useradd --system --home "$PROJECT_DIR" --shell /usr/sbin/nologin "$SERVICE_USER"
else
  echo "[BETDAY] 3/6  Usuario $SERVICE_USER ja existe."
fi

mkdir -p /var/log/betday
chown -R "$SERVICE_USER:$SERVICE_USER" /var/log/betday "$PROJECT_DIR"

echo "[BETDAY] 4/6  Instalando dependencias e fazendo build..."
sudo -u "$SERVICE_USER" -H bash -lc "cd '$PROJECT_DIR' && npm ci && npm run build"

echo "[BETDAY] 5/6  Instalando systemd units..."
install -m 0644 "$PROJECT_DIR/deploy/systemd/betday.service" /etc/systemd/system/betday.service
install -m 0644 "$PROJECT_DIR/deploy/systemd/betday.timer" /etc/systemd/system/betday.timer

# Substitui o usuario no service caso o operador tenha customizado
sed -i "s/^User=.*/User=$SERVICE_USER/" /etc/systemd/system/betday.service
sed -i "s/^Group=.*/Group=$SERVICE_USER/" /etc/systemd/system/betday.service
sed -i "s|^WorkingDirectory=.*|WorkingDirectory=$PROJECT_DIR|" /etc/systemd/system/betday.service
sed -i "s|^EnvironmentFile=.*|EnvironmentFile=$PROJECT_DIR/.env|" /etc/systemd/system/betday.service
sed -i "s|^ExecStart=.*|ExecStart=/usr/bin/node $PROJECT_DIR/dist/cli.js today|" /etc/systemd/system/betday.service
sed -i "s|^ReadWritePaths=.*|ReadWritePaths=$PROJECT_DIR/reports $PROJECT_DIR/.cache /var/log/betday|" /etc/systemd/system/betday.service

systemctl daemon-reload

echo "[BETDAY] 6/6  Setup concluido. Proximos passos manuais:"
cat <<EOF

  1) Configure o .env:
       sudo -u $SERVICE_USER nano $PROJECT_DIR/.env
     (preencha TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID)

  2) Smoke test:
       sudo -u $SERVICE_USER /usr/bin/node $PROJECT_DIR/dist/cli.js debug-league --slug premier-league
     Esperado: "utId=17 ... seasonId=<numero>". Se der 403, este IP do servidor tambem esta bloqueado.

  3) Teste do Telegram:
       sudo -u $SERVICE_USER /usr/bin/node $PROJECT_DIR/dist/cli.js telegram-test

  4) Ative o agendamento (a cada 15 min):
       sudo systemctl enable --now betday.timer

  5) Verifique:
       systemctl status betday.timer
       systemctl list-timers betday.timer
       tail -f /var/log/betday/betday.log

EOF
