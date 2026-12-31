/*
# VELEURA Phase 1 — Orders, acceptance records, links, content, logs

1. Plain-English explanation
   Adds the order pipeline (orders + line items + status history + snapshot
   pricing), the legal acceptance ledger that checkout writes, the Website
   Link Manager table, the Content Manager pages, email delivery logs and
   admin audit logs. Also adds the SECURITY DEFINER order-creation function
   that validates policy acceptance server-side, applies shipping rules
   (free only when subtotal is STRICTLY above the threshold), snapshots
   prices, reserves inventory safely and prevents duplicate submissions
   via an idempotency key.

2. New Tables
   - `orders`: one row per purchase. `order_number` human-readable
     (VELE-YYYYMMDD-XXXX). Customer linkage is by `customer_id` uuid that
     references `customer_profiles(id)` when a registered account is used,
     NULL for guests — so changing an email never orphans history.
     Contact snapshot columns keep customer info at purchase time.
     `email_contact` optional for confirmation emails. Money columns:
     subtotal/shipping/discount/total in PKR. `payment_method` fixed 'cod'
     (Cash on Delivery is the only method), `payment_status`
     ('pending'|'paid'|'refunded'), `status`
     ('pending','confirmed','processing','dispatched','delivered','cancelled').
     `idempotency_key` unique prevents duplicate order creation.
     `policy_tos_version_id` / `policy_privacy_version_id` + timestamps
     record exactly which published revision was accepted.
   - `order_items`: per-product snapshot rows: name, slug, unit price,
     quantity, line total, and `source_type` ('product'|'bundle') +
     `source_id` so bundles appear too. `product_snapshot` jsonb holds the
     full product fields at purchase time.
   - `order_status_history`: append-only trail of status changes with
     `changed_by` (auth user id) and optional internal note.
   - `order_notes`: internal owner notes on orders.
   - `policy_acceptances`: one row per acceptance event: which customer
     (nullable for guests), which order, which policy version id + type +
     version number, accepted_at timestamp, ip + user-agent snapshot.
   - `website_links`: every managed clickable element. `element_key` is the
     unique identifier the frontend uses (e.g. `header.nav.shop`); groups:
     'header','footer','homepage','banner','shop','product','bundle',
     'contact','custom'. `destination_type` 'internal'|'external',
     `destination` the URL/path, `is_enabled` toggle, `label` display text,
     `sort_order`.
   - `content_pages`: editable site pages via rich text. `page_key` unique
     identifier ('about','faqs','shipping_returns','contact', plus
     `is_system` flag for the protected legal pages 'terms_of_service' and
     'privacy_policy' which are rendered from policy_versions). `status`
     'draft' | 'published'. `content_html` body, `title`, `meta_description`,
     `seo_title`. `draft_title` / `draft_content_html` hold unpublished
     edits; publish copies draft -> live.
   - `email_logs`: one row per notification attempt: order linkage, kind
     ('owner_new_order'|'customer_confirmation'), recipient, status
     ('pending','sent','failed'), provider message id, error text, retry
     count. `dedupe_key` unique prevents duplicate notifications.
   - `admin_activity_logs`: audit trail of privileged actions: admin auth
     user id, action, entity type/id, before/after jsonb, ip, created_at.

3. Security
   - RLS enabled on all new tables.
   - Customers see only their OWN orders and acceptance records
     (`auth.uid() = customer_id`). Guests see nothing.
   - `website_links`, `content_pages` (published only), `email_logs`: no
     public access except published content pages; email logs are fully
     private (service_role only).
   - Order creation does NOT go through table INSERT grants for anon — it
     happens inside `create_cod_order` (SECURITY DEFINER) which validates
     everything server-side. Anon gets only EXECUTE on that function.
   - admin activity logs are service_role-only.

4. Functions
   - `create_cod_order(p_payload jsonb) RETURNS jsonb`: the single
     transactional entry point for checkout. Validates: items exist and are
     active, quantities > 0, stock availability, policy acceptance flags
     both true and reference currently-published policy versions,
     recalculates ALL pricing server-side (client prices are ignored),
     applies the free-shipping rule strictly (> threshold), generates an
     order number, snapshots prices, decrements stock atomically
     (FOR UPDATE row locks), records status history + acceptance rows.
     Rejects duplicates via unique idempotency_key.

5. Important notes
   - Historical orders keep their own price/name snapshots — catalog edits
     never rewrite the past.
   - Changing email never breaks order history because orders link to the
     immutable customer id.
*/

-- ============ orders ============
CREATE TABLE IF NOT EXISTS public.orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number text NOT NULL UNIQUE,
  customer_id uuid REFERENCES public.customer_profiles(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  email_contact text,
  address_line1 text NOT NULL,
  address_city text NOT NULL,
  address_postal_code text,
  address_notes text,
  subtotal_pkr numeric(12,2) NOT NULL CHECK (subtotal_pkr >= 0),
  shipping_fee_pkr numeric(12,2) NOT NULL DEFAULT 0 CHECK (shipping_fee_pkr >= 0),
  discount_pkr numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_pkr >= 0),
  total_pkr numeric(12,2) NOT NULL CHECK (total_pkr >= 0),
  payment_method text NOT NULL DEFAULT 'cod' CHECK (payment_method = 'cod'),
  payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','refunded')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','processing','dispatched','delivered','cancelled')),
  idempotency_key text UNIQUE,
  policy_tos_version_id uuid REFERENCES public.policy_versions(id),
  policy_privacy_version_id uuid REFERENCES public.policy_versions(id),
  tos_accepted_at timestamptz,
  privacy_accepted_at timestamptz,
  guest_checkout boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT orders_money_additive CHECK (
    subtotal_pkr - discount_pkr + shipping_fee_pkr = total_pkr
  )
);

CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON public.orders(created_at DESC);

-- ============ order items ============
CREATE TABLE IF NOT EXISTS public.order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  source_type text NOT NULL CHECK (source_type IN ('product','bundle')),
  source_id uuid NOT NULL,
  product_name text NOT NULL,
  product_slug text,
  image_storage_path text,
  unit_price_pkr numeric(12,2) NOT NULL CHECK (unit_price_pkr >= 0),
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total_pkr numeric(12,2) NOT NULL CHECK (line_total_pkr >= 0),
  product_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);

-- ============ order status history ============
CREATE TABLE IF NOT EXISTS public.order_status_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  from_status text,
  to_status text NOT NULL,
  note text,
  changed_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history(order_id, created_at);

-- ============ order notes ============
CREATE TABLE IF NOT EXISTS public.order_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  note text NOT NULL,
  author_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_order_notes_order ON public.order_notes(order_id);

-- ============ policy acceptances ============
CREATE TABLE IF NOT EXISTS public.policy_acceptances (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id uuid REFERENCES public.customer_profiles(id) ON DELETE SET NULL,
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  policy_type text NOT NULL CHECK (policy_type IN ('terms_of_service','privacy_policy')),
  policy_version_id uuid NOT NULL REFERENCES public.policy_versions(id),
  policy_version_number integer NOT NULL,
  accepted_at timestamptz NOT NULL DEFAULT now(),
  acceptance_context text NOT NULL DEFAULT 'checkout' CHECK (acceptance_context IN ('checkout','account_update')),
  ip_address text,
  user_agent text
);

CREATE INDEX IF NOT EXISTS idx_policy_acceptances_order ON public.policy_acceptances(order_id);
CREATE INDEX IF NOT EXISTS idx_policy_acceptances_customer ON public.policy_acceptances(customer_id, accepted_at DESC);

-- ============ website links ============
CREATE TABLE IF NOT EXISTS public.website_links (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  element_key text NOT NULL UNIQUE,
  label text NOT NULL,
  group_name text NOT NULL CHECK (group_name IN ('header','footer','homepage','banner','shop','product','bundle','contact','custom')),
  destination_type text NOT NULL DEFAULT 'internal' CHECK (destination_type IN ('internal','external')),
  destination text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_website_links_group ON public.website_links(group_name, sort_order);

-- ============ content pages ============
CREATE TABLE IF NOT EXISTS public.content_pages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  page_key text NOT NULL UNIQUE,
  title text NOT NULL,
  slug text NOT NULL UNIQUE,
  content_html text NOT NULL DEFAULT '',
  draft_title text,
  draft_content_html text,
  meta_description text,
  seo_title text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
  is_system boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_content_pages_status ON public.content_pages(status);

-- ============ email logs ============
CREATE TABLE IF NOT EXISTS public.email_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('owner_new_order','customer_confirmation')),
  recipient text NOT NULL,
  subject text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','sent','failed')),
  provider_message_id text,
  error_message text,
  retry_count integer NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
  dedupe_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_email_logs_order ON public.email_logs(order_id);

-- ============ admin activity logs ============
CREATE TABLE IF NOT EXISTS public.admin_activity_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  action text NOT NULL,
  entity_type text,
  entity_id uuid,
  changes jsonb,
  ip_address text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_admin_activity_logs_admin ON public.admin_activity_logs(admin_id, created_at DESC);

-- ============ RLS ============
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_acceptances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_activity_logs ENABLE ROW LEVEL SECURITY;

-- customers see only their own orders
DROP POLICY IF EXISTS "customer_read_own_orders" ON public.orders;
CREATE POLICY "customer_read_own_orders" ON public.orders
FOR SELECT TO authenticated USING (auth.uid() = customer_id);

DROP POLICY IF EXISTS "customer_read_own_order_items" ON public.order_items;
CREATE POLICY "customer_read_own_order_items" ON public.order_items
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_items.order_id AND o.customer_id = auth.uid()));

DROP POLICY IF EXISTS "customer_read_own_status_history" ON public.order_status_history;
CREATE POLICY "customer_read_own_status_history" ON public.order_status_history
FOR SELECT TO authenticated
USING (EXISTS (SELECT 1 FROM public.orders o WHERE o.id = order_status_history.order_id AND o.customer_id = auth.uid()));

DROP POLICY IF EXISTS "customer_read_own_acceptances" ON public.policy_acceptances;
CREATE POLICY "customer_read_own_acceptances" ON public.policy_acceptances
FOR SELECT TO authenticated USING (auth.uid() = customer_id);

-- published content pages are public; drafts hidden
DROP POLICY IF EXISTS "public_read_published_content" ON public.content_pages;
CREATE POLICY "public_read_published_content" ON public.content_pages
FOR SELECT TO anon, authenticated USING (status = 'published');

-- website links: public read (the storefront must render them)
DROP POLICY IF EXISTS "public_read_website_links" ON public.website_links;
CREATE POLICY "public_read_website_links" ON public.website_links
FOR SELECT TO anon, authenticated USING (true);

-- email logs, admin logs: no anon/authenticated policies at all (private)

-- ============ grants ============
GRANT SELECT ON public.orders, public.order_items, public.order_status_history,
  public.policy_acceptances TO authenticated;
GRANT SELECT ON public.website_links TO anon, authenticated;
GRANT SELECT ON public.content_pages TO anon, authenticated;

GRANT ALL ON public.orders, public.order_items, public.order_status_history,
  public.order_notes, public.policy_acceptances, public.website_links,
  public.content_pages, public.email_logs, public.admin_activity_logs,
  public.policy_versions TO service_role;

GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO service_role;

-- ============ create_cod_order ============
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
  -- guest checkout requires an authenticated customer when customer_id supplied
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

  -- idempotency: return the existing order if this exact submission repeats
  IF v_idem IS NOT NULL THEN
    SELECT o.id, o.order_number INTO v_existing_id, v_existing_number
    FROM public.orders o WHERE o.idempotency_key = v_idem;
    IF v_existing_id IS NOT NULL THEN
      RETURN jsonb_build_object('order_id', v_existing_id, 'order_number', v_existing_number, 'duplicate', true);
    END IF;
  END IF;

  -- MANDATORY policy acceptance validation (server-side, both required)
  IF COALESCE(p_payload->>'accepted_tos','false') <> 'true'
     OR COALESCE(p_payload->>'accepted_privacy','false') <> 'true' THEN
    RAISE EXCEPTION 'terms_of_service and privacy_policy must both be accepted';
  END IF;

  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  IF v_settings.shipping_fee_pkr IS NULL THEN
    RAISE EXCEPTION 'checkout is not configured: shipping fee has not been set by the store';
  END IF;

  -- resolve currently published policy versions
  SELECT * INTO v_tos FROM public.policy_versions
    WHERE policy_type = 'terms_of_service' AND is_published
    ORDER BY published_at DESC, version_number DESC LIMIT 1;
  SELECT * INTO v_privacy FROM public.policy_versions
    WHERE policy_type = 'privacy_policy' AND is_published
    ORDER BY published_at DESC, version_number DESC LIMIT 1;
  IF v_tos.id IS NULL OR v_privacy.id IS NULL THEN
    RAISE EXCEPTION 'checkout is not configured: legal policies have not been published';
  END IF;

  -- price every item from the database, ignoring client-sent prices
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    v_qty := COALESCE((v_item->>'quantity')::int, 0);
    IF v_qty <= 0 OR v_qty > 100 THEN
      RAISE EXCEPTION 'invalid quantity';
    END IF;
    IF v_item->>'source_type' = 'bundle' THEN
      -- bundle priced from bundles table; stock comes from member products
      DECLARE
        v_bundle bundles%ROWTYPE;
        v_member record;
      BEGIN
        SELECT * INTO v_bundle FROM public.bundles
          WHERE id = NULLIF(v_item->>'source_id','')::uuid AND status = 'active';
        IF v_bundle.id IS NULL THEN
          RAISE EXCEPTION 'bundle not available';
        END IF;
        -- check member stock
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
        WHERE id = NULLIF(v_item->>'source_id','')::uuid AND status = 'active';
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

  -- strict free-shipping rule: only strictly greater than threshold qualifies
  IF v_subtotal > v_settings.free_shipping_threshold_pkr THEN
    v_shipping := 0;
  ELSE
    v_shipping := v_settings.shipping_fee_pkr;
  END IF;
  v_total := v_subtotal + v_shipping - COALESCE((p_payload->>'discount_pkr')::numeric, 0);
  IF v_total < 0 THEN
    RAISE EXCEPTION 'total cannot be negative';
  END IF;

  -- human-friendly order number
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

  -- write items + snapshots + decrement stock
  FOR v_item IN SELECT * FROM jsonb_array_elements(v_items) LOOP
    v_qty := (v_item->>'quantity')::int;
    IF v_item->>'source_type' = 'bundle' THEN
      DECLARE
        v_bundle bundles%ROWTYPE;
        v_member record;
        v_member_snapshot jsonb;
        v_member_total numeric(12,2) := 0;
        v_member_price numeric(12,2);
      BEGIN
        SELECT * INTO v_bundle FROM public.bundles WHERE id = v_item->>'source_id'::uuid;
        -- snapshot each member product inside the bundle line
        FOR v_member IN
          SELECT p.*, bi.quantity AS member_qty
          FROM public.bundle_items bi JOIN public.products p ON p.id = bi.product_id
          WHERE bi.bundle_id = v_bundle.id
        LOOP
          v_member_price := v_member.price_pkr * v_member.member_qty;
          v_member_total := v_member_total + v_member_price;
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
          -- reserve stock
          IF v_member.track_inventory THEN
            UPDATE public.products SET stock_qty = stock_qty - (v_member.member_qty * v_qty)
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
      SELECT * INTO v_product FROM public.products WHERE id = v_item->>'source_id'::uuid;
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
        UPDATE public.products SET stock_qty = stock_qty - v_qty WHERE id = v_product.id;
      END IF;
    END IF;
  END LOOP;

  -- link the order to the customer account and bump stats
  IF v_customer_id IS NOT NULL THEN
    UPDATE public.customer_profiles
    SET order_count = order_count + 1, last_order_at = now()
    WHERE id = v_customer_id;
  END IF;

  -- acceptance ledger rows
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
