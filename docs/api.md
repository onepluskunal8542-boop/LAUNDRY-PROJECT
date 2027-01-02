# LaundryDesk — API Reference

Base URL (production): `https://laundydesk-api.onrender.com`
All business endpoints require `Authorization: Bearer <Supabase access JWT>`.
Production has `/docs` disabled; use this document.

## Error envelope
```json
{ "error": { "code": "BALANCE_OUTSTANDING", "message": "₹250.00 is still outstanding…", "details": { "remaining_balance": "250.00" } } }
```

| Code | HTTP | Meaning |
|---|---|---|
| `MISSING_TOKEN` / `INVALID_TOKEN` | 401 | No or bad bearer token |
| `NO_SHOP_ACCESS` | 403 | Authenticated but not linked to a shop |
| `ORDER_NOT_FOUND` | 404 | Not found **or** belongs to another shop |
| `VALIDATION_ERROR` | 422 | Payload invalid (see `details.fields`) |
| `INVALID_PHONE` | 422 | Not a 10-digit Indian number or `+CC…` |
| `PAYMENT_EXCEEDS_BALANCE` | 422 | Amount > outstanding balance |
| `MISSING_IDEMPOTENCY_KEY` | 422 | Payment without `Idempotency-Key` |
| `BALANCE_OUTSTANDING` | 409 | Close attempted with money due |
| `ORDER_CLOSED` | 409 | Payment attempted on a closed order |
| `TOKEN_LIMIT_REACHED` | 409 | Token range exhausted |
| `RATE_LIMITED` | 429 | Too many requests |
| `DATABASE_*` | 503 | Database unavailable/not configured |

## Endpoints

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Liveness + DB check (no auth) |
| GET | `/me` | Role, permissions, shop and settings (shop is null for a developer) |
| GET | `/settings` | Same as `/me` |
| PATCH | `/settings` | Update shop name, business contact, receipt header/footer, UPI ID |
| GET | `/orders/next-token-preview` | Next token **estimate** — never reserves |
| POST | `/orders` | Create order; allocates token atomically |
| GET | `/orders` | List/search: `?q=&status_filter=OPEN\|CLOSED&limit=&offset=` |
| GET | `/orders/{id}` | Order detail with items, payments, balance |
| GET | `/orders/{id}/receipt?template=order\|delivery` | Server-built WhatsApp message + `wa_url` (Template A default, Template B only once closed) |
| POST | `/orders/{id}/receipt-sent` | Owner-confirmed "receipt sent" (204) |
| GET | `/orders/{id}/upi-qr` | PNG UPI QR for the outstanding balance (`image/png`, `Cache-Control: no-store`) |
| GET | `/orders/{id}/upi-link` | `{ payload, shop_name, upi_id, source, amount }` (`payload` is `null` without a UPI ID) |
| POST | `/settings/upi-qr-image` | Store the owner's own QR image (base64 JSON, re-encoded to PNG ≤256 KB) |
| GET | `/settings/upi-qr-image` | The uploaded QR image (PNG, 404 when none) |
| DELETE | `/settings/upi-qr-image` | Remove the uploaded QR image (204) |
| POST | `/orders/{id}/payments` | Record cash/UPI payment (requires `Idempotency-Key`, optional `transaction_reference`) |
| POST | `/orders/{id}/close` | Close order (zero balance required, idempotent) |
| GET | `/dashboard` | Open/closed counts, outstanding, today's collections |

### POST /orders
Headers: `Idempotency-Key` (optional but recommended; 8–128 chars).
```json
{
  "customer": { "full_name": "Ravi Kumar", "phone": "9876543210" },
  "items": [ { "item_name": "Shirt", "quantity": 3 }, { "item_name": "Trouser", "quantity": 2 } ],
  "estimated_total": "850.00",
  "advance_amount": "200.00",
  "advance_method": "UPI",
  "expected_delivery_date": "2027-01-04"
}
```
Response `201` includes `token_number`, `token_display` (`"00001"`), `remaining_balance`, `items`, `payments`.

**Guarantees**
- Token allocated only after validation, inside the same transaction as the order (`allocate_order_token()` locks the counter row).
- Replaying the same `Idempotency-Key` returns the original order and consumes no second token.
- The advance, if any, is stored as an ordinary payment row.
- Balance is always `estimated_total − SUM(payments)` computed server-side.

### Developer endpoints (`/dev/*`)

Every route requires a `platform_admins` row; shop accounts receive `403 This area is restricted.`

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/dev/overview` | Businesses with today/month/all-time collections + headcount and error counts |
| GET | `/dev/businesses` | Same list, flat |
| GET | `/dev/businesses/{id}` | Detail: members, recent orders, monthly history (audited) |
| POST | `/dev/businesses` | Create business + settings + owner login |
| PATCH | `/dev/businesses/{id}/status` | Activate / suspend a business |
| GET | `/dev/accounts` | Every owner/employee/developer login |
| POST | `/dev/accounts` | Provision a login (Admin API or direct provisioning) |
| PATCH | `/dev/accounts/{id}` | Suspend, reactivate, rename, change role or permissions |
| GET | `/dev/monitoring` | Errors 24h/7d, auth failures, payment failures, recent failures |
| GET | `/dev/audit` | Platform audit trail |

### Role-gated shop endpoints

| Endpoint | Requirement |
| --- | --- |
| `GET /dashboard`, `GET /analytics/monthly` | `analytics.view` (owner) |
| `POST /orders/{id}/payments` with `method = UPI` | `payment.verify_upi` |
| `POST /orders/{id}/close` | `order.close` |
| `PATCH /settings`, `POST|DELETE /settings/upi-qr-image` | owner only |

### GET /orders/{id}/receipt

`template` is optional and defaults to `order`, so builds installed before 1.1.2 keep working.

| `template` | Content | Allowed when |
| --- | --- | --- |
| `order` (default) | Template A — new-order receipt. The `Advance Received` line is omitted entirely when the advance is ₹0; `Collection Date` comes from the stored order. | any order |
| `delivery` | Template B — delivered + payment confirmation, cumulative amount actually received and combined methods (`CASH + UPI`). | order must be closed, else `409 ORDER_NOT_CLOSED` |

Both return `{order_id, token_display, message, wa_url, phone_e164, template}`. Nothing is
sent by the API — the app opens `wa.me` and the shopkeeper presses send.

### POST /orders/{id}/payments
```json
{ "amount": "500.00", "method": "UPI", "note": "Paid by customer's brother" }
```
Requires `Idempotency-Key`. `note` is optional, 1–200 characters after trimming.
Body: `{amount, method, note?, transaction_reference?}`. The stored row records
`payment_status = "PAID"`, `confirmed_by` (the authenticated user) and, for UPI, the
reference the staff typed. Rejects overpayment, zero/negative amounts, and payments on a
closed order.

### GET /orders/{id}/upi-qr and /orders/{id}/upi-link
The QR endpoint returns the owner's **uploaded** image when one exists (header
`X-QR-Source: uploaded`), otherwise a QR generated from the UPI ID with the exact balance
(`X-QR-Source: generated`). Nothing is ever cached (`Cache-Control: no-store`).

Generated intents look like:

```
upi://pay?pa=shop%40upi&pn=Shivaay%20Laundry%20%26%20Dry%20Cleaners&am=750.00&cu=INR&tn=Token%2000003
```

- `am` is the current server-calculated balance (omitted when ₹0).
- `409 UPI_NOT_CONFIGURED` when the shop has neither a UPI ID nor an uploaded QR image.
- Uploaded images are capped at 700 KB on the wire, re-encoded to PNG, downscaled to
  ≤1024px and rejected unless they decode as a real image (`INVALID_IMAGE`).
- No payment gateway is involved: the owner still records the payment manually after
  seeing it land.

### POST /orders/{id}/close
Requires zero balance. Repeat calls return the same closed order. `closed_at` is set once.

## What is intentionally absent
- Public registration, multi-user roles, branches, subscriptions
- Payment gateway integration (the UPI QR is a standard intent; confirmation stays manual)
- WhatsApp send/delivery status (click-to-chat only)
- Delete/edit of orders or payments
- Offline queuing of financial writes
