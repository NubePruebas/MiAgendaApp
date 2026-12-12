#!/usr/bin/env bash
# Respaldo de la base de datos y de las fotos subidas (Ubuntu Server).
# Lo ejecuta el timer miagenda-backup.timer todos los dias a las 03:00.
#
# Uso manual:
#   sudo /opt/miagenda/app/deploy/ubuntu/backup.sh
#   sudo KEEP_DAYS=30 /opt/miagenda/app/deploy/ubuntu/backup.sh
set -euo pipefail

ENV_FILE="${ENV_FILE:-/etc/miagenda/api.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/miagenda}"
KEEP_DAYS="${KEEP_DAYS:-14}"
LOG_FILE="$BACKUP_DIR/backup.log"
STAMP="$(date +%Y%m%d-%H%M%S)"
DIR="$BACKUP_DIR/$STAMP"

log() {
  local line
  line="[$(date '+%Y-%m-%d %H:%M:%S')] $*"
  echo "$line"
  if [[ -d "$BACKUP_DIR" ]]; then echo "$line" >>"$LOG_FILE"; fi
}

fail() { log "ERROR: $*"; exit 1; }

[[ -f "$ENV_FILE" ]] || fail "No encontre $ENV_FILE"
mkdir -p "$BACKUP_DIR"
chmod 750 "$BACKUP_DIR"

# Carga DATABASE_URL y UPLOADS_DIR del entorno del servicio.
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

: "${DATABASE_URL:?DATABASE_URL no esta definida en $ENV_FILE}"
# pg_dump/libpq no entiende el parametro ?schema=public de Prisma: se descarta.
PG_URL="${DATABASE_URL%%\?*}"
UPLOADS_DIR="${UPLOADS_DIR:-/var/lib/miagenda/uploads}"

# Evita que el registro crezca sin limite.
if [[ -f "$LOG_FILE" ]] && [[ "$(stat -c%s "$LOG_FILE")" -gt 5242880 ]]; then
  mv -f "$LOG_FILE" "$LOG_FILE.old"
fi

log "Iniciando respaldo $STAMP"

if command -v systemctl >/dev/null 2>&1; then
  systemctl is-active --quiet postgresql || systemctl start postgresql || fail "PostgreSQL no esta activo"
fi

mkdir -p "$DIR"
chmod 700 "$DIR"

log "Respaldando base de datos..."
pg_dump --dbname="$PG_URL" --format=custom --file="$DIR/miagendaapp.dump"
DUMP_BYTES="$(stat -c%s "$DIR/miagendaapp.dump")"
[[ "$DUMP_BYTES" -ge 1024 ]] || fail "El respaldo de la base quedo vacio o incompleto"

if [[ -d "$UPLOADS_DIR" ]]; then
  log "Respaldando fotos y logos..."
  cp -a "$UPLOADS_DIR" "$DIR/uploads"
fi

HASH="$(sha256sum "$DIR/miagendaapp.dump" | awk '{print $1}')"
cat >"$DIR/manifest.txt" <<EOF
fecha=$STAMP
base=miagendaapp
dump_sha256=$HASH
dump_bytes=$DUMP_BYTES
uploads_incluidos=$([[ -d "$DIR/uploads" ]] && echo true || echo false)
EOF

# Copia opcional fuera del equipo (otro disco, USB, carpeta de red).
if [[ -n "${BACKUP_COPY_TO:-}" ]]; then
  log "Copiando respaldo fuera del equipo a $BACKUP_COPY_TO ..."
  mkdir -p "$BACKUP_COPY_TO"
  rm -rf "${BACKUP_COPY_TO:?}/$STAMP"
  cp -a "$DIR" "$BACKUP_COPY_TO/$STAMP"
  EXT_HASH="$(sha256sum "$BACKUP_COPY_TO/$STAMP/miagendaapp.dump" | awk '{print $1}')"
  [[ "$EXT_HASH" == "$HASH" ]] || fail "La copia externa no coincide con el respaldo original"
  log "Copia externa verificada."
fi

# Retencion: borra respaldos viejos, pero conserva siempre el mas reciente.
NOW="$(date +%s)"
mapfile -t OLD < <(
  for d in "$BACKUP_DIR"/*/; do
    name="$(basename "$d")"
    [[ "$name" =~ ^[0-9]{8}-[0-9]{6}$ ]] || continue
    age_days=$(( (NOW - $(stat -c %Y "$d")) / 86400 ))
    (( age_days > KEEP_DAYS )) || continue
    printf '%s %s\n' "$(stat -c %Y "$d")" "$d"
  done | sort -n | awk '{print $2}'
)
if (( ${#OLD[@]} > 1 )); then
  for ((i = 0; i < ${#OLD[@]} - 1; i++)); do
    rm -rf "${OLD[$i]}"
    log "Respaldo antiguo eliminado: $(basename "${OLD[$i]}")"
  done
fi

log "Respaldo completado: $DIR (base $((DUMP_BYTES / 1024)) KB)"
