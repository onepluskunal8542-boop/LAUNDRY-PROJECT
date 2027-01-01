-- LaundryDesk authoritative schema (generated from migrations)

-- LaundryDesk — 0001_init.sql
-- Foundation schema: shops, settings, token counter, owner membership, customers, orders, items, payments.
-- All business tables are shop-scoped; financial fields are NUMERIC(12,2); historical rows are deletion-restricted.

-- gen_random_uuid() is built into PostgreSQL 13+ core; no extension required.

CREATE TABLE IF NOT EXISTS shops (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 120),
    slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    timezone TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS shop_settings (
    shop_id UUID PRIMARY KEY REFERENCES shops(id) ON DELETE RESTRICT,
    receipt_header TEXT NOT NULL DEFAULT 'SHIVAAY LAUNDRY & DRY CLEANERS',
    receipt_footer TEXT NOT NULL DEFAULT 'Please keep your token number for collection.',
    upi_id TEXT,
    upi_qr_storage_path TEXT,
    token_max INTEGER NOT NULL DEFAULT 99999 CHECK (token_max BETWEEN 1 AND 99999),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Row-level lock target for atomic, sequential, never-reused token allocation (Phase 1).
CREATE TABLE IF NOT EXISTS shop_token_counters (
    shop_id UUID PRIMARY KEY REFERENCES shops(id) ON DELETE RESTRICT,
    last_token INTEGER NOT NULL DEFAULT 0 CHECK (last_token BETWEEN 0 AND 99999),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Maps Supabase Auth user_id (auth.users.id) to the shop owned by that user.
CREATE TABLE IF NOT EXISTS shop_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL,
    role TEXT NOT NULL DEFAULT 'owner' CHECK (role = 'owner'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (shop_id, user_id),
    UNIQUE (user_id)
);
CREATE INDEX IF NOT EXISTS idx_shop_members_shop ON shop_members (shop_id);

CREATE TABLE IF NOT EXISTS customers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
    full_name TEXT NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 120),
    phone_e164 TEXT NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
    phone_display TEXT,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (shop_id, phone_e164)
);
CREATE INDEX IF NOT EXISTS idx_customers_shop_name ON customers (shop_id, lower(full_name));
CREATE INDEX IF NOT EXISTS idx_customers_shop_created ON customers (shop_id, created_at DESC);

CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
    token_number INTEGER NOT NULL CHECK (token_number BETWEEN 1 AND 99999),
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
    status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
    estimated_total NUMERIC(12, 2) NOT NULL CHECK (estimated_total > 0),
    received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    expected_delivery_date DATE NOT NULL,
    closed_at TIMESTAMPTZ,
    receipt_sent_at TIMESTAMPTZ,
    notes TEXT,
    created_by UUID,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (shop_id, token_number),
    CONSTRAINT orders_closure_consistency CHECK (
        (status = 'OPEN' AND closed_at IS NULL) OR
        (status = 'CLOSED' AND closed_at IS NOT NULL)
    )
);
CREATE INDEX IF NOT EXISTS idx_orders_shop_status_received ON orders (shop_id, status, received_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_shop_customer ON orders (shop_id, customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_shop_delivery ON orders (shop_id, expected_delivery_date);

CREATE TABLE IF NOT EXISTS order_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    item_name TEXT NOT NULL CHECK (length(trim(item_name)) BETWEEN 1 AND 80),
    quantity INTEGER NOT NULL CHECK (quantity BETWEEN 1 AND 999),
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items (order_id, sort_order);
CREATE UNIQUE INDEX IF NOT EXISTS uq_order_items_order_name ON order_items (order_id, lower(item_name));

CREATE TABLE IF NOT EXISTS payments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE RESTRICT,
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE RESTRICT,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    method TEXT NOT NULL CHECK (method IN ('CASH', 'UPI')),
    idempotency_key TEXT NOT NULL CHECK (length(trim(idempotency_key)) BETWEEN 8 AND 128),
    recorded_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (shop_id, idempotency_key)
);
CREATE INDEX IF NOT EXISTS idx_payments_order_created ON payments (order_id, created_at DESC);

-- Financial figures are always derived from persisted payment rows, never from client input.
CREATE OR REPLACE VIEW order_financials AS
SELECT o.id AS order_id,
       o.shop_id,
       o.estimated_total,
       COALESCE(SUM(p.amount), 0)::NUMERIC(12, 2) AS total_received,
       (o.estimated_total - COALESCE(SUM(p.amount), 0))::NUMERIC(12, 2) AS remaining_balance
FROM orders o
LEFT JOIN payments p ON p.order_id = o.id
GROUP BY o.id, o.shop_id, o.estimated_total;

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_shops_updated_at ON shops;
CREATE TRIGGER trg_shops_updated_at BEFORE UPDATE ON shops
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_shop_settings_updated_at ON shop_settings;
CREATE TRIGGER trg_shop_settings_updated_at BEFORE UPDATE ON shop_settings
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_customers_updated_at ON customers;
CREATE TRIGGER trg_customers_updated_at BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

DROP TRIGGER IF EXISTS trg_orders_updated_at ON orders;
CREATE TRIGGER trg_orders_updated_at BEFORE UPDATE ON orders
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- LaundryDesk — 0002_rls_and_functions.sql
-- Defense-in-depth shop isolation enforced by PostgreSQL RLS plus the atomic token allocator.
-- The backend sets request.jwt.claims and SET LOCAL ROLE authenticated per transaction.

-- Helper functions live in public (Supabase owns the auth schema).

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
        CREATE ROLE authenticated NOLOGIN;
    END IF;
END
$$;

CREATE OR REPLACE FUNCTION public.laundydesk_current_user_id()
RETURNS UUID LANGUAGE sql STABLE AS $$
    SELECT (NULLIF(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')::uuid
$$;

CREATE OR REPLACE FUNCTION public.laundydesk_current_shop_id()
RETURNS UUID LANGUAGE sql STABLE AS $$
    SELECT sm.shop_id
    FROM shop_members sm
    WHERE sm.user_id = laundydesk_current_user_id()
$$;

-- Atomic sequential token allocation; called inside the order-creation transaction from Phase 1.
CREATE OR REPLACE FUNCTION allocate_order_token(p_shop_id UUID)
RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE
    v_token INTEGER;
    v_max INTEGER;
BEGIN
    -- The counter must never be mutable by clients; verify caller owns the shop.
    IF p_shop_id IS DISTINCT FROM laundydesk_current_shop_id() THEN
        RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
    END IF;

    INSERT INTO shop_token_counters (shop_id, last_token)
    VALUES (p_shop_id, 0)
    ON CONFLICT (shop_id) DO NOTHING;

    SELECT last_token + 1 INTO v_token
    FROM shop_token_counters
    WHERE shop_id = p_shop_id
    FOR UPDATE;

    SELECT token_max INTO v_max FROM shop_settings WHERE shop_id = p_shop_id;
    IF v_token > COALESCE(v_max, 99999) THEN
        RAISE EXCEPTION 'TOKEN_EXHAUSTED' USING ERRCODE = 'P0001';
    END IF;

    UPDATE shop_token_counters
    SET last_token = v_token, updated_at = now()
    WHERE shop_id = p_shop_id;

    RETURN v_token;
END;
$$;

ALTER TABLE shops ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_token_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE shop_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS shops_owner_select ON shops;
CREATE POLICY shops_owner_select ON shops
    FOR SELECT TO authenticated USING (id = laundydesk_current_shop_id());

DROP POLICY IF EXISTS shop_settings_owner_all ON shop_settings;
CREATE POLICY shop_settings_owner_all ON shop_settings
    FOR ALL TO authenticated
    USING (shop_id = laundydesk_current_shop_id())
    WITH CHECK (shop_id = laundydesk_current_shop_id());

DROP POLICY IF EXISTS shop_token_counters_owner_select ON shop_token_counters;
CREATE POLICY shop_token_counters_owner_select ON shop_token_counters
    FOR SELECT TO authenticated USING (shop_id = laundydesk_current_shop_id());

DROP POLICY IF EXISTS shop_members_owner_select ON shop_members;
CREATE POLICY shop_members_owner_select ON shop_members
    FOR SELECT TO authenticated USING (user_id = laundydesk_current_user_id());

DROP POLICY IF EXISTS customers_owner_all ON customers;
CREATE POLICY customers_owner_all ON customers
    FOR ALL TO authenticated
    USING (shop_id = laundydesk_current_shop_id())
    WITH CHECK (shop_id = laundydesk_current_shop_id());

DROP POLICY IF EXISTS orders_owner_all ON orders;
CREATE POLICY orders_owner_all ON orders
    FOR ALL TO authenticated
    USING (shop_id = laundydesk_current_shop_id())
    WITH CHECK (shop_id = laundydesk_current_shop_id());

DROP POLICY IF EXISTS order_items_owner_all ON order_items;
CREATE POLICY order_items_owner_all ON order_items
    FOR ALL TO authenticated
    USING (shop_id = laundydesk_current_shop_id())
    WITH CHECK (shop_id = laundydesk_current_shop_id());

DROP POLICY IF EXISTS payments_owner_all ON payments;
CREATE POLICY payments_owner_all ON payments
    FOR ALL TO authenticated
    USING (shop_id = laundydesk_current_shop_id())
    WITH CHECK (shop_id = laundydesk_current_shop_id());

-- Least-privilege runtime grants. No DELETE privilege on business records in v1.
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON shops TO authenticated;
GRANT SELECT, UPDATE ON shop_settings TO authenticated;
GRANT SELECT ON shop_token_counters TO authenticated;
GRANT SELECT ON shop_members TO authenticated;
GRANT SELECT, INSERT, UPDATE ON customers TO authenticated;
GRANT SELECT, INSERT, UPDATE ON orders TO authenticated;
GRANT SELECT, INSERT, UPDATE ON order_items TO authenticated;
GRANT SELECT, INSERT ON payments TO authenticated;
GRANT SELECT ON order_financials TO authenticated;
GRANT EXECUTE ON FUNCTION laundydesk_current_user_id() TO authenticated;
GRANT EXECUTE ON FUNCTION laundydesk_current_shop_id() TO authenticated;
GRANT EXECUTE ON FUNCTION allocate_order_token(UUID) TO authenticated;
