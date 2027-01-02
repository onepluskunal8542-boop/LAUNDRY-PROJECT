-- LaundryDesk — 0003_order_idempotency.sql
-- Adds a shop-scoped idempotency key to orders so a duplicated submit (double tap,
-- retried request, flaky connection) can never create a second order or a second token.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS idempotency_key TEXT
    CHECK (idempotency_key IS NULL OR length(trim(idempotency_key)) BETWEEN 8 AND 128);

CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_shop_idempotency
    ON orders (shop_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

COMMENT ON COLUMN orders.idempotency_key IS
    'Client-supplied Idempotency-Key of the create request; unique per shop.';
