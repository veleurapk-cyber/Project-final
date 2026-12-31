/*
# VELEURA Phase 1 — Admin role, image storage, admin read access

1. Plain-English explanation
   Defines what makes someone an "owner/admin" (a flag on their auth record
   that customers cannot edit), creates the image storage bucket for product
   photos, and gives admin users read access to operational data (orders,
   customers, email logs) directly through the database, while ALL admin
   writes go through the server-side admin API. Customers still can only
   ever see their own rows.

2. Changes
   - New function `public.is_admin()`: SECURITY DEFINER, reads the signed-in
     user's JWT app metadata role. Customer sessions cannot modify app
     metadata, so this cannot be forged from the frontend.
   - New storage bucket `product-images` (public read) with policies:
     public SELECT; no client INSERT/UPDATE/DELETE — uploads happen only via
     the admin API using server credentials.
   - Admin SELECT policies on: orders, order_items, order_status_history,
     order_notes, policy_acceptances, customer_profiles, policy_versions
     (all versions including drafts), content_pages (including drafts),
     email_logs, admin_activity_logs, website_links (already public).
   - Grants: SELECT on those tables to authenticated (RLS still restricts
     rows to admins via policies; customers keep owner-scoped access only).
   - customer_profiles admin SELECT policy added alongside owner policy.

3. Important notes
   - Admin writes are NOT granted to anon/authenticated on any table —
     every mutation goes through the admin edge function with server-side
     role verification and activity logging.
*/

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
STABLE
AS $$
  SELECT COALESCE(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin'
$$;

REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- ============ storage bucket for product images ============
INSERT INTO storage.buckets (id, name, public)
VALUES ('product-images', 'product-images', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "public_read_product_images_bucket" ON storage.objects;
CREATE POLICY "public_read_product_images_bucket"
ON storage.objects FOR SELECT
TO anon, authenticated
USING (bucket_id = 'product-images');

-- no client write policies: uploads only via admin API (service role)

-- ============ admin read policies ============
DROP POLICY IF EXISTS "admin_read_orders" ON public.orders;
CREATE POLICY "admin_read_orders" ON public.orders
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_order_items" ON public.order_items;
CREATE POLICY "admin_read_order_items" ON public.order_items
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_order_status_history" ON public.order_status_history;
CREATE POLICY "admin_read_order_status_history" ON public.order_status_history
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_order_notes" ON public.order_notes;
CREATE POLICY "admin_read_order_notes" ON public.order_notes
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_policy_acceptances" ON public.policy_acceptances;
CREATE POLICY "admin_read_policy_acceptances" ON public.policy_acceptances
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_customer_profiles" ON public.customer_profiles;
CREATE POLICY "admin_read_customer_profiles" ON public.customer_profiles
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_policy_versions" ON public.policy_versions;
CREATE POLICY "admin_read_policy_versions" ON public.policy_versions
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_content_pages" ON public.content_pages;
CREATE POLICY "admin_read_content_pages" ON public.content_pages
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_email_logs" ON public.email_logs;
CREATE POLICY "admin_read_email_logs" ON public.email_logs
FOR SELECT TO authenticated USING (public.is_admin());

DROP POLICY IF EXISTS "admin_read_admin_activity_logs" ON public.admin_activity_logs;
CREATE POLICY "admin_read_admin_activity_logs" ON public.admin_activity_logs
FOR SELECT TO authenticated USING (public.is_admin());

GRANT SELECT ON public.orders, public.order_items, public.order_status_history,
  public.order_notes, public.policy_acceptances, public.email_logs,
  public.admin_activity_logs TO authenticated;
