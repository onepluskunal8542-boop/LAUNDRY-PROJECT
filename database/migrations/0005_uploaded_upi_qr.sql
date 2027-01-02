-- LaundryDesk — 0005_uploaded_upi_qr.sql
-- The owner can upload the QR image their bank / UPI app already gives them
-- (many shopkeepers have a printed QR that is not derivable from a UPI ID).
-- Stored in Postgres as a small re-encoded PNG: no extra storage service, no extra cost.

ALTER TABLE shop_settings
    ADD COLUMN IF NOT EXISTS upi_qr_image BYTEA,
    ADD COLUMN IF NOT EXISTS upi_qr_image_mime TEXT,
    ADD COLUMN IF NOT EXISTS upi_qr_image_updated_at TIMESTAMPTZ;

ALTER TABLE shop_settings
    DROP CONSTRAINT IF EXISTS shop_settings_upi_qr_image_size_check;

ALTER TABLE shop_settings
    ADD CONSTRAINT shop_settings_upi_qr_image_size_check
    CHECK (upi_qr_image IS NULL OR octet_length(upi_qr_image) <= 262144);

COMMENT ON COLUMN shop_settings.upi_qr_image IS
    'Owner-uploaded UPI QR PNG (<=256 KB, re-encoded server-side). Null = derive QR from upi_id.';
