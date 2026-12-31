/*
# VELEURA — pin search_path on prevent_negative_stock

1. Plain-English explanation
   Security hardening: pins the schema search path on the negative-stock
   guard trigger function so it always resolves tables in `public`,
   regardless of the calling role.

2. Security impact
   Removes the "mutable search_path" linter warning; no behavior change.
*/

CREATE OR REPLACE FUNCTION public.prevent_negative_stock()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF NEW.stock_qty < 0 THEN
    RAISE EXCEPTION 'stock_qty cannot be negative for product %', NEW.id;
  END IF;
  RETURN NEW;
END;
$$;
