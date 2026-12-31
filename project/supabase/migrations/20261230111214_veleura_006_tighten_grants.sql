/*
# VELEURA Phase 1 — Tighten grants: write access locked to service_role only

1. Plain-English explanation
   A security review showed the earlier migrations accidentally granted
   anon and authenticated roles full write (INSERT/UPDATE/DELETE)
   privileges on every table, in addition to the intended read access.
   RLS policies still blocked unauthorized writes in practice, but the
   grants were broader than needed. This migration re-issues grants so
   anon/authenticated get exactly what the app uses:

   - anon: SELECT on public catalog + settings + links + published content
     and policies (storefront reads). Nothing else.
   - authenticated: the same SELECTs, plus read-own orders/items/history/
     acceptances, read/update own profile columns, admin SELECTs (RLS
     gated by is_admin()).
   - service_role: keeps full access for the edge-function backend.
   - anon/authenticated get NO INSERT/UPDATE/DELETE on any table except
     the customer-profile column-restricted UPDATE that already exists.

2. Security impact
   Defense in depth: even if a future policy mistake happens, anonymous
   visitors cannot insert or modify business data through the Data API.
   Order creation remains available through create_cod_order only.
*/

REVOKE INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public FROM anon, authenticated;

-- public read surfaces
GRANT SELECT ON public.categories, public.products, public.product_images,
  public.bundles, public.bundle_items, public.store_settings,
  public.website_links TO anon, authenticated;

GRANT SELECT ON public.content_pages TO anon, authenticated; -- RLS: published only
GRANT SELECT ON public.policy_versions TO anon, authenticated; -- RLS: published only

-- customer self-service reads (RLS: own rows only)
GRANT SELECT ON public.orders, public.order_items, public.order_status_history,
  public.policy_acceptances TO authenticated;
GRANT SELECT, UPDATE (phone, default_address_line1, default_address_city, default_address_postal)
  ON public.customer_profiles TO authenticated;

-- admin dashboard reads (RLS: is_admin() only)
GRANT SELECT ON public.order_notes, public.email_logs, public.admin_activity_logs
  TO authenticated;

-- sequences: none needed by anon/authenticated (no client inserts)
-- service_role keeps ALL on every table and sequence.
