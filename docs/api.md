# LaundryDesk — API Reference

Base URL (Phase 0, local): `http://localhost:8000`
Interactive docs (non-production): `/docs`, OpenAPI `/openapi.json`
All business endpoints require `Authorization: Bearer <Supabase access JWT>`.

## Error format
```json
{ "error": { "code": "MISSING_TOKEN", "message": "Please sign in to continue.", "details": {} } }
```
Common codes: `MISSING_TOKEN` (401), `INVALID_TOKEN` (401), `NO_SHOP_ACCESS` (403), `VALIDATION_ERROR` (422), `RATE_LIMITED` (429), `INTERNAL_ERROR` (500), `DATABASE_NOT_CONFIGURED` / `DATABASE_UNAVAILABLE` (503).

## Implemented in Phase 0

| Method | Path | Auth | Description |
|---|---|---|---|
| GET / HEAD | `/health` | No | Returns `{"status":"ok","database":"ok","version":"0.1.0"}`; 503 if DB unreachable |
| GET | `/me` | Yes | Returns authenticated shop profile, settings, and role |

## Planned endpoints (Phases 1–4, not yet implemented)

| Method | Path | Purpose |
|---|---|---|
| PATCH | `/settings` | Configurable shop name, receipt header/footer, UPI ID |
| GET | `/orders/next-token-preview` | Non-allocating next-token estimate |
| POST | `/orders` | Atomic order creation with `Idempotency-Key` |
| GET | `/orders` | Search by token / mobile / name, status & cursor pagination |
| GET | `/orders/{id}` | Order detail, items, payments, DB-calculated balance |
| POST | `/orders/{id}/payments` | Cash/UPI manual confirmation, idempotent |
| POST | `/orders/{id}/close` | Idempotent closure requiring zero balance |
| POST | `/orders/{id}/receipt-sent` | Manual WhatsApp-sent tracking |
| GET | `/orders/{id}/receipt` | Server-rendered `wa_url` and message text |
| GET | `/dashboard` | Real counts and recent orders |
| GET | `/exports/orders` | Owner data export (CSV/JSON) |

**Note:** Planned endpoints are not registered in the running app and return 404 until their phase is implemented and approved.
