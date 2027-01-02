#!/usr/bin/env bash
# Emergency rollback: point the channel back at the previous working update.
# Costs ₹0 and reaches the phone on the next launch (no reinstall).
#
# Usage:  ./scripts/rollback-update.sh            # interactive pick of the last updates
#         ./scripts/rollback-update.sh --embedded # ignore OTA entirely, use the built-in bundle
set -euo pipefail
TOKEN_FILE="${EXPO_TOKEN_FILE:-$HOME/.eas-config/expo-token}"
if [ -z "${EXPO_TOKEN:-}" ] && [ -f "$TOKEN_FILE" ]; then
  EXPO_TOKEN=$(cat "$TOKEN_FILE")
  export EXPO_TOKEN
fi
if [ -z "${EXPO_TOKEN:-}" ]; then
  echo "No Expo token. Set EXPO_TOKEN or create $TOKEN_FILE" >&2
  exit 1
fi

cd "$(dirname "$0")/../mobile"
export XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$HOME/.eas-config}"
BRANCH="${OTA_BRANCH:-preview}"

if [ "${1:-}" = "--embedded" ]; then
  echo "Rolling the $BRANCH branch back to the bundle embedded in the installed APK…"
  npx eas update:rollback --branch "$BRANCH" --runtime-version "$(node -p "require('./app.json').expo.version")" --non-interactive
else
  echo "Recent updates on $BRANCH:"
  npx eas update:list --branch "$BRANCH" --limit 10 --non-interactive
  echo
  echo "Re-run with a group id:  ./scripts/rollback-update.sh <previous-group-id>"
  if [ $# -gt 0 ]; then
    npx eas update:republish --branch "$BRANCH" --group "$1" --non-interactive
  fi
fi
