#!/usr/bin/env bash
# Restaura un respaldo de MiAgendaApp (Ubuntu Server).
#
# Modo seguro (por defecto): restaura en una base temporal y solo comprueba
# que el respaldo sirve. No toca la base real.
#
#   sudo deploy/ubuntu/restore.sh /var/backups/miagenda/20260101-030000
#
# Restauracion real (detiene la API, restaura la base y, si se pide, las fotos):
#   sudo deploy/ubuntu/restore.sh /var/backups/miagenda/20260101-030000 --target miagendaapp --force --uploads
set -euo pipefail

ENV_FILE="${ENV_FILE:-/etc/miagenda/api.env}"
BACKUP_DIR_PATH="${1:-}"
TARGET_DB=""
FORCE=0
RESTORE_UPLOADS=0
UPLOADS_DIR="${UPLOADS_DIR:-/var/lib/miagenda/uploads}"

shift || true
while [[ $# -gt 0 ]]; do
  case "$1" in
    --target) TARGET_DB="${2:-}"; shift 2 ;;
    --force) FORCE=1; shift ;;
    --uploads) RESTORE_UPLOADS=1; shift ;;
    *) echo "Opcion desconocida: $1" >&2; exit 2 ;;
  esac
done

fail() { echo "ERROR: $*" >&2; exit 1; }
log() { echo "==> $*"; }

[[ -n "$BACKUP_DIR_PATH" ]] || fail "Indica la carpeta del respaldo. Ej: $0 /var/backups/miagenda/20260101-030000"
[[ -d "$BACKUP_DIR_PATH" ]] || fail "No existe la carpeta $BACKUP_DIR_PATH"
[[ -f "$BACKUP_DIR_PATH/miagendaapp.dump" ]] || fail "Falta miagendaapp.dump en el respaldo"
[[ -f "$ENV_FILE" ]] || fail "No encontre $ENV_FILE"

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a
: "${DATABASE_URL:?DATABASE_URL no esta definida}"

# Verifica la huella del manifiesto antes de tocar nada.
if [[ -f "$BACKUP_DIR_PATH/manifest.txt" ]]; then
  EXPECTED="$(sed -n 's/^dump_sha256=//p' "$BACKUP_DIR_PATH/manifest.txt" | head -n1)"
  ACTUAL="$(sha256sum "$BACKUP_DIR_PATH/miagendaapp.dump" | awk '{print $1}')"
  [[ "$EXPECTED" == "$ACTUAL" ]] || fail "La huella del respaldo no coincide (archivo danado o incompleto)"
  log "Huella SHA-256 verificada."
else
  log "Aviso: el respaldo no tiene manifest.txt; no se puede verificar la huella."
fi

BASE_URL="${DATABASE_URL%%\?*}"
read -r DB_USER DB_PASS DB_HOST DB_PORT DB_NAME < <(
  sed -E 's#^postgresql://([^:]+):([^@]*)@([^:/]+):?([0-9]*)/([^?]+).*#\1 \2 \3 \4 \5#' <<<"$BASE_URL"
)
DB_PORT="${DB_PORT:-5432}"

run_psql() {
  PGPASSWORD="$DB_PASS" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$1" -v ON_ERROR_STOP=1 "${@:2}"
}

# Crear y borrar bases requiere un superusuario; se usa el usuario postgres local.
run_admin() {
  sudo -u postgres psql -v ON_ERROR_STOP=1 "$@"
}

verify_counts() {
  local db="$1"
  local negocios citas usuarios
  negocios="$(run_psql "$db" -tAc 'SELECT count(*) FROM "Business"')"
  citas="$(run_psql "$db" -tAc 'SELECT count(*) FROM "Appointment"')"
  usuarios="$(run_psql "$db" -tAc 'SELECT count(*) FROM "User"')"
  log "Contenido restaurado: $negocios negocios, $citas citas, $usuarios usuarios."
}

if [[ -z "$TARGET_DB" ]]; then
  TEMP_DB="miagendaapp_restore_check"
  log "Restaurando en base temporal '$TEMP_DB' (no toca la base real)..."
  run_admin -c "DROP DATABASE IF EXISTS \"$TEMP_DB\"" >/dev/null
  run_admin -c "CREATE DATABASE \"$TEMP_DB\" OWNER \"$DB_USER\"" >/dev/null
  PGPASSWORD="$DB_PASS" pg_restore --dbname="postgresql://$DB_USER:$DB_PASS@$DB_HOST:$DB_PORT/$TEMP_DB" \
    --no-owner --no-privileges --exit-on-error "$BACKUP_DIR_PATH/miagendaapp.dump"
  verify_counts "$TEMP_DB"
  run_admin -c "DROP DATABASE IF EXISTS \"$TEMP_DB\"" >/dev/null
  log "Prueba completada. El respaldo sirve. La base real no se toco."
  exit 0
fi

[[ "$FORCE" -eq 1 ]] || fail "Para restaurar sobre una base real agrega --force"

# Si algo falla a mitad de la restauracion, no dejar la app apagada.
trap 'log "ERROR durante la restauracion; reiniciando la API..."; systemctl start miagenda-api.service || true' ERR

log "Deteniendo la API..."
systemctl stop miagenda-api.service || true

log "Recreando la base '$TARGET_DB'..."
run_admin -c "DROP DATABASE IF EXISTS \"$TARGET_DB\"" >/dev/null
run_admin -c "CREATE DATABASE \"$TARGET_DB\" OWNER \"$DB_USER\"" >/dev/null
PGPASSWORD="$DB_PASS" pg_restore --dbname="postgresql://$DB_USER:$DB_PASS@$DB_HOST:$DB_PORT/$TARGET_DB" \
  --no-owner --no-privileges --exit-on-error "$BACKUP_DIR_PATH/miagendaapp.dump"
verify_counts "$TARGET_DB"

if [[ "$RESTORE_UPLOADS" -eq 1 ]]; then
  [[ -d "$BACKUP_DIR_PATH/uploads" ]] || fail "El respaldo no incluye uploads"
  log "Restaurando fotos y logos en $UPLOADS_DIR ..."
  mkdir -p "$UPLOADS_DIR"
  rsync -a --delete "$BACKUP_DIR_PATH/uploads/" "$UPLOADS_DIR/"
  chown -R miagenda:miagenda "$UPLOADS_DIR" 2>/dev/null || true
fi

log "Iniciando la API..."
systemctl start miagenda-api.service
sleep 3
curl -fsS --max-time 10 "http://127.0.0.1:3001/api/health" >/dev/null || fail "La API no respondio tras restaurar"
log "Restauracion completada y API respondiendo."
