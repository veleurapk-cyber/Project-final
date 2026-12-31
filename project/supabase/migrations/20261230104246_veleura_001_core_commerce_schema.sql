/*
# VELEURA Phase 1 — Core commerce schema

1. Plain-English explanation
   Creates the database foundation for the VELEURA skincare store: the product
   catalog (products, images, categories), promotional bundles, customer
   accounts linked to Supabase auth, store configuration, and the legal-policy
   versioning system that checkout acceptance will reference.

2. New Tables
   - `categories`: product groupings. `name` unique, `slug` unique,
     `sort_order` for ordering, `is_active` soft toggle.
   - `products`: the core catalog item. Holds name, slug, description,
     `ingredients`, `how_to_use`, `precautions` (skincare info rendered inside
     the product description on the storefront), `price_pkr`,
     `compare_at_price_pkr`, inventory (`stock_qty`, `track_inventory`,
     `low_stock_threshold`), `status` ('draft' | 'active' | 'archived'),
     `is_featured`, `allow_backorder`. `stock_qty` has a CHECK >= 0 and a
     trigger preventing negative updates.
   - `product_images`: one row per image. `storage_path` points at a
     Supabase Storage object. `sort_order` orders the gallery,
     `is_main` marks the primary image. CHECK: a product cannot have more
     than one main image (partial unique index).
   - `bundles`: promotional product bundles with `bundle_price_pkr` and
     `status` ('draft' | 'active' | 'archived'), `is_featured`.
   - `bundle_items`: join table bundle -> product with `quantity`.
   - `store_settings`: single-row table (id fixed to 1). Store name,
     support contact, currency (fixed 'PKR'), `shipping_fee_pkr`
     (intentionally NULL until the owner supplies it), `free_shipping_threshold_pkr`
     default 5000, `free_shipping_operator` fixed 'greater_than' to encode
     the rule that free shipping applies only STRICTLY ABOVE the threshold
     (5,000 exactly does NOT qualify), owner notification email, email
     provider choice and its from-name/address, `updated_at`.
   - `policy_versions`: every published revision of a legal policy.
     `policy_type` is 'terms_of_service' | 'privacy_policy' (CHECK),
     `version_number` increments per policy (unique per type),
     `content_html` holds the rich text, `published_at` null while draft.
   - `customer_profiles`: business-facing customer record, one per Supabase
     auth user. `id` = auth user id, email/name/phone mirror the auth user,
     `status` ('active' | 'disabled'), plus statistics columns
     (`order_count`, `last_order_at`). Auth trigger `handle_new_customer`
     creates the profile row automatically at registration and keeps
     email/name/phone synced on auth email changes.

3. Security
   - RLS enabled on every new table.
   - Catalog tables (categories, products, product_images, bundles,
     bundle_items) and `policy_versions` (published only), `store_settings`:
     public SELECT via `USING (true)` for `anon, authenticated` — the
     storefront reads these with the anon key. Write access is NOT granted
     to anon/authenticated; only `service_role` writes catalog data.
   - `customer_profiles`: SELECT/UPDATE scoped to `auth.uid() = id`
     for `authenticated`. `email`/`name` updates flow from auth only;
     column-level grants restrict customers to `phone` and `default_address_*`.
   - All tables get explicit GRANTs: SELECT for anon/authenticated where
     public reading is intended; full CRUD for `service_role` (edge
     functions); column-restricted UPDATE for customers.
   - Trigger functions `handle_new_customer` and `sync_customer_profile`
     are SECURITY DEFINER but EXECUTE is revoked from PUBLIC/anon and
     granted only where needed; they fire on auth tables, not callable RPCs.

4. Important notes
   - No product/content/link data is hardcoded anywhere; everything is rows.
   - `products.price_pkr` has CHECK (price >= 0). Currency is PKR everywhere.
   - This migration is idempotent via IF NOT EXISTS / DROP POLICY IF EXISTS.
*/

-- ============ categories ============
CREATE TABLE IF NOT EXISTS public.categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ============ products ============
CREATE TABLE IF NOT EXISTS public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  ingredients text,
  how_to_use text,
  precautions text,
  price_pkr numeric(12,2) NOT NULL CHECK (price_pkr >= 0),
  compare_at_price_pkr numeric(12,2) CHECK (compare_at_price_pkr IS NULL OR compare_at_price_pkr >= 0),
  stock_qty integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  track_inventory boolean NOT NULL DEFAULT true,
  low_stock_threshold integer NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  allow_backorder boolean NOT NULL DEFAULT false,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  is_featured boolean NOT NULL DEFAULT false,
  category_id uuid REFERENCES public.categories(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_featured ON public.products(is_featured) WHERE is_featured;

CREATE TABLE IF NOT EXISTS public.product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  storage_path text NOT NULL,
  alt_text text,
  sort_order integer NOT NULL DEFAULT 0,
  is_main boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id, sort_order);
-- one main image per product
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_images_one_main
  ON public.product_images(product_id) WHERE is_main;

-- ============ bundles ============
CREATE TABLE IF NOT EXISTS public.bundles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  description text,
  bundle_price_pkr numeric(12,2) NOT NULL CHECK (bundle_price_pkr >= 0),
  compare_at_price_pkr numeric(12,2) CHECK (compare_at_price_pkr IS NULL OR compare_at_price_pkr >= 0),
  image_storage_path text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','active','archived')),
  is_featured boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bundle_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_id uuid NOT NULL REFERENCES public.bundles(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  UNIQUE (bundle_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_bundle_items_bundle ON public.bundle_items(bundle_id);

-- ============ store settings (single row) ============
CREATE TABLE IF NOT EXISTS public.store_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  store_name text NOT NULL DEFAULT 'VELEURA',
  support_email text,
  support_phone text,
  currency text NOT NULL DEFAULT 'PKR' CHECK (currency = 'PKR'),
  shipping_fee_pkr numeric(12,2) CHECK (shipping_fee_pkr IS NULL OR shipping_fee_pkr >= 0),
  free_shipping_threshold_pkr numeric(12,2) NOT NULL DEFAULT 5000 CHECK (free_shipping_threshold_pkr >= 0),
  free_shipping_operator text NOT NULL DEFAULT 'greater_than' CHECK (free_shipping_operator = 'greater_than'),
  owner_notify_email text,
  email_provider text NOT NULL DEFAULT 'none' CHECK (email_provider IN ('none','resend','smtp_relay')),
  email_from_name text NOT NULL DEFAULT 'VELEURA',
  email_from_address text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT store_settings_single_row CHECK (id = 1)
);

-- seed the single settings row
INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- ============ legal policy versions ============
CREATE TABLE IF NOT EXISTS public.policy_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_type text NOT NULL CHECK (policy_type IN ('terms_of_service','privacy_policy')),
  version_number integer NOT NULL,
  title text NOT NULL,
  content_html text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT false,
  published_at timestamptz,
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (policy_type, version_number)
);

CREATE INDEX IF NOT EXISTS idx_policy_versions_lookup
  ON public.policy_versions(policy_type, is_published, published_at DESC);

-- ============ customer profiles ============
CREATE TABLE IF NOT EXISTS public.customer_profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL,
  name text,
  phone text,
  default_address_line1 text,
  default_address_city text,
  default_address_postal text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
  order_count integer NOT NULL DEFAULT 0,
  last_order_at timestamptz,
  last_login_at timestamptz,
  registered_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_customer_profiles_email ON public.customer_profiles(email);

-- auth hook: create a profile row when a customer signs up
CREATE OR REPLACE FUNCTION public.handle_new_customer()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.customer_profiles (id, email, name, phone, last_login_at)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'name', NULL),
    COALESCE(NEW.phone, NULL),
    now()
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_customer ON auth.users;
CREATE TRIGGER on_auth_user_created_customer
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_customer();

-- keep profile email/name/phone in sync when auth user changes
CREATE OR REPLACE FUNCTION public.sync_customer_profile()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.customer_profiles
  SET email = NEW.email,
      name = COALESCE(NEW.raw_user_meta_data->>'name', customer_profiles.name),
      phone = COALESCE(NULLIF(NEW.phone, ''), customer_profiles.phone),
      updated_at = now()
  WHERE id = NEW.id;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_updated_customer ON auth.users;
CREATE TRIGGER on_auth_user_updated_customer
AFTER UPDATE ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.sync_customer_profile();

REVOKE EXECUTE ON FUNCTION public.handle_new_customer() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.sync_customer_profile() FROM PUBLIC, anon, authenticated;

-- negative stock guard
CREATE OR REPLACE FUNCTION public.prevent_negative_stock()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.stock_qty < 0 THEN
    RAISE EXCEPTION 'stock_qty cannot be negative for product %', NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_negative_stock ON public.products;
CREATE TRIGGER trg_prevent_negative_stock
BEFORE UPDATE OF stock_qty ON public.products
FOR EACH ROW EXECUTE FUNCTION public.prevent_negative_stock();

-- ============ RLS ============
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bundle_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customer_profiles ENABLE ROW LEVEL SECURITY;

-- public catalog reads (storefront uses anon key)
DROP POLICY IF EXISTS "public_read_categories" ON public.categories;
CREATE POLICY "public_read_categories" ON public.categories
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_products" ON public.products;
CREATE POLICY "public_read_products" ON public.products
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_product_images" ON public.product_images;
CREATE POLICY "public_read_product_images" ON public.product_images
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_bundles" ON public.bundles;
CREATE POLICY "public_read_bundles" ON public.bundles
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_bundle_items" ON public.bundle_items;
CREATE POLICY "public_read_bundle_items" ON public.bundle_items
FOR SELECT TO anon, authenticated USING (true);

-- store settings: storefront must read shipping config; service role writes
DROP POLICY IF EXISTS "public_read_store_settings" ON public.store_settings;
CREATE POLICY "public_read_store_settings" ON public.store_settings
FOR SELECT TO anon, authenticated USING (true);

-- policy versions: only PUBLISHED versions are public; drafts stay hidden
DROP POLICY IF EXISTS "public_read_published_policies" ON public.policy_versions;
CREATE POLICY "public_read_published_policies" ON public.policy_versions
FOR SELECT TO anon, authenticated USING (is_published = true);

-- customer profiles: owner-scoped
DROP POLICY IF EXISTS "customer_read_own_profile" ON public.customer_profiles;
CREATE POLICY "customer_read_own_profile" ON public.customer_profiles
FOR SELECT TO authenticated USING (auth.uid() = id);

DROP POLICY IF EXISTS "customer_update_own_profile" ON public.customer_profiles;
CREATE POLICY "customer_update_own_profile" ON public.customer_profiles
FOR UPDATE TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

-- ============ grants ============
GRANT SELECT ON public.categories, public.products, public.product_images,
  public.bundles, public.bundle_items, public.store_settings TO anon, authenticated;

GRANT SELECT ON public.policy_versions TO anon, authenticated;

GRANT SELECT, UPDATE (phone, default_address_line1, default_address_city, default_address_postal)
ON public.customer_profiles TO authenticated;

GRANT ALL ON public.categories, public.products, public.product_images,
  public.bundles, public.bundle_items, public.store_settings,
  public.policy_versions, public.customer_profiles TO service_role;
