ALTER TABLE categories
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS is_hidden BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS notify_error TEXT,
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE orders
  DROP CONSTRAINT IF EXISTS orders_status_check;

UPDATE orders SET status = 'accepted' WHERE status = 'confirmed';
UPDATE orders SET status = 'done' WHERE status = 'completed';

ALTER TABLE orders
  ADD CONSTRAINT orders_status_check
  CHECK (status IN ('new', 'accepted', 'cooking', 'delivering', 'done', 'cancelled'));
