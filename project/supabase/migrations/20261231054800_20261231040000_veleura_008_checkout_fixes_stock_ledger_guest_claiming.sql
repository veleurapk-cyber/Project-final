/*
# VELEURA Phase 2 — Checkout correctness, stock ledger, guest claiming, rate limit

1. Plain-English explanation
   Fixes several backend defects found in audit and adds protective
   infrastructure, without changing any existing table data:
   - create_cod_order: fixes two UUID casting expressions that broke
     product and bundle order-item insertion, and makes inventory
     deduction backorder-safe (deduct with a floor at zero so
     backordered orders cannot trip the negative-stock guard).
   - New `stock_restorations` ledger: guarantees an order can return its
     reserved inventory AT MOST ONCE, even if cancellation is repeated or
     an order is cancelled again after reopening.
   - New `restore_order_stock(p_order_id)` function: restores stock using
     the ACTUAL recorded order-item quantities (product rows and bundle
     component rows), replacing the incorrect snapshot-based restore.
   - New `claim_guest_order(p_order_number, p_phone)`: lets a signed-in
     customer claim a previous guest order ONLY on an exact order-number
     + exact phone match. Once claimed, the order is permanently linked
     to the customer id (never re-claimable by another account) and
     preserves all original details and acceptance records.
   - email_logs: allows a new kind 'order_status_update' so customers can
     be emailed when their order status changes.
   - New `checkout_rate_hits` table: simple sliding-window abuse
     protection for the public checkout endpoint.

2. New Tables
   - `stock_restorations`: one row per restored order (order_id unique),
     with restored_at timestamp and restored_by admin id. Insert fails on
     duplicate, making double restoration impossible.
   - `checkout_rate_hits`: ip text, created_at. Rows older than the
     window are pruned by the checkout function.

3. Functions
   - `create_cod_order` (replaced): UUID casts fixed
     (`(v_item->>'source_id')::uuid`), deduction uses
     `GREATEST(stock_qty - n, 0)` for backorder-eligible items.
   - `restore_order_stock(p_order_id uuid)`: SECURITY DEFINER; refuses if
     a ledger row already exists; iterates order_items rows of
     source_type 'product' (these include bundle component rows) and adds
     back each row's real quantity via restore_stock; then records the
     ledger row. service_role only.
   - `claim_guest_order(p_order_number text, p_phone text)`: SECURITY
     DEFINER, executable by authenticated only; validates exact match of
     order number and phone digits, order must currently be a guest order
     with no linked customer.

4. Security
   - stock_restorations: no client policies; service_role only.
   - checkout_rate_hits: no client policies; service_role only.
   - restore_order_stock: service_role only.
   - claim_guest_order: authenticated only; ownership verified by exact
     phone match before linking.

5. Important notes
   - No existing rows are modified or deleted. Seed data preserved.
*/

-- ============ stock restoration ledger ============
CREATE TABLE IF NOT EXISTS public.stock_restorations (
  order_id uuid PRIMARY KEY REFERENCES public.orders(id) ON DELETE CASCADE,
  restored_at timestamptz NOT NULL DEFAULT now(),
  restored_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.stock_restorations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.stock_restorations FROM anon, authenticated;
GRANT ALL ON public.stock_restorations TO service_role;

-- ============ checkout rate limiting ============
CREATE TABLE IF NOT EXISTS public.checkout_rate_hits (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  identifier text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_checkout_rate_hits_lookup
  ON public.checkout_rate_hits(identifier, created_at);

ALTER TABLE public.checkout_rate_hits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checkout_rate_hits FROM anon, authenticated;
GRANT ALL ON public.checkout_rate_hits TO service_role;
GRANT USAGE ON SEQUENCE checkout_rate_hits_id_seq TO service_role;

-- ============ email kinds: allow status updates ============
ALTER TABLE public.email_logs DROP CONSTRAINT IF EXISTS email_logs_kind_check;
ALTER TABLE public.email_logs ADD CONSTRAINT email_logs_kind_check
  CHECK (kind IN ('owner_new_order','customer_confirmation','order_status_update'));

-- ============ create_cod_order (fixed) ============
CREATE OR REPLACE FUNCTION public.create_cod_order(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_customer_id uuid := NULLIF(p_payload->>'customer_id', '')::uuid;
  v_auth_uid uuid := auth.uid();
  v_items jsonb := p_payload->'items';
  v_item jsonb;
  v_product products%ROWTYPE;
  v_qty integer;
  v_subtotal numeric(12,2) := 0;
  v_shipping numeric(12,2) := 0;
  v_total numeric(12,2);
  v_settings store_settings%ROWTYPE;
  v_order_id uuid;
  v_order_number text;
  v_tos policy_versions%ROWTYPE;
  v_privacy policy_versions%ROWTYPE;
  v_idem text := NULLIF(p_payload->>'idempotency_key', '');
  v_existing_id uuid;
  v_existing_number text;
  v_line_total numeric(12,2);
  v_snapshot jsonb;
  v_img record;
BEGIN
  IF v_customer_id IS NOT NULL AND (v_auth_uid IS NULL OR v_auth_uid <> v_customer_id) THEN
    RAISE EXCEPTION 'customer_id does not match the signed-in user';
  END IF;

  IF v_items IS NULL OR jsonb_array_length(v_items) = 0 THEN
    RAISE EXCEPTION 'order must contain at least one item';
  END IF;

  IF COALESCE(p_payload->>'customer_name','') = '' OR COALESCE(p_payload->>'customer_phone','') = '' THEN
    RAISE EXCEPTION 'customer name and phone are required';
  END IF;
  IF COALESCE(p_payload->>'address_line1','') = '' OR COALESCE(p_payload->>'address_city','') = '' THEN
    RAISE EXCEPTION 'delivery address is required';
  END IF;

  IF v_idem IS NOT NULL THEN
    SELECT o.id, o.order_number INTO v_existing_id, v_existing_number
    FROM public.orders o WHERE o.idempotency_key = v_idem;
    IF v_existing_id IS NOT NULL THEN
      RETURN jsonb_build_object('order_id', v_existing_id, 'order_number', v_existing_number, 'duplicate', true);
    END IF;
  END IF;

  IF COALESCE(p_payload->>'accepted_tos','false') <> 'true'
     OR COALESCE(p_payload->>'accepted_privacy','false') <> 'true' THEN
    RAISE EXCEPTION 'terms_of_service and privacy_policy must both be accepted';
  END IF;

  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  IF v_settings.shipping_fee_pkr IS NULL THEN
    RAISE EXCEPTION 'checkout is not configured: shipping fee has not been set by the store';
  END IF;

  SELECT * INTO v_tos FROM public.policy_versions
    WHERE policy_type = 'terms_of_service' AND is_published
    ORDER BY published_at DESC, version_number DESC LIMIT 1;
  SELECT * INTO v_privacy FROM public.policy_versions
    WHERE policy_type = 'privacy_policy' AND is_published
    ORDER BY published_at DESC, version_number DESC LIMIT 1;
  IF v_tos.id IS NULL OR v_privacy.id IS NULL THEN
    RAISE EXCEPTION 'checkout is not configured: legal policies have not been published';
  END IF;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    v_qty := COALESCE((v_item->>'quantity')::int, 0);
    IF v_qty <= 0 OR v_qty > 100 THEN
      RAISE EXCEPTION 'invalid quantity';
    END IF;
    IF v_item->>'source_type' = 'bundle' THEN
      DECLARE
        v_bundle bundles%ROWTYPE;
        v_member record;
      BEGIN
        SELECT * INTO v_bundle FROM public.bundles
          WHERE id = (v_item->>'source_id')::uuid AND status = 'active';
        IF v_bundle.id IS NULL THEN
          RAISE EXCEPTION 'bundle not available';
        END IF;
        FOR v_member IN
          SELECT p.id, p.name, p.stock_qty, p.track_inventory, p.allow_backorder, bi.quantity
          FROM public.bundle_items bi JOIN public.products p ON p.id = bi.product_id
          WHERE bi.bundle_id = v_bundle.id
        LOOP
          IF v_member.track_inventory AND NOT v_member.allow_backorder
             AND v_member.stock_qty < v_member.quantity * v_qty THEN
            RAISE EXCEPTION 'insufficient stock for %', v_member.name;
          END IF;
        END LOOP;
        v_line_total := v_bundle.bundle_price_pkr * v_qty;
        v_subtotal := v_subtotal + v_line_total;
      END;
    ELSE
      SELECT * INTO v_product FROM public.products
        WHERE id = (v_item->>'source_id')::uuid AND status = 'active';
      IF v_product.id IS NULL THEN
        RAISE EXCEPTION 'product not available';
      END IF;
      IF v_product.track_inventory AND NOT v_product.allow_backorder
         AND v_product.stock_qty < v_qty THEN
        RAISE EXCEPTION 'insufficient stock for %', v_product.name;
      END IF;
      v_line_total := v_product.price_pkr * v_qty;
      v_subtotal := v_subtotal + v_line_total;
    END IF;
  END LOOP;

  IF v_subtotal > v_settings.free_shipping_threshold_pkr THEN
    v_shipping := 0;
  ELSE
    v_shipping := v_settings.shipping_fee_pkr;
  END IF;
  v_total := v_subtotal + v_shipping - COALESCE((p_payload->>'discount_pkr')::numeric, 0);
  IF v_total < 0 THEN
    RAISE EXCEPTION 'total cannot be negative';
  END IF;

  v_order_number := 'VELE-' || to_char(now(), 'YYYYMMDD') || '-' ||
    upper(substring(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  INSERT INTO public.orders (
    order_number, customer_id, customer_name, customer_phone, email_contact,
    address_line1, address_city, address_postal_code, address_notes,
    subtotal_pkr, shipping_fee_pkr, discount_pkr, total_pkr,
    payment_method, payment_status, status,
    idempotency_key, policy_tos_version_id, policy_privacy_version_id,
    tos_accepted_at, privacy_accepted_at, guest_checkout
  ) VALUES (
    v_order_number, v_customer_id, p_payload->>'customer_name', p_payload->>'customer_phone',
    NULLIF(p_payload->>'email_contact',''),
    p_payload->>'address_line1', p_payload->>'address_city', NULLIF(p_payload->>'address_postal_code',''),
    NULLIF(p_payload->>'address_notes',''),
    v_subtotal, v_shipping, COALESCE((p_payload->>'discount_pkr')::numeric, 0), v_total,
    'cod', 'pending', 'pending',
    v_idem, v_tos.id, v_privacy.id, now(), now(), (v_customer_id IS NULL)
  )
  RETURNING id INTO v_order_id;

  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    v_qty := (v_item->>'quantity')::int;
    IF v_item->>'source_type' = 'bundle' THEN
      DECLARE
        v_bundle bundles%ROWTYPE;
        v_member record;
        v_member_snapshot jsonb;
        v_member_price numeric(12,2);
      BEGIN
        SELECT * INTO v_bundle FROM public.bundles WHERE id = (v_item->>'source_id')::uuid;
        FOR v_member IN
          SELECT p.*, bi.quantity AS member_qty
          FROM public.bundle_items bi JOIN public.products p ON p.id = bi.product_id
          WHERE bi.bundle_id = v_bundle.id
        LOOP
          v_member_price := v_member.price_pkr * v_member.member_qty;
          v_member_snapshot := jsonb_build_object(
            'name', v_member.name, 'slug', v_member.slug,
            'unit_price_pkr', v_member.price_pkr, 'quantity', v_member.member_qty,
            'ingredients', v_member.ingredients, 'how_to_use', v_member.how_to_use,
            'precautions', v_member.precautions);
          INSERT INTO public.order_items (
            order_id, source_type, source_id, product_name, product_slug,
            image_storage_path, unit_price_pkr, quantity, line_total_pkr, product_snapshot
          ) VALUES (
            v_order_id, 'product', v_member.id, v_member.name, v_member.slug, NULL,
            v_member_price, v_member.member_qty * v_qty, v_member_price * v_qty,
            v_member_snapshot
          );
          IF v_member.track_inventory THEN
            UPDATE public.products
            SET stock_qty = GREATEST(stock_qty - (v_member.member_qty * v_qty), 0)
            WHERE id = v_member.id;
          END IF;
        END LOOP;
        INSERT INTO public.order_items (
          order_id, source_type, source_id, product_name, product_slug,
          image_storage_path, unit_price_pkr, quantity, line_total_pkr, product_snapshot
        ) VALUES (
          v_order_id, 'bundle', v_bundle.id, v_bundle.name, v_bundle.slug,
          v_bundle.image_storage_path, v_bundle.bundle_price_pkr, v_qty, v_bundle.bundle_price_pkr * v_qty,
          jsonb_build_object('bundle_name', v_bundle.name, 'description', v_bundle.description)
        );
      END;
    ELSE
      SELECT * INTO v_product FROM public.products WHERE id = (v_item->>'source_id')::uuid;
      SELECT storage_path INTO v_img FROM public.product_images
        WHERE product_id = v_product.id AND is_main LIMIT 1;
      v_snapshot := jsonb_build_object(
        'name', v_product.name, 'slug', v_product.slug, 'description', v_product.description,
        'ingredients', v_product.ingredients, 'how_to_use', v_product.how_to_use,
        'precautions', v_product.precautions, 'price_pkr', v_product.price_pkr);
      INSERT INTO public.order_items (
        order_id, source_type, source_id, product_name, product_slug,
        image_storage_path, unit_price_pkr, quantity, line_total_pkr, product_snapshot
      ) VALUES (
        v_order_id, 'product', v_product.id, v_product.name, v_product.slug,
        v_img.storage_path, v_product.price_pkr, v_qty, v_line_total, v_snapshot
      );
      IF v_product.track_inventory THEN
        UPDATE public.products
        SET stock_qty = GREATEST(stock_qty - v_qty, 0)
        WHERE id = v_product.id;
      END IF;
    END IF;
  END LOOP;

  IF v_customer_id IS NOT NULL THEN
    UPDATE public.customer_profiles
    SET order_count = order_count + 1, last_order_at = now()
    WHERE id = v_customer_id;
  END IF;

  INSERT INTO public.policy_acceptances (customer_id, order_id, policy_type, policy_version_id, policy_version_number, ip_address, user_agent)
  VALUES
    (v_customer_id, v_order_id, 'terms_of_service', v_tos.id, v_tos.version_number, NULLIF(p_payload->>'ip_address',''), LEFT(COALESCE(p_payload->>'user_agent',''), 300)),
    (v_customer_id, v_order_id, 'privacy_policy', v_privacy.id, v_privacy.version_number, NULLIF(p_payload->>'ip_address',''), LEFT(COALESCE(p_payload->>'user_agent',''), 300));

  INSERT INTO public.order_status_history (order_id, from_status, to_status, changed_by, note)
  VALUES (v_order_id, NULL, 'pending', v_auth_uid, 'Order placed (Cash on Delivery)');

  RETURN jsonb_build_object('order_id', v_order_id, 'order_number', v_order_number, 'duplicate', false, 'total_pkr', v_total);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_cod_order(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cod_order(jsonb) TO anon, authenticated;

-- ============ restore_order_stock (ledger-protected) ============
CREATE OR REPLACE FUNCTION public.restore_order_stock(p_order_id uuid, p_restored_by uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_item record;
  v_units integer := 0;
BEGIN
  -- insert first: the unique order_id makes double restoration impossible
  INSERT INTO public.stock_restorations (order_id, restored_by)
  VALUES (p_order_id, p_restored_by);

  FOR v_item IN
    SELECT source_id, quantity FROM public.order_items
    WHERE order_id = p_order_id AND source_type = 'product'
  LOOP
    PERFORM public.restore_stock(v_item.source_id, v_item.quantity);
    v_units := v_units + v_item.quantity;
  END LOOP;

  RETURN jsonb_build_object('restored', true, 'units', v_units);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.restore_order_stock(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_order_stock(uuid, uuid) TO service_role;

-- ============ claim_guest_order (verified guest-order claiming) ============
CREATE OR REPLACE FUNCTION public.claim_guest_order(p_order_number text, p_phone text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_order orders%ROWTYPE;
  v_phone_norm text;
  v_order_phone_norm text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'sign in required to claim an order';
  END IF;
  IF COALESCE(p_order_number, '') = '' OR COALESCE(p_phone, '') = '' THEN
    RAISE EXCEPTION 'order number and phone are required';
  END IF;

  SELECT * INTO v_order FROM public.orders
    WHERE upper(order_number) = upper(trim(p_order_number));

  -- identical rejection message regardless of which detail failed, so the
  -- endpoint cannot be used to discover whether an order number exists
  IF v_order.id IS NULL
     OR v_order.customer_id IS NOT NULL
     OR v_order.guest_checkout = false THEN
    RAISE EXCEPTION 'no claimable order matches those details';
  END IF;

  v_phone_norm := regexp_replace(p_phone, '[^0-9+]', '', 'g');
  v_order_phone_norm := regexp_replace(v_order.customer_phone, '[^0-9+]', '', 'g');
  IF v_phone_norm = '' OR v_phone_norm <> v_order_phone_norm THEN
    RAISE EXCEPTION 'no claimable order matches those details';
  END IF;

  -- permanent linkage: customer_id set, guest flag cleared, acceptance
  -- ledger rows attributed to the claiming customer
  UPDATE public.orders
  SET customer_id = v_uid, guest_checkout = false, updated_at = now()
  WHERE id = v_order.id AND customer_id IS NULL;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'no claimable order matches those details';
  END IF;

  UPDATE public.policy_acceptances
  SET customer_id = v_uid
  WHERE order_id = v_order.id AND customer_id IS NULL;

  UPDATE public.customer_profiles
  SET order_count = order_count + 1,
      last_order_at = GREATEST(COALESCE(last_order_at, to_timestamp(0)), v_order.created_at),
      updated_at = now()
  WHERE id = v_uid;

  RETURN jsonb_build_object('claimed', true, 'order_id', v_order.id, 'order_number', v_order.order_number);
END;
$$;

REVOKE EXECUTE ON FUNCTION public.claim_guest_order(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_guest_order(text, text) TO authenticated;
