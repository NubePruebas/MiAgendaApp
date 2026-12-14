#!/usr/bin/env bash
# Actualizacion automatica de MiAgendaApp (Ubuntu Server).
# Lo ejecuta miagenda-autoupdate.timer cada 15 minutos.
#
# Que hace:
#   1. Revisa si la rama production tiene commits nuevos en GitHub.
#   2. Si no hay nada nuevo, termina sin tocar nada.
#   3. Si hay algo nuevo, respalda la base y las fotos.
#   4. Aplica la actualizacion (solo avance limpio, sin mezclar historiales).
#   5. Ejecuta install.sh (dependencias, migraciones, compilacion y reinicio).
#   6. Si algo falla, vuelve a la version anterior y la reinstala.
#
# Uso manual:
#   sudo systemctl start miagenda-autoupdate.service
#   sudo /opt/miagenda/app/deploy/ubuntu/autoupdate.sh
#
# Desactivar:
#   Edita /etc/miagenda/autoupdate.conf y pon AUTO_UPDATE_ENABLED=false
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/miagenda/app}"
CONF_FILE="${AUTOUPDATE_CONF:-/etc/miagenda/autoupdate.conf}"
LOG_FILE="${AUTOUPDATE_LOG:-/var/log/miagenda/autoupdate.log}"
SERVICE_USER="miagenda"
BRANCH="${AUTOUPDATE_BRANCH:-production}"
LOCK_FILE="/run/miagenda-autoupdate.lock"

AUTO_UPDATE_ENABLED="true"
if [[ -f "$CONF_FILE" ]]; then
  # shellcheck disable=SC1090
  source "$CONF_FILE"
fi

log() {
  local line
  line="[$(date '+%Y-%m-%d %H:%M:%S')] $*"
  echo "$line"
  if [[ -d "$(dirname "$LOG_FILE")" ]]; then echo "$line" >>"$LOG_FILE"; fi
}

fail() { log "ERROR: $*"; exit 1; }

[[ $EUID -eq 0 ]] || fail "Ejecuta con sudo: sudo bash $APP_DIR/deploy/ubuntu/autoupdate.sh"

if [[ "${AUTO_UPDATE_ENABLED,,}" != "true" ]]; then
  log "Actualizacion automatica desactivada en $CONF_FILE. No se revisa nada."
  exit 0
fi

mkdir -p "$(dirname "$LOG_FILE")"
# Evita que el registro crezca sin limite.
if [[ -f "$LOG_FILE" ]] && [[ "$(stat -c%s "$LOG_FILE")" -gt 1048576 ]]; then
  mv -f "$LOG_FILE" "$LOG_FILE.old"
fi

# Evita que el timer y una ejecucion manual trabajen al mismo tiempo.
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  log "Ya hay una actualizacion en curso. Se omite esta revision."
  exit 0
fi

[[ -d "$APP_DIR/.git" ]] || fail "No encontre el repositorio git en $APP_DIR"

# Git se ejecuta como el usuario del servicio para no mezclar duenos de archivos.
git_run() {
  runuser -u "$SERVICE_USER" -- env HOME=/opt/miagenda git -C "$APP_DIR" "$@"
}

log "Revisando actualizaciones de la rama $BRANCH"

CURRENT_BRANCH="$(git_run rev-parse --abbrev-ref HEAD)"
[[ "$CURRENT_BRANCH" == "$BRANCH" ]] \
  || fail "El repositorio esta en la rama '$CURRENT_BRANCH', no en '$BRANCH'. Actualiza a mano."

DIRTY="$(git_run status --porcelain --untracked-files=no)"
[[ -z "$DIRTY" ]] \
  || fail "Hay cambios locales sin guardar en $APP_DIR. Actualiza a mano para no perderlos."

git_run fetch --prune --quiet origin "$BRANCH" \
  || fail "No se pudo consultar GitHub. Revisa la conexion del servidor."
OLD_COMMIT="$(git_run rev-parse HEAD)"
NEW_COMMIT="$(git_run rev-parse "origin/$BRANCH")"

if [[ "$OLD_COMMIT" == "$NEW_COMMIT" ]]; then
  log "Sin cambios: ya esta en la version ${OLD_COMMIT:0:7}."
  exit 0
fi

if ! git_run merge-base --is-ancestor HEAD "origin/$BRANCH"; then
  fail "La rama remota no continua el historial del servidor. Puede haber un cambio hecho dentro de la VM; actualiza a mano."
fi

log "Nueva version disponible: ${OLD_COMMIT:0:7} -> ${NEW_COMMIT:0:7}"

log "Respaldando base de datos y fotos antes de actualizar"
if ! bash "$APP_DIR/deploy/ubuntu/backup.sh" >>"$LOG_FILE" 2>&1; then
  fail "El respaldo fallo. No se actualiza nada. Revisa $LOG_FILE"
fi

log "Descargando nuevo codigo"
if ! git_run merge --ff-only --quiet "origin/$BRANCH" >>"$LOG_FILE" 2>&1; then
  fail "No se pudo aplicar la actualizacion con git. Revisa $LOG_FILE"
fi

log "Recompilando, migrando y reiniciando servicios (puede tardar varios minutos)"
if bash "$APP_DIR/deploy/ubuntu/install.sh" >>"$LOG_FILE" 2>&1; then
  log "Actualizacion aplicada: $(git_run log -1 --format='%h %s')"
  exit 0
fi

log "La actualizacion fallo. Volviendo a la version anterior (${OLD_COMMIT:0:7})"
git_run reset --hard --quiet "$OLD_COMMIT" >>"$LOG_FILE" 2>&1 || true

if bash "$APP_DIR/deploy/ubuntu/install.sh" >>"$LOG_FILE" 2>&1; then
  log "Rollback completado: la version anterior esta funcionando de nuevo."
else
  log "El rollback tambien fallo. Revisa $LOG_FILE y: journalctl -u miagenda-api -n 100 --no-pager"
fi
exit 1
