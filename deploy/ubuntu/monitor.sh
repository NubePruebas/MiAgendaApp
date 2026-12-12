#!/usr/bin/env bash
# Vigila que la API local y la URL publica respondan (Ubuntu Server).
# Si falla dos veces seguidas, avisa por correo usando el SMTP de /etc/miagenda/api.env
# y avisa tambien cuando se recupera. Maximo un aviso por hora.
#
# Uso manual:
#   sudo /opt/miagenda/app/deploy/ubuntu/monitor.sh
#   sudo /opt/miagenda/app/deploy/ubuntu/monitor.sh --test-alert
set -euo pipefail

ENV_FILE="${ENV_FILE:-/etc/miagenda/api.env}"
APP_DIR="${APP_DIR:-/opt/miagenda/app}"
LOG_DIR="${LOG_DIR:-/var/log/miagenda}"
LOG_FILE="$LOG_DIR/monitor.log"
STATE_FILE="$LOG_DIR/monitor-state"
LOCAL_URL="${LOCAL_URL:-http://127.0.0.1:3001/api/health}"
TEST_ALERT=0
[[ "${1:-}" == "--test-alert" ]] && TEST_ALERT=1

mkdir -p "$LOG_DIR"

log() {
  local line
  line="[$(date '+%Y-%m-%d %H:%M:%S')] $*"
  echo "$line"
  echo "$line" >>"$LOG_FILE"
}

if [[ -f "$LOG_FILE" ]] && [[ "$(stat -c%s "$LOG_FILE")" -gt 5242880 ]]; then
  mv -f "$LOG_FILE" "$LOG_FILE.old"
fi

# Lee una variable del archivo de entorno sin ejecutarlo.
read_env() {
  local key="$1"
  [[ -f "$ENV_FILE" ]] || return 0
  sed -n "s/^${key}=//p" "$ENV_FILE" | head -n1 | sed -e 's/^"//' -e 's/"$//'
}

# Devuelve 0 solo si el healthcheck responde status=ok y database=up.
test_endpoint() {
  local url="$1" body
  body="$(curl -fsS --max-time 15 "$url" 2>/dev/null)" || return 1
  grep -q '"status":"ok"' <<<"$body" && grep -q '"database":"up"' <<<"$body"
}

send_alert() {
  local subject="$1" body="$2"
  if [[ ! -d "$APP_DIR/node_modules" ]]; then
    log "No encontre node_modules; no se pudo enviar el aviso."
    return 0
  fi
  if ENV_FILE="$ENV_FILE" node "$APP_DIR/deploy/ubuntu/monitor-alert.mjs" "$subject" "$body" 2>&1 |
    while IFS= read -r line; do log "aviso: $line"; done; then
    return 0
  fi
  log "El envio del aviso devolvio un error."
}

APP_URL="$(read_env APP_URL)"

if [[ "$TEST_ALERT" -eq 1 ]]; then
  send_alert "Prueba de monitoreo de MiAgendaApp" "$(cat <<EOF
Este es un aviso de prueba.

Si lo recibes, el monitoreo puede avisarte cuando la app se caiga.
Hora: $(date '+%Y-%m-%d %H:%M:%S')
EOF
)"
  exit 0
fi

LOCAL_OK=0
test_endpoint "$LOCAL_URL" && LOCAL_OK=1

PUBLIC_OK=1
PUBLIC_CHECKED=0
PUBLIC_HEALTH_URL=""
if [[ "$APP_URL" =~ ^https?:// ]]; then
  PUBLIC_HEALTH_URL="${APP_URL%/}/api/health"
  if [[ "$PUBLIC_HEALTH_URL" != "$LOCAL_URL" ]]; then
    PUBLIC_CHECKED=1
    PUBLIC_OK=0
    test_endpoint "$PUBLIC_HEALTH_URL" && PUBLIC_OK=1
  fi
fi

if [[ "$LOCAL_OK" -eq 1 && "$PUBLIC_OK" -eq 1 ]]; then OK=1; else OK=0; fi

FAILURES=0
WAS_DOWN=0
LAST_ALERT=0
if [[ -f "$STATE_FILE" ]]; then
  # Formato: fallos wasDown epochUltimoAviso
  read -r FAILURES WAS_DOWN LAST_ALERT <"$STATE_FILE" || true
  FAILURES="${FAILURES:-0}"
  WAS_DOWN="${WAS_DOWN:-0}"
  LAST_ALERT="${LAST_ALERT:-0}"
fi

if [[ "$OK" -eq 1 ]]; then FAILURES=0; else FAILURES=$((FAILURES + 1)); fi
if [[ "$FAILURES" -ge 2 ]]; then IS_DOWN=1; else IS_DOWN=0; fi
NOW="$(date +%s)"
COOLDOWN_OK=0
[[ $((NOW - LAST_ALERT)) -ge 3600 ]] && COOLDOWN_OK=1

log "local=$LOCAL_OK publica=$PUBLIC_OK fallos=$FAILURES"

if [[ "$IS_DOWN" -eq 1 ]] && { [[ "$WAS_DOWN" -eq 0 ]] || [[ "$COOLDOWN_OK" -eq 1 ]]; }; then
  send_alert "MiAgendaApp no responde" "$(cat <<EOF
MiAgendaApp no esta respondiendo.

API local: $([[ "$LOCAL_OK" -eq 1 ]] && echo bien || echo FALLA)
Pagina publica: $([[ "$PUBLIC_OK" -eq 1 ]] && echo bien || echo FALLA)
URL publica: $APP_URL
Hora: $(date '+%Y-%m-%d %H:%M:%S')

Revisa en la VM: journalctl -u miagenda-api -n 80 --no-pager
Si la VM o el equipo estan apagados o sin internet, este aviso no puede salir.
EOF
)"
  LAST_ALERT="$NOW"
elif [[ "$OK" -eq 1 && "$WAS_DOWN" -eq 1 ]]; then
  send_alert "MiAgendaApp se recupero" "$(cat <<EOF
MiAgendaApp volvio a responder.

API local: bien
Pagina publica: $([[ "$PUBLIC_CHECKED" -eq 0 ]] && echo "sin comprobar" || { [[ "$PUBLIC_OK" -eq 1 ]] && echo bien || echo FALLA; })
Hora: $(date '+%Y-%m-%d %H:%M:%S')
EOF
)"
  LAST_ALERT="$NOW"
fi

printf '%s %s %s\n' "$FAILURES" "$IS_DOWN" "$LAST_ALERT" >"$STATE_FILE"
exit 0
