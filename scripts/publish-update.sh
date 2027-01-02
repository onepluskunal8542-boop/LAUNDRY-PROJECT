#!/usr/bin/env bash
# Publish an over-the-air JavaScript update — costs ₹0 on Expo's free plan.
#
# Free plan allowances (verified 2027-01): 1,000 monthly active users for updates,
# 15 Android builds per month. A single laundry shop uses 1-3 devices, so updates
# sit hundreds of times below the free ceiling.
#
# Usage:  ./scripts/publish-update.sh "fix: token label spacing"
set -euo pipefail

MESSAGE="${1:-update}"
BRANCH="${OTA_BRANCH:-preview}"
cd "$(dirname "$0")/../mobile"

if [ -z "${EXPO_TOKEN:-}" ]; then
  echo "EXPO_TOKEN is not set. Create one at https://expo.dev/settings/access-tokens" >&2
  exit 1
fi

RUNTIME_VERSION=$(node -p "require('./app.json').expo.version")
echo "Runtime version (must match the installed APK): $RUNTIME_VERSION"
echo "Branch/channel: $BRANCH"

# Android only on purpose: bundling every platform at once exhausts memory, and the
# product is Android-only. This keeps the operation free and repeatable.
npx eas update \
  --branch "$BRANCH" \
  --environment preview \
  --platform android \
  --message "$MESSAGE" \
  --non-interactive

echo
echo "Published. The owner gets it on the next launch; the home screen offers 'Restart now'."
echo "Installed APKs on a different runtime version will NOT receive this update —"
echo "bump app.json version and build a new APK only when native code changes."
