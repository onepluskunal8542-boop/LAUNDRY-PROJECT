# LaundryDesk — Updates, Versioning & Release Strategy

The shop owner installs the app **once**. After that:

| Change type | Delivery | Owner action |
|---|---|---|
| JS/TS code, UI, text, colours, validation, business logic, assets | **EAS Update (OTA)** on the `preview`/`production` channel | None — downloaded automatically, applied on next launch (or via the in-app "Restart now" banner) |
| New native module, permission, Expo SDK/React Native upgrade, package rename, icon/splash change | **New binary** (APK link or Play Store release) | Install/accept update |
| Data / settings changes | Backend or Supabase | None |

## How OTA is wired
- `expo-updates ~58.0.25` is a runtime dependency.
- `app.json` → `updates.url = https://u.expo.dev/<projectId>`, `checkAutomatically: ON_LOAD`, `fallbackToCacheTimeout: 8000`.
- `runtimeVersion.policy = "appVersion"` — an OTA update only reaches binaries whose `version` matches, so a JS bundle can never be pushed onto an incompatible native shell.
- `eas.json` → each build profile maps to a channel (`development`, `preview`, `production`); EAS created the `preview` channel and branch automatically on the first build.
- `hooks/useAppUpdate.ts` checks in the background on launch, downloads, then shows "An update has been downloaded. Restart to apply it." with a **Restart now** button on the Home screen. Update failures are silent and never block the owner.

## Publishing an update
```bash
cd mobile
eas update --branch preview --message "Fix token display on receipt"   # OTA, seconds
```
Check rollout state: `eas update:list --branch preview`.

## Shipping a new binary
```bash
# Owner-facing APK (self-hosted distribution)
eas build --platform android --profile preview

# Play Store (AAB, auto-increments versionCode)
eas build --platform android --profile production
eas submit --platform android --profile production
```
Bump `expo.version` for every native change — it drives both the store version and the OTA `runtimeVersion`.

## Google Play path (not yet started)
1. Create a Play Console account ($25 one-time) under the client's Google account.
2. Create the app (`com.laundydesk.app`), complete Data safety + Privacy policy.
3. Upload the production AAB to **Internal testing** first, install via the Play link, verify, then promote to Closed/Production.
4. Play then updates the app automatically; EAS Update remains usable for JS hotfixes on top.

## Rules of thumb
- Never republish an OTA update that assumes a new native module.
- Keep `expo.version` strictly increasing; never reuse a version for a different native shell.
- Roll back a bad OTA with `eas update:republish --branch preview --group <previous-group-id>`.
- Back up the Android keystore (`eas credentials`) — losing it blocks all future updates to the installed app.

## Version model after 1.1.0

- `eas.json` uses `appVersionSource: "local"`; `app.json` holds `version: 1.1.0` and
  `android.versionCode: 2`. `runtimeVersion` follows the app version, so this build's runtime
  is `1.1.0`.
- JS/UI changes → `./scripts/publish-update.sh "message"` (free, Android-only). The publish
  script prints the runtime version it is targeting; a mismatch means the installed APK will
  not receive the update.
- Only a new native module, a native config change, or a Play Store upload requires a new
  APK (`eas build -p android --profile preview`), which costs one of the 15 free monthly
  Android builds.
- The Expo access token is kept outside the repo at `~/.eas-config/expo-token` (mode 600,
  never committed). Usage: `EXPO_TOKEN=$(cat ~/.eas-config/expo-token) ./scripts/publish-update.sh "…"`.
