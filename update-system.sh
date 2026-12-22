#!/usr/bin/env bash
# ControlSphere – update a native (systemd) installation to the version on GitHub.
#
# Only moves the checked out branch forward. Commits and changes that are not on
# GitHub are never discarded: if they are in the way, the update stops before it
# has changed anything. Build, restart, health check and rollback are the job of
# scripts/deploy.sh.
#
# Started by controlsphere-update.service when the web UI asks for it, or by hand:
#   ./update-system.sh      (as the owner of the directory, not with sudo)

set -Eeuo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_URL="${CS_UPDATE_REPO:-https://github.com/Timexx/ControlSphere.git}"
export CS_STATUS_FILE="$ROOT/logs/update-status.json"
export GIT_TERMINAL_PROMPT=0
FINISHED=false

say() { printf '[update %s] %s\n' "$(date +%H:%M:%S)" "$*"; }

stop() {   # CODE MESSAGE
  say "STOPPED: $2"
  write_status failed "$1" "$2"
  FINISHED=true
  exit 1
}

finish() {
  say "$1"
  write_status completed "" "$1"
  FINISHED=true
  exit 0
}

on_exit() {
  local code=$?
  if ! $FINISHED; then write_status failed unknown "The script ended with code $code"; fi
  finalize_log "$code"
  # systemd ends what is left of the service: let tee write the last lines first
  exec >/dev/null 2>&1
  wait
}

# Everything in a function: bash has read it completely before git replaces this file.
main() {
  local owner
  owner="$(stat -c %U "$ROOT")"
  if [ "$(id -un)" != "$owner" ]; then
    echo "Please run this as '$owner', the owner of $ROOT." >&2
    exit 2
  fi
  cd "$ROOT"
  mkdir -p logs

  # The same lock as deploy.sh, held over both: no build may run while git changes the files.
  exec 9>"$ROOT/server/.deploy.lock"
  if ! flock -n 9; then
    echo "Another update or deploy is running." >&2
    exit 3
  fi

  source scripts/update-status.sh
  source scripts/log-helper.sh
  init_log update
  rotate_logs update 10
  enable_logging
  trap on_exit EXIT

  write_status pulling
  local branch before target behind
  branch="$(git symbolic-ref --quiet --short HEAD)" || stop no_branch "No branch is checked out in $ROOT."
  before="$(git rev-parse HEAD)"
  target="refs/remotes/origin/$branch"

  say "fetching $branch from $REPO_URL"
  git fetch "$REPO_URL" "+refs/heads/$branch:$target" || stop fetch_failed "Could not fetch $branch from $REPO_URL."

  if git merge-base --is-ancestor "$target" HEAD; then
    say "nothing newer on GitHub"
  elif git merge-base --is-ancestor HEAD "$target"; then
    behind="$(git rev-list --count "HEAD..$target")"
    say "moving $branch forward by $behind commits"
    git merge --ff-only --no-stat "$target" || \
      stop local_changes "Changed files in the way: $(git diff --name-only HEAD | head -5 | paste -sd ' ')"
  else
    stop diverged "$branch has $(git rev-list --count "$target..HEAD") commits that are not on GitHub."
  fi

  if [ "$(cat server/.next/BUILD_SHA 2>/dev/null)" = "$(git rev-parse HEAD)" ]; then
    finish "Already up to date"
  fi

  local code=0
  CS_DEPLOY_LOCKED=1 bash scripts/deploy.sh || code=$?
  case "$code" in
    0) finish "Updated from ${before:0:7} to $(git rev-parse --short HEAD)" ;;
    3) stop rolled_back "The new version did not start. The previous one is running again." ;;
    4) stop down "The new version did not start, and neither did the previous one." ;;
    *) stop build_failed "The new version could not be built. The previous one is still running." ;;
  esac
}

main "$@"
