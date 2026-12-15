#!/usr/bin/env bash
# Instalador de MiAgendaApp para Ubuntu Server.
#
# Requisitos:
#   1. El proyecto ya clonado en /opt/miagenda/app.
#   2. Ejecutar como root: sudo bash deploy/ubuntu/install.sh
#
# Deja instalado y activo:
#   - PostgreSQL con base y usuario propios (contraseña aleatoria).
#   - Node.js 24.
#   - La API + web compilada como servicio systemd (arranca sola y se reinicia).
#   - Respaldo diario a las 03:00 y monitoreo cada 5 minutos.
set -euo pipefail

APP_DIR="/opt/miagenda/app"
DATA_DIR="/var/lib/miagenda"
UPLOADS_DIR="$DATA_DIR/uploads"
BACKUP_DIR="/var/backups/miagenda"
LOG_FILE="/var/log/miagenda/autoupdate.log"
ENV_DIR="/etc/miagenda"
ENV_FILE="$ENV_DIR/api.env"
SERVICE_USER="miagenda"
DB_NAME="miagendaapp"
DB_USER="miagenda"

log() { printf '\n==> %s\n' "$*"; }
fail() { printf 'ERROR: %s\n' "$*" >&2; exit 1; }

[[ $EUID -eq 0 ]] || fail "Ejecuta con sudo: sudo bash deploy/ubuntu/install.sh"
[[ -f "$APP_DIR/package.json" ]] || fail "No encontre el proyecto en $APP_DIR. Clonalo ahi primero (ver deploy/ubuntu/README.md)."

log "Actualizando paquetes del sistema"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y
apt-get install -y curl ca-certificates gnupg lsb-release rsync openssl

# PostgreSQL 17 desde el repositorio oficial (Ubuntu 24.04 trae 16 y el respaldo
# de Windows viene de un servidor 17; un pg_dump mas viejo no puede leerlo).
log "Instalando PostgreSQL 17"
install -d /usr/share/postgresql-common/pgdg
curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt $(. /etc/os-release && echo "$VERSION_CODENAME")-pgdg main" \
  >/etc/apt/sources.list.d/pgdg.list
apt-get update -y
apt-get install -y postgresql-17 postgresql-client-17 postgresql-contrib-17

log "Instalando Node.js 24"
if ! command -v node >/dev/null 2>&1 || [[ "$(node -v | cut -c2- | cut -d. -f1)" -lt 22 ]]; then
  curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
  apt-get install -y nodejs
fi

log "Creando usuario y carpetas"
if ! id "$SERVICE_USER" >/dev/null 2>&1; then
  useradd --system --create-home --home-dir /opt/miagenda --shell /usr/sbin/nologin "$SERVICE_USER"
fi
mkdir -p "$UPLOADS_DIR" "$BACKUP_DIR" "$ENV_DIR" /var/log/miagenda
chown -R "$SERVICE_USER:$SERVICE_USER" /opt/miagenda "$DATA_DIR" "$BACKUP_DIR"
chmod 750 "$DATA_DIR" "$BACKUP_DIR"

log "Preparando PostgreSQL"
systemctl enable --now postgresql

if [[ ! -f "$ENV_FILE" ]]; then
  DB_PASS="$(openssl rand -hex 16)"
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_roles WHERE rolname='$DB_USER'" | grep -q 1; then
    sudo -u postgres psql -c "CREATE ROLE $DB_USER LOGIN PASSWORD '$DB_PASS'"
  else
    sudo -u postgres psql -c "ALTER ROLE $DB_USER WITH PASSWORD '$DB_PASS'"
  fi
  if ! sudo -u postgres psql -tAc "SELECT 1 FROM pg_database WHERE datname='$DB_NAME'" | grep -q 1; then
    sudo -u postgres createdb -O "$DB_USER" "$DB_NAME"
  fi
  cat > "$ENV_FILE" <<EOF
NODE_ENV=production
PORT=3001
DATABASE_URL="postgresql://$DB_USER:$DB_PASS@127.0.0.1:5432/$DB_NAME?schema=public"
APP_URL=http://127.0.0.1:3001
UPLOADS_DIR=$UPLOADS_DIR
LOG_LEVEL=info
# Demo publica: se restablece sola cada domingo a las 04:00.
# Pon false si ya no quieres demo publica.
DEMO_RESET_ENABLED=true
# Boton "Probar la demo" en la pantalla de acceso.
DEMO_LOGIN_ENABLED=true
# Contrasena de las cuentas demo (cambiala cada cierto tiempo).
DEMO_PASSWORD=DemoMiAgenda2026!
# Correo saliente (Gmail con contrasena de aplicacion):
# SMTP_HOST=smtp.gmail.com
# SMTP_PORT=465
# SMTP_SECURE=true
# SMTP_USER=soporte.web.jvela@gmail.com
# SMTP_PASS=xxxx xxxx xxxx xxxx
# SMTP_FROM="MiAgendaApp <soporte.web.jvela@gmail.com>"
EOF
  chown root:"$SERVICE_USER" "$ENV_FILE"
  chmod 640 "$ENV_FILE"
  log "Entorno creado en $ENV_FILE con contrasena de base generada."
else
  log "Se conserva el entorno existente en $ENV_FILE."
fi

AUTOUPDATE_CONF="$ENV_DIR/autoupdate.conf"
if [[ ! -f "$AUTOUPDATE_CONF" ]]; then
  cat > "$AUTOUPDATE_CONF" <<EOF
# Actualizacion automatica desde la rama production.
# El timer revisa cada 15 minutos y aplica solo si hay commits nuevos;
# antes de actualizar hace respaldo y, si algo falla, vuelve a la version anterior.
# Pon false para desactivarla (o: sudo systemctl disable --now miagenda-autoupdate.timer).
AUTO_UPDATE_ENABLED=true
EOF
  chmod 644 "$AUTOUPDATE_CONF"
  log "Actualizacion automatica configurada en $AUTOUPDATE_CONF."
else
  log "Se conserva la configuracion de actualizaciones en $AUTOUPDATE_CONF."
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

PG_PORT="$(pg_lsclusters -h | awk 'NR==1 {print $3}')"
[[ "$PG_PORT" == "5432" ]] || fail "PostgreSQL quedo en el puerto $PG_PORT en vez de 5432. Ajusta DATABASE_URL en $ENV_FILE y vuelve a ejecutar."

log "Instalando dependencias del proyecto"
cd "$APP_DIR"
chown -R "$SERVICE_USER:$SERVICE_USER" "$APP_DIR"
sudo -H -u "$SERVICE_USER" npm ci --include=dev
sudo -H -u "$SERVICE_USER" env DATABASE_URL="$DATABASE_URL" npm run db:generate -w @miagendaapp/api
sudo -H -u "$SERVICE_USER" env DATABASE_URL="$DATABASE_URL" npm run db:deploy

log "Compilando la web"
sudo -H -u "$SERVICE_USER" npm run build

log "Instalando servicios systemd"
chmod +x "$APP_DIR"/deploy/ubuntu/*.sh
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-api.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-backup.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-backup.timer" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-monitor.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-monitor.timer" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-demo.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-demo.timer" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-autoupdate.service" /etc/systemd/system/
install -m 0644 "$APP_DIR/deploy/ubuntu/miagenda-autoupdate.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable miagenda-api.service
# restart arranca el servicio la primera vez y recoge el codigo nuevo al actualizar.
systemctl restart miagenda-api.service
systemctl enable --now miagenda-backup.timer miagenda-monitor.timer miagenda-demo.timer miagenda-autoupdate.timer

log "Esperando a que la API responda"
ok=0
for _ in $(seq 1 30); do
  if curl -fsS --max-time 3 "http://127.0.0.1:3001/api/health" >/dev/null 2>&1; then
    ok=1
    break
  fi
  sleep 2
done
if [[ $ok -ne 1 ]]; then
  fail "La API no respondio. Revisa: journalctl -u miagenda-api -n 80 --no-pager"
fi

LAN_IP="$(hostname -I | awk '{print $1}')"

cat <<EOF

============================================================
 MiAgendaApp instalada y corriendo en esta maquina.
============================================================
 API local:      http://127.0.0.1:3001/api/health
 Desde la red:   http://$LAN_IP:3001
 Estado:         systemctl status miagenda-api
 Registros:      journalctl -u miagenda-api -f

 Configuracion:  $ENV_FILE
 Fotos y logos:  $UPLOADS_DIR
 Respaldos:      $BACKUP_DIR (diario 03:00)
 Monitoreo:      cada 5 minutos con aviso por correo
                 (configura SMTP en $ENV_FILE)
 Demo:           se restablece cada domingo 04:00
                 (DEMO_RESET_ENABLED=false para desactivarla)
 Actualizaciones: se revisan cada 15 minutos desde production
                 (AUTO_UPDATE_ENABLED=false en $AUTOUPDATE_CONF)

 Siguiente paso recomendado:
   1. Edita $ENV_FILE y agrega SMTP y la URL publica (APP_URL).
   2. sudo systemctl restart miagenda-api
   3. Configura Tailscale Funnel cuando quieras la URL fija.

 Para actualizar la app a mano:
   cd $APP_DIR && sudo -u $SERVICE_USER git pull && sudo bash deploy/ubuntu/install.sh
 Registro de actualizaciones automaticas: $LOG_FILE
============================================================
EOF
