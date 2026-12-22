#!/usr/bin/env bash
# ControlSphere – installs the systemd units and the sudo rule. Run as root:
#   sudo bash scripts/install-service.sh [--update-only]
#
#   --update-only   leave controlsphere.service as it is; installs what the
#                   update from the web UI needs
#
# The templates are in deploy/systemd. Everything runs as the owner of this directory.

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TEMPLATES="$ROOT/deploy/systemd"
UNITS=/etc/systemd/system
SUDOERS=/etc/sudoers.d/controlsphere

die() { echo "ERROR: $*" >&2; exit 1; }

UPDATE_ONLY=false
case "${1:-}" in
  "") ;;
  --update-only) UPDATE_ONLY=true ;;
  *) die "unknown option: $1" ;;
esac

[ "$(id -u)" = 0 ] || die "please run with sudo"
command -v systemctl >/dev/null || die "systemd not found"
command -v visudo >/dev/null || die "sudo not found"

OWNER="$(stat -c %U "$ROOT")"
# The values end up in unit files and in a sudo rule
[[ "$OWNER" =~ ^[a-z_][a-z0-9_-]*$ ]] || die "unexpected owner of $ROOT: $OWNER"
[[ "$ROOT" =~ ^/[A-Za-z0-9/._-]+$ ]] || die "the path $ROOT contains characters that systemd units do not allow"
# npm can be outside of the PATH that sudo sets
NPM="$(command -v npm || sudo -u "$OWNER" -i command -v npm)" || die "npm not found"
SYSTEMCTL="$(command -v systemctl)"
SERVICE_PATH="$(dirname "$NPM"):/usr/local/go/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

render() {
  sed -e "s|@USER@|$OWNER|g" -e "s|@ROOT@|$ROOT|g" -e "s|@NPM@|$NPM|g" \
      -e "s|@PATH@|$SERVICE_PATH|g" -e "s|@SYSTEMCTL@|$SYSTEMCTL|g" "$TEMPLATES/$1" > "$TMP/$1"
}

NAMES=(controlsphere-update.service controlsphere-update.path)
$UPDATE_ONLY || NAMES+=(controlsphere.service)
for name in "${NAMES[@]}" sudoers; do render "$name"; done
# A broken file in sudoers.d can lock everyone out of sudo
visudo -cqf "$TMP/sudoers" || die "the sudo rule is not valid"

for name in "${NAMES[@]}"; do install -m 644 "$TMP/$name" "$UNITS/$name"; done
install -m 440 "$TMP/sudoers" "$SUDOERS"
install -d -o "$OWNER" -g "$(id -gn "$OWNER")" "$ROOT/logs"
# Left over from before the installation, it would start an update now
rm -f "$ROOT/logs/update-request"

systemctl daemon-reload
systemctl enable --quiet controlsphere-update.path
systemctl restart controlsphere-update.path
if ! $UPDATE_ONLY; then
  systemctl enable --quiet controlsphere.service
  systemctl restart controlsphere.service
fi
echo "Installed: ${NAMES[*]}, sudo rule for $OWNER"
