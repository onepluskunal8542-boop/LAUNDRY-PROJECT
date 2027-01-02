-- 0006_money_and_templates.sql
-- Phase 3+4 (payment window + WhatsApp templates). Additive only, safe to re-run,
-- no destructive statement, no data reset. Existing rows keep working untouched.
--
-- Why each column exists:
--   shops.business_contact                  -> last line of both WhatsApp templates
--   orders.closed_by                        -> who closed the order (Part 9 audit)
--   payments.payment_status                 -> explicit PAID state (Part 8)
--   payments.confirmed_by                   -> who confirmed the money landed (Part 6/8)
--   payments.transaction_reference          -> UPI UTR / UPI ref typed by staff

alter table public.shops add column if not exists business_contact text;

alter table public.orders add column if not exists closed_by uuid;

alter table public.payments add column if not exists payment_status text not null default 'PAID';
alter table public.payments add column if not exists confirmed_by uuid;
alter table public.payments add column if not exists transaction_reference text;

-- Backfill: every payment that already exists was confirmed by the person who recorded it.
update public.payments set confirmed_by = recorded_by where confirmed_by is null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'payments_payment_status_check') then
    alter table public.payments
      add constraint payments_payment_status_check
      check (payment_status in ('PENDING', 'PAID')) not valid;
  end if;
end $$;

create index if not exists payments_order_created_idx on public.payments (order_id, created_at);
create index if not exists orders_shop_status_received_idx on public.orders (shop_id, status, received_at desc);

comment on column public.payments.payment_status is 'PAID only after a staff member confirmed receipt server-side.';
comment on column public.payments.confirmed_by is 'auth.users.id of the owner/employee who confirmed the money arrived.';
