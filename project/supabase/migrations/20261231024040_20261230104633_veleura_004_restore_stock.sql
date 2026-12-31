/*
# VELEURA Phase 1 — restore_stock helper

1. Plain-English explanation
   When the owner cancels an order that was not previously cancelled, the
   reserved product stock is returned to inventory. This small SECURITY
   DEFINER function lets the admin API put units back on the shelf safely.

2. Functions
   - `restore_stock(p_product_id uuid, p_qty integer)`: adds p_qty back to
     the product's stock_qty. Called only by the admin API (service role).

3. Security
   - EXECUTE revoked from PUBLIC/anon/authenticated; granted to service_role.
*/

CREATE OR REPLACE FUNCTION public.restore_stock(p_product_id uuid, p_qty integer)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF p_qty <= 0 THEN RETURN; END IF;
  UPDATE public.products
  SET stock_qty = stock_qty + p_qty
  WHERE id = p_product_id;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.restore_stock(uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_stock(uuid, integer) TO service_role;
