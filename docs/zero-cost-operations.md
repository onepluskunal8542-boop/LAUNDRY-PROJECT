# LaundryDesk — Zero-Cost Operations (₹0/month, forever)

Verified against the live accounts on 2027-01-02. **No card is on file anywhere.**

| Layer | Service | Plan | Monthly cost | Free allowance that matters |
|---|---|---|---|---|
| Database + Auth | Supabase | Free | **₹0** | 500 MB DB, 50k MAU auth; project pauses after 7 days idle |
| Backend API | Render | Free | **₹0** | 750 instance-hours; sleeps after 15 min idle |
| JS updates (OTA) | Expo EAS Update | Free | **₹0** | **1,000 monthly active users** |
| APK builds | Expo EAS Build | Free | **₹0** | **15 Android builds / month** |
| Code hosting | GitHub | Free | **₹0** | private repo |
| Distribution | Direct APK link | — | **₹0** | no Play Store fee |

**One shop, one or two phones ⇒ updates use ~0.1% of the free update allowance and
builds use at most a few percent.** There is no scenario where normal use of one shop's
app triggers a charge, because no payment method is registered.

## How updates stay free
- JavaScript/UI fixes ship as **OTA updates** (`scripts/publish-update.sh "message"`), which are
  free within 1,000 MAU. Do NOT rebuild an APK for JS changes — that burns the 15 build quota.
- A new APK is needed only for native changes (new native module, permission, SDK upgrade,
  icon/splash, package rename). Budget those: 15/month available.
- OTA is scoped by `runtimeVersion` (= `app.json` `version`), so an update can never be pushed
  onto an incompatible binary.

## What would cost money (and how to avoid it)
| Action | Cost | Avoid by |
|---|---|---|
| Google Play Store listing | **$25 one-time** (not monthly) | Distributing the APK directly + OTA. Only take this if you want Play's automatic updates and store presence. |
| Render Starter (no cold starts) | $7/mo | Keep the free plan; the app now shows "server is starting up" and retries. Or keep it warm with a free pinger (`docs/snippets/keep-warm.workflow.yml`). |
| Expo Starter | $19/mo | Not needed: free tier covers 1,000 MAU and 15 builds. |
| Supabase Pro | $25/mo | Not needed at one shop's data volume. Keep the project active (it pauses after 7 idle days — daily shop use prevents this). |
| Push notifications service | varies | Not used. |

## Guardrails already in place
- No payment method saved on Expo, Supabase or Render.
- `scripts/check-env.mjs` fails builds instead of shipping a misconfigured APK (prevents wasted build quota).
- OTA publishing is Android-only, avoiding the memory-heavy all-platform export.
- The app tolerates Render's free-tier sleep (60 s timeout, single retry, honest message).
- Keep-warm ping is available as a free GitHub Actions snippet.

## Monthly budget reality check
- 15 builds is plenty: the whole 1.0.0 release used 3 builds.
- 1,000 MAU is ~333× more than a single shop needs.
- If the business ever grows to several shops, revisit: multi-shop support needs paid tiers.

## Optional: fully self-hosted updates (only if Expo ever changes its free terms)
`expo-updates` can point at your own server (`updates.url`), served by a free Cloudflare
Worker/Pages project. That removes Expo from the loop entirely, at the cost of running the
update manifest server yourself. Not needed today — documented so you are not locked in.
