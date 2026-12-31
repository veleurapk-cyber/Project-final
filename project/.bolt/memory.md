# Project memory

## Product intent & audience

- Veleura: e-commerce platform for skincare/wellness-style products (products with ingredients, usage, precautions; concern-based merchandising; bundles).
- Audience: direct-to-consumer Pakistani market — Cash on Delivery (COD) checkout, PKR pricing.
- Scope: original Hostinger-designed frontend integrated with existing Supabase backend; customer accounts, owner dashboard, automated email notifications. Project is feature-complete pending owner launch steps.

## Brand personality & voice

- Elegant, minimal, story-driven skincare brand (story/philosophy sections, "essentials," concerns).

## Visual design & UX direction

- Storefront design: black/white palette, Montserrat typography, pill-shaped buttons.
- Home: hero, essentials grid, bundles, concerns, brand story, philosophy, newsletter.
- Shop with filters; product detail pages with image galleries and Ingredients / How to Use / Precautions sections.
- Shopping bag as a drawer; COD checkout with two separate mandatory policy checkboxes (never pre-checked); order confirmation page.
- Owner dashboard at `/admin` (one-time owner setup flow that locks after first use) manages products, bundles, orders, customers, links, content, policies, email, settings.
- Beauty/production-quality standard per `.bolt/prompt` global instructions.

## Decisions, constraints & rationale

- Stack: Vite + React (JSX, Tailwind, lucide-react only), `@/` path alias; backend: Supabase with 6 migrations (catalog, bundles, orders with price snapshots, policy acceptance ledger, website links, content pages, email logs).
- 5 Supabase edge functions deployed: storefront API, checkout, admin API, mailer, owner setup — all verified live.
- Security posture (intentional): `create_cod_order` executable by anon/authenticated (sole checkout path, fully server-side validated); `is_admin()` by authenticated for dashboard reads.
- Business rules enforced server-side/DB: free shipping only strictly above PKR 5,000; duplicate order prevention; checkout refuses to run until shipping fee configured; policy acceptance enforced at checkout and logged.
- Emails via Resend; API key stored as `RESEND_API_KEY` in Supabase Edge Function secrets (secure storage — never in code). Duplicate protection + retries.
- Launch prerequisites (owner, via dashboard, no code): (1) visit `/admin` to create owner login, (2) set shipping fee + owner notification email in Settings, (3) replace two legal policy placeholders and publish — checkout auto-activates, (4) add prices/stock, set products Active, (5) configure Resend key + verify sending domain.
- Storefront reads live data everywhere (nav/footer via link manager, product/bundle pages, checkout); hidden products and disabled checkout are by design until launch steps done.
- Seed data live: 7 products, 3 bundles, 29 managed links, 8 content pages, 2 policy placeholders.

## Open questions & assumptions

- Owner's Resend sending domain and notification email not yet confirmed.
- Final legal policy texts pending from owner.
- Assumed single-store owner (one-time admin setup flow); multi-admin support not designed.
- Minor fix applied: `prevent_negative_stock` function `search_path` security warning — verify it landed in the latest migration set.