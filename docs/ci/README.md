# CI and scheduled backup workflows

GitHub blocks token-based pushes that create files under `.github/workflows/` unless the
token carries the `workflow` scope, so these two workflow files are kept here as ready-made
templates. Activate them with any of:

1. **GitHub web UI (no token changes):** open the repository → *Add file → Create new file* →
   path `.github/workflows/ci.yml` → paste the contents of `docs/ci/ci.yml` → commit.
   Repeat with `.github/workflows/backup.yml`.
2. **Or** create a new personal access token with the `workflow` scope and run
   `git mv docs/ci/*.yml .github/workflows/ && git commit -m "Enable CI" && git push`.

| File | Activates |
| --- | --- |
| `ci.yml` | On every push: backend `pytest`, mobile `tsc --noEmit`, mobile tests, Android bundle check. A failing build therefore cannot be published as an update. |
| `backup.yml` | Nightly 01:00 IST export of orders/payments/customers/settings to a 90-day artifact. Needs the repository secret `DATABASE_URL`. |
