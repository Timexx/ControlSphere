#!/usr/bin/env bash
# Progress of an update for the web UI. Sourced by update-system.sh and deploy.sh;
# does nothing unless CS_STATUS_FILE is set.

json_escape() {
  local s="${1//[$'\001'-$'\037']/ }"
  s="${s//\\/\\\\}"
  printf '%s' "${s//\"/\\\"}"
}

# write_status PHASE [CODE] [MESSAGE]
write_status() {
  [ -n "${CS_STATUS_FILE:-}" ] || return 0
  printf '{"phase":"%s","code":"%s","message":"%s","timestamp":"%s"}\n' \
    "$1" "${2:-}" "$(json_escape "${3:-}")" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
    > "$CS_STATUS_FILE.tmp" && mv -f "$CS_STATUS_FILE.tmp" "$CS_STATUS_FILE" || true
}
