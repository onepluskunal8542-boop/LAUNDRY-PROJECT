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
