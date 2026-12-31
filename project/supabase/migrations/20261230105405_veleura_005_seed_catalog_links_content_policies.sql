/*
# VELEURA Phase 1 — Seed: catalog, links, content placeholders, policies

1. Plain-English explanation
   Carries over the existing VELEURA catalog from the Hostinger site: the 7
   skincare products (2 toners, 5 serums) and the 3 bundles, plus the
   website navigation links, footer links and homepage buttons that already
   exist on the storefront. Legal policy placeholders are created but NOT
   published — checkout stays disabled until the owner replaces the
   placeholders and publishes them. Shipping threshold is 5000 PKR with the
   fee intentionally unset until the owner supplies it.

2. Data
   - `categories`: Toners, Serums.
   - `products`: 7 rows, status 'draft' (no prices yet — the owner sets
     prices and activates them from the dashboard).
   - `bundles`: 3 rows with members, status 'draft'.
   - `website_links`: header nav, footer, homepage buttons, shop, product,
     bundle, contact and banner elements — each with a stable element_key
     the frontend can resolve (e.g. `header.nav.home`).
   - `content_pages`: about-us, faqs, shipping-and-returns, contact,
     order-tracking, skincare-routine, plus system legal pages
     terms-and-conditions / privacy-policy, all draft with clearly marked
     placeholder text.
   - `policy_versions`: v1 placeholder for both policy types, unpublished.

3. Security
   - Rows are plain data; RLS rules from earlier migrations apply unchanged.
   - Inserted by migration (privileged), visible per existing policies.

4. Important notes
   - Products reference categories by subselect on slug (stable across
     rebuilds). Nothing references generated ids across tables except via
     slugs, so replaying on an empty database reproduces the same state.
*/

-- categories
INSERT INTO public.categories (name, slug, description, sort_order) VALUES
  ('Toners', 'toners', 'Balancing toners for your daily ritual.', 1),
  ('Serums', 'serums', 'Targeted treatments for every concern.', 2)
ON CONFLICT (slug) DO NOTHING;

-- products (draft until owner sets prices/stock and activates)
INSERT INTO public.products (name, slug, category_id, status, price_pkr, stock_qty, description)
SELECT v.name, v.slug, c.id, 'draft', 0, 0, NULL
FROM (VALUES
  ('Hydrating Face Toner', 'hydrating-face-toner', 'toners'),
  ('Salicylic Acid Toner', 'salicylic-acid-toner', 'toners'),
  ('Niacinamide Serum', 'niacinamide-serum', 'serums'),
  ('Hyaluronic Acid Serum', 'hyaluronic-acid-serum', 'serums'),
  ('Glutathione Serum', 'glutathione-serum', 'serums'),
  ('Retinol 0.5% Serum', 'retinol-05-serum', 'serums'),
  ('Vitamin C Serum', 'vitamin-c-serum', 'serums')
) AS v(name, slug, cat_slug)
JOIN public.categories c ON c.slug = v.cat_slug
WHERE NOT EXISTS (SELECT 1 FROM public.products p WHERE p.slug = v.slug);

-- bundles (draft)
INSERT INTO public.bundles (name, slug, status, bundle_price_pkr)
SELECT v.name, v.slug, 'draft', 0
FROM (VALUES
  ('Hydrating Bundle', 'hydrating-bundle'),
  ('Oil Clear Solution', 'oil-clear-solution'),
  ('Brightening Bundle', 'brightening-bundle')
) AS v(name, slug)
WHERE NOT EXISTS (SELECT 1 FROM public.bundles b WHERE b.slug = v.slug);

-- bundle members
INSERT INTO public.bundle_items (bundle_id, product_id, quantity)
SELECT b.id, p.id, 1
FROM (VALUES
  ('hydrating-bundle', 'hydrating-face-toner', 1),
  ('hydrating-bundle', 'hyaluronic-acid-serum', 1),
  ('oil-clear-solution', 'niacinamide-serum', 1),
  ('oil-clear-solution', 'retinol-05-serum', 1),
  ('oil-clear-solution', 'salicylic-acid-toner', 1),
  ('brightening-bundle', 'glutathione-serum', 1),
  ('brightening-bundle', 'vitamin-c-serum', 1)
) AS v(bundle_slug, product_slug, qty)
JOIN public.bundles b ON b.slug = v.bundle_slug
JOIN public.products p ON p.slug = v.product_slug
WHERE NOT EXISTS (
  SELECT 1 FROM public.bundle_items bi
  WHERE bi.bundle_id = b.id AND bi.product_id = p.id
);

-- website links (the storefront resolves these by element_key)
INSERT INTO public.website_links (element_key, label, group_name, destination_type, destination, sort_order) VALUES
  ('header.nav.home', 'Home', 'header', 'internal', '/', 1),
  ('header.nav.shop', 'Shop All', 'header', 'internal', '/shop', 2),
  ('header.nav.bundles', 'Bundles', 'header', 'internal', '/bundles', 3),
  ('header.nav.skincare-routine', 'Skincare Routine', 'header', 'internal', '/skincare-routine', 4),
  ('header.nav.about-us', 'About Us', 'header', 'internal', '/about-us', 5),
  ('header.nav.contact', 'Contact', 'header', 'internal', '/contact', 6),
  ('footer.explore.shop', 'Shop All', 'footer', 'internal', '/shop', 1),
  ('footer.explore.bundles', 'Bundles', 'footer', 'internal', '/bundles', 2),
  ('footer.explore.skincare-routine', 'Skincare Routine', 'footer', 'internal', '/skincare-routine', 3),
  ('footer.explore.about-us', 'About Us', 'footer', 'internal', '/about-us', 4),
  ('footer.care.faqs', 'FAQs', 'footer', 'internal', '/faqs', 1),
  ('footer.care.shipping-returns', 'Shipping & Returns', 'footer', 'internal', '/shipping-and-returns', 2),
  ('footer.care.order-tracking', 'Order Tracking', 'footer', 'internal', '/order-tracking', 3),
  ('footer.care.account', 'My Account', 'footer', 'internal', '/account', 4),
  ('footer.connect.contact', 'Contact Us', 'footer', 'internal', '/contact', 1),
  ('footer.legal.privacy-policy', 'Privacy Policy', 'footer', 'internal', '/privacy-policy', 1),
  ('footer.legal.terms', 'Terms & Conditions', 'footer', 'internal', '/terms-and-conditions', 2),
  ('homepage.hero.shop-now', 'Shop Now', 'homepage', 'internal', '/shop', 1),
  ('homepage.hero.discover-bundles', 'Discover Bundles', 'homepage', 'internal', '/bundles', 2),
  ('homepage.story.discover', 'Discover VELEURA', 'homepage', 'internal', '/about-us', 3),
  ('homepage.routine.explore', 'Explore Your Routine', 'homepage', 'internal', '/skincare-routine', 4),
  ('banner.top-banner', 'Promotional Banner', 'banner', 'internal', '/shop', 1),
  ('shop.explore-collection', 'Explore Collection', 'shop', 'internal', '/shop', 1),
  ('product.add-to-cart', 'Add to Cart', 'product', 'internal', '#', 1),
  ('product.view-details', 'View Product', 'product', 'internal', '#', 2),
  ('bundle.view-details', 'View Bundle', 'bundle', 'internal', '#', 1),
  ('bundle.add-to-cart', 'Add Bundle to Cart', 'bundle', 'internal', '#', 2),
  ('contact.contact-us', 'Contact Us', 'contact', 'internal', '/contact', 1),
  ('custom.support-email', 'Support Email', 'custom', 'external', 'mailto:support@veleura.pk', 1)
ON CONFLICT (element_key) DO NOTHING;

-- content pages (draft placeholders, clearly marked)
INSERT INTO public.content_pages (page_key, slug, title, content_html, draft_title, draft_content_html, status, is_system) VALUES
  ('about-us', 'about-us', 'About Us',
   '<p class="placeholder">[PLACEHOLDER — replace this text in the owner dashboard before publishing.] VELEURA is a premium skincare brand operating exclusively in Pakistan. Our complete brand story will be published here.</p>',
   'About Us', '<p class="placeholder">[PLACEHOLDER — replace this text in the owner dashboard before publishing.] VELEURA is a premium skincare brand operating exclusively in Pakistan. Our complete brand story will be published here.</p>',
   'draft', false),
  ('faqs', 'faqs', 'FAQs',
   '<p class="placeholder">[PLACEHOLDER — replace this text in the owner dashboard before publishing.] Frequently asked questions will appear here.</p>',
   'FAQs', '<p class="placeholder">[PLACEHOLDER — replace this text in the owner dashboard before publishing.] Frequently asked questions will appear here.</p>',
   'draft', false),
  ('shipping-and-returns', 'shipping-and-returns', 'Shipping and Returns',
   '<p class="placeholder">[PLACEHOLDER — replace this text in the owner dashboard before publishing.]</p><p>Free shipping applies only when the eligible product total is strictly greater than PKR 5,000. Exactly PKR 5,000 does not qualify. Cash on Delivery is the payment method at launch.</p>',
   'Shipping and Returns', '<p class="placeholder">[PLACEHOLDER — replace this text in the owner dashboard before publishing.]</p><p>Free shipping applies only when the eligible product total is strictly greater than PKR 5,000. Exactly PKR 5,000 does not qualify. Cash on Delivery is the payment method at launch.</p>',
   'draft', false),
  ('contact', 'contact', 'Contact Us',
   '<p class="placeholder">[PLACEHOLDER — replace with your official support email, phone and address in the owner dashboard before publishing.]</p>',
   'Contact Us', '<p class="placeholder">[PLACEHOLDER — replace with your official support email, phone and address in the owner dashboard before publishing.]</p>',
   'draft', false),
  ('order-tracking', 'order-tracking', 'Order Tracking',
   '<p>Sign in to My Account to see your order history and current order status. Orders placed with Cash on Delivery can be tracked from your account page.</p>',
   'Order Tracking', '<p>Sign in to My Account to see your order history and current order status. Orders placed with Cash on Delivery can be tracked from your account page.</p>',
   'draft', false),
  ('skincare-routine', 'skincare-routine', 'Skincare Routine',
   '<p>Tell us your skin concern and preference to discover products from the VELEURA collection. This discovery tool is not a diagnosis, treatment or medical recommendation.</p>',
   'Skincare Routine', '<p>Tell us your skin concern and preference to discover products from the VELEURA collection. This discovery tool is not a diagnosis, treatment or medical recommendation.</p>',
   'draft', false),
  ('terms-and-conditions', 'terms-and-conditions', 'Terms and Conditions',
   '<p class="placeholder">[LEGAL PLACEHOLDER — replace with your real Terms of Service in the owner dashboard (Legal Policies) before publishing. Do not publish this placeholder.]</p>',
   'Terms and Conditions', '<p class="placeholder">[LEGAL PLACEHOLDER — replace with your real Terms of Service in the owner dashboard (Legal Policies) before publishing. Do not publish this placeholder.]</p>',
   'draft', true),
  ('privacy-policy', 'privacy-policy', 'Privacy Policy',
   '<p class="placeholder">[LEGAL PLACEHOLDER — replace with your real Privacy Policy in the owner dashboard (Legal Policies) before publishing. Do not publish this placeholder.]</p>',
   'Privacy Policy', '<p class="placeholder">[LEGAL PLACEHOLDER — replace with your real Privacy Policy in the owner dashboard (Legal Policies) before publishing. Do not publish this placeholder.]</p>',
   'draft', true)
ON CONFLICT (page_key) DO NOTHING;

-- policy versions: v1 placeholders, NOT published (checkout stays disabled
-- until the owner replaces and publishes real policy content)
INSERT INTO public.policy_versions (policy_type, version_number, title, content_html, is_published)
SELECT 'terms_of_service', 1, 'Terms and Conditions — v1 (PLACEHOLDER)',
  '<p class="placeholder">[LEGAL PLACEHOLDER — the owner must replace this text with the real Terms of Service in the owner dashboard before publishing. Checkout remains disabled until a real version is published.]</p>', false
WHERE NOT EXISTS (SELECT 1 FROM public.policy_versions WHERE policy_type = 'terms_of_service');

INSERT INTO public.policy_versions (policy_type, version_number, title, content_html, is_published)
SELECT 'privacy_policy', 1, 'Privacy Policy — v1 (PLACEHOLDER)',
  '<p class="placeholder">[LEGAL PLACEHOLDER — the owner must replace this text with the real Privacy Policy in the owner dashboard before publishing. Checkout remains disabled until a real version is published.]</p>', false
WHERE NOT EXISTS (SELECT 1 FROM public.policy_versions WHERE policy_type = 'privacy_policy');
