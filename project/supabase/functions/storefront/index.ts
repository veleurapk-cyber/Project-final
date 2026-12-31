// veleura edge function: storefront (deploy marker)
// Public storefront API: catalog + settings + links + content.
// GET /api/storefront/bootstrap  -> everything the site shell needs
// GET /api/storefront/products   -> active products with images
// GET /api/storefront/bundles    -> active bundles with items
// GET /api/storefront/categories
// GET /api/storefront/settings   -> public store settings (shipping rules)
// GET /api/storefront/links      -> enabled website links
// GET /api/storefront/pages      -> published content pages
// GET /api/storefront/policies?type=terms_of_service|privacy_policy
import { adminClient } from "./_lib/db.ts";
import { options, json, err, fail } from "./_lib/http.ts";

Deno.serve(async (req: Request) => {
const url = new URL(req.url);
const route = url.pathname.replace(/^\/storefront\/?/, "") || "bootstrap";

try {
  if (req.method === "OPTIONS") return options();
  if (req.method !== "GET") return err("Method not allowed", 405);
  const supabase = adminClient();

  switch (route) {
    case "bootstrap": {
      const [settings, links, pages] = await Promise.all([
        supabase.from("store_settings").select("store_name,support_email,support_phone,currency,shipping_fee_pkr,free_shipping_threshold_pkr,free_shipping_operator,email_from_name").eq("id", 1).maybeSingle(),
        supabase.from("website_links").select("*").eq("is_enabled", true).order("group_name").order("sort_order"),
        supabase.from("content_pages").select("page_key,title,slug,seo_title,meta_description,status,published_at").eq("status", "published"),
      ]);
      return json({
        settings: settings.data,
        links: links.data ?? [],
        pages: pages.data ?? [],
      });
    }
    case "products": {
      let q = supabase
        .from("products")
        .select("*, product_images(id,storage_path,alt_text,sort_order,is_main)")
        .eq("status", "active")
        .order("is_featured", { ascending: false })
        .order("name");
      const category = url.searchParams.get("category");
      if (category) q = q.eq("category_id", category);
      const { data, error } = await q;
      if (error) throw error;
      return json({ products: data ?? [] });
    }
    case "bundles": {
      const { data, error } = await supabase
        .from("bundles")
        .select("*, bundle_items(quantity, product:products(id,name,slug,price_pkr,product_images(storage_path,is_main)))")
        .eq("status", "active")
        .order("sort_order");
      if (error) throw error;
      return json({ bundles: data ?? [] });
    }
    case "categories": {
      const { data, error } = await supabase
        .from("categories")
        .select("*")
        .eq("is_active", true)
        .order("sort_order");
      if (error) throw error;
      return json({ categories: data ?? [] });
    }
    case "settings": {
      // public fields only: no owner notification email, no email config
      const { data, error } = await supabase.from("store_settings").select("store_name,support_email,support_phone,currency,shipping_fee_pkr,free_shipping_threshold_pkr,free_shipping_operator,email_from_name").eq("id", 1).maybeSingle();
      if (error) throw error;
      return json({ settings: data });
    }
    case "links": {
      const { data, error } = await supabase
        .from("website_links")
        .select("*")
        .eq("is_enabled", true)
        .order("group_name")
        .order("sort_order");
      if (error) throw error;
      return json({ links: data ?? [] });
    }
    case "pages": {
      const key = url.searchParams.get("key");
      let q = supabase
        .from("content_pages")
        .select("page_key,title,slug,content_html,seo_title,meta_description,status,published_at")
        .eq("status", "published");
      if (key) q = q.eq("page_key", key);
      const { data, error } = await q;
      if (error) throw error;
      return json({ pages: data ?? [] });
    }
    case "policies": {
      const type = url.searchParams.get("type") ?? "terms_of_service";
      if (!["terms_of_service", "privacy_policy"].includes(type)) {
        return err("Invalid policy type");
      }
      const { data, error } = await supabase
        .from("policy_versions")
        .select("id,policy_type,version_number,title,content_html,published_at")
        .eq("policy_type", type)
        .eq("is_published", true)
        .order("published_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      if (!data) return json({ policy: null });
      return json({ policy: data });
    }
    default:
      return err("Not found", 404);
  }
} catch (e) {
  return fail(e);
}
});
