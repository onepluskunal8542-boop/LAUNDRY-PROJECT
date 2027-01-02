# Roles, permissions and account provisioning

Three access levels exist. The **role is never stored on the device** and is never accepted
from a client: `GET /me` resolves it from the database on every request, and every endpoint
re-checks it before doing anything.

| | DEVELOPER | OWNER | EMPLOYEE |
| --- | --- | --- | --- |
| Where the role lives | `platform_admins` row | `shop_members.role = 'owner'` | `shop_members.role = 'employee'` |
| Belongs to a business | no | one | one |
| Create / search / view orders | inspect any business | yes | yes |
| Record CASH | — | yes | yes |
| Verify UPI | — | yes | permission `payment.verify_upi` (default on) |
| Close an order | — | yes | permission `order.close` (default on) |
| Shop settings, UPI QR image | any business | own business only | never |
| Today's / monthly collections | all businesses | own business | **refused (403)** |
| Staff list and activity | all | own | no |
| Create accounts, suspend accounts | yes | no | no |
| Suspend a business | yes | no | no |
| Monitoring, audit trail | yes | no | no |

Server enforcement points:

```
GET  /dashboard, /analytics/monthly   require_permission("analytics.view")   owner only
POST /orders/{id}/payments (UPI)      require_permission("payment.verify_upi")
POST /orders/{id}/close               require_permission("order.close")
PATCH /settings, POST|DELETE /settings/upi-qr-image   require_owner
GET|POST /dev/*                       require_platform_admin
every business endpoint               active membership + active business, else 403
```

Second layer: Row Level Security. The API sets the verified user on the transaction
(`SET LOCAL ROLE authenticated` + `request.jwt.claims`), so every table is additionally
scoped by `laundydesk_current_shop_id()`, which now requires an **active** membership in an
**active** business. `platform_admins`, `platform_audit_logs` and `error_events` have no
client policies at all, so no app token can read them.

## Account provisioning

Public registration stays off. Accounts are created by the developer console
(`POST /dev/accounts`) or by `POST /dev/businesses`, which creates the business, its
settings row, its token counter and its owner login in one flow.

Two provisioning paths exist, chosen automatically:

1. **Supabase Admin API** — used when `SUPABASE_SERVICE_ROLE_KEY` is set on the backend.
   This is the supported path; the key never leaves the server and never ships in the APK.
2. **Direct provisioning** — used when no service-role key is configured. It writes the same
   rows GoTrue would (bcrypt password through `pgcrypto`, matching `auth.identities` row, and
   `confirmation_token`/`email_change` set to `''`, which GoTrue requires — NULL there makes
   every login fail with "Database error querying schema").

Both paths are tested; `GET /dev/accounts` shows which path created each account.

## Demo accounts (replace before hand-over)

| Role | Email | Notes |
| --- | --- | --- |
| Developer | `dev@laundydesk.app` | platform console, no shop |
| Owner | `owner.shop@gmail.com` | Shivaay Laundry & Dry Cleaners |
| Employee 01 | `staff1@shivaay.com` | created through the Admin API path |
| Employee 02 | `staff2@shivaay.com` | created through the direct provisioning path |

Passwords are **not** stored in Git. The current values were given to the owner in the chat;
change them from the developer console (create a new login) or with Supabase's password reset
before the app goes to a client.

## Audit trail

* `activity_logs` — order created, payment confirmed, order closed, settings changed.
  Owner-readable; employees cannot read it.
* `platform_audit_logs` — business created, business suspended/activated, account created,
  account updated, business inspected. Developer-only, append-only.

## Verified behaviour (2027-01-02, production database)

```
employee  /dashboard          403 PERMISSION_DENIED  analytics.view
employee  PATCH /settings     403 OWNER_ONLY
employee  DELETE /settings/upi-qr-image   403 OWNER_ONLY
employee  POST payment UPI    allowed (default permission on)
employee  POST payment UPI    403 PERMISSION_DENIED after the owner revoked payment.verify_upi
employee  POST /close         403 when order.close is revoked
owner     GET /dev/overview   403 "This area is restricted."
suspended member             403 ACCOUNT_SUSPENDED
suspended business           403 BUSINESS_SUSPENDED
developer GET /dashboard     403 SHOP_REQUIRED (developer is not a skeleton key)
```
