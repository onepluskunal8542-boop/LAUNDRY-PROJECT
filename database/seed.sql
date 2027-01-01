-- LaundryDesk — seed.sql
-- Inserts the initial shop and configurable defaults only. No sample customers, orders, or payments.
-- Owner membership row is added separately after the owner is provisioned in Supabase Auth:
--   INSERT INTO shop_members (shop_id, user_id, role)
--   SELECT id, '<OWNER_SUPABASE_AUTH_UUID>'::uuid, 'owner' FROM shops WHERE slug = 'shivaay-laundry';

INSERT INTO shops (name, slug, currency, timezone)
VALUES ('Shivaay Laundry & Dry Cleaners', 'shivaay-laundry', 'INR', 'Asia/Kolkata')
ON CONFLICT (slug) DO NOTHING;

INSERT INTO shop_settings (shop_id, receipt_header, receipt_footer, token_max)
SELECT id,
       'SHIVAAY LAUNDRY & DRY CLEANERS',
       'Please keep your token number for collection.',
       99999
FROM shops
WHERE slug = 'shivaay-laundry'
ON CONFLICT (shop_id) DO NOTHING;

INSERT INTO shop_token_counters (shop_id, last_token)
SELECT id, 0 FROM shops WHERE slug = 'shivaay-laundry'
ON CONFLICT (shop_id) DO NOTHING;
