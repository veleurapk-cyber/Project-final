// veleura edge function: admin (deploy marker)
// Admin API — every owner-dashboard operation. Requires a signed-in user
// whose auth app_metadata.role === 'admin' (customers cannot set this).
// Routes (after /admin):
//   GET  /stats                     dashboard overview
//   GET  /products?q=&status=       list products (+images, category)
//   POST /products                  create product
//   PATCH /products/:id             update product
//   DELETE /products/:id            archive product (soft delete)
//   POST /products/:id/images       attach image paths (after storage upload)
//   PATCH /images/:id               update image (main flag, order, alt)
//   DELETE /images/:id              remove image
//   GET/POST/PATCH/DELETE /categories
//   GET/POST/PATCH/DELETE /bundles  (+ /bundles/:id/items)
//   GET  /orders?q=&status=         list orders
//   GET  /orders/:id                order detail (items, history, notes, acceptances)
//   PATCH /orders/:id/status        update status (+ history entry, restore stock on cancel)
//   POST /orders/:id/notes          add internal note
//   GET  /customers?q=              list customers with stats
//   GET  /customers/:id             customer profile + orders + acceptances
//   PATCH /customers/:id            update status
//   GET/POST/PATCH/DELETE /links    website link manager CRUD
//   GET/POST/PATCH /pages           content manager (draft/publish/preview)
//   POST /pages/:id/publish
//   GET/POST/PATCH /policies        legal policy versioning
//   POST /policies/:id/publish      publish a version (supersedes old)
//   GET  /email-logs                delivery logs
//   POST /email-logs/retry          retry failed emails
//   GET/PATCH /settings             store settings
import { adminClient } from "./_lib/db.ts";
import { options, json, err, fail, getUser, isAdminUser, readJson } from "./_lib/http.ts";

type Body = Record<string, unknown>;

async function logActivity(adminId: string, action: string, entityType: string, entityId?: string, changes?: unknown) {
  const supabase = adminClient();
  await supabase.from("admin_activity_logs").insert({
    admin_id: adminId,
    action,
    entity_type: entityType,
    entity_id: entityId ?? null,
    changes: changes ?? null,
  });
}

function slugify(s: string): string {
  return s.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || `item-${Date.now()}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return options();

  try {
    const user = await getUser(req);
    if (!user) return err("Authentication required", 401);
    if (!isAdminUser(user)) return err("Owner access required", 403);

    const supabase = adminClient();
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/admin\/?/, "");
    const parts = path.split("/").filter(Boolean);
    const method = req.method;

    // ---------- stats ----------
    if (parts[0] === "stats" && method === "GET") {
      const [{ count: productCount }, { count: activeProducts }, { count: orderCount }, { count: customerCount }, { data: recentOrders }, { data: statusCounts }, { data: revenueAgg }, { count: lowStock }] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }).neq("status", "archived"),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("status", "active"),
        supabase.from("orders").select("id", { count: "exact", head: true }),
        supabase.from("customer_profiles").select("id", { count: "exact", head: true }),
        supabase.from("orders").select("id,order_number,customer_name,total_pkr,status,created_at").order("created_at", { ascending: false }).limit(8),
        supabase.from("orders").select("status"),
        supabase.from("orders").select("total_pkr,status").neq("status", "cancelled"),
        supabase.from("products").select("id", { count: "exact", head: true }).eq("track_inventory", true).lte("stock_qty", 5).neq("status", "archived"),
      ]);
      const revenue = (revenueAgg ?? []).filter((o) => !["cancelled"].includes(o.status)).reduce((s, o) => s + Number(o.total_pkr), 0);
      const byStatus: Record<string, number> = {};
      for (const o of statusCounts ?? []) byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
      return json({
        products: { total: productCount ?? 0, active: activeProducts ?? 0, lowStock: lowStock ?? 0 },
        orders: { total: orderCount ?? 0, byStatus },
        customers: { total: customerCount ?? 0 },
        revenuePkr: revenue,
        recentOrders: recentOrders ?? [],
      });
    }

    // ---------- products ----------
    if (parts[0] === "products") {
      const productId = parts[1];
      if (!productId && method === "GET") {
        let q = supabase.from("products").select("*, product_images(id,storage_path,alt_text,sort_order,is_main), categories(id,name,slug)").order("created_at", { ascending: false });
        const status = url.searchParams.get("status");
        const search = url.searchParams.get("q");
        if (status) q = q.eq("status", status);
        if (search) q = q.ilike("name", `%${search}%`);
        const { data, error } = await q;
        if (error) throw error;
        return json({ products: data ?? [] });
      }
      if (!productId && method === "POST") {
        const body = await readJson(req);
        const name = String(body.name ?? "").trim();
        if (!name) return err("Product name is required");
        const { data, error } = await supabase.from("products").insert({
          name,
          slug: body.slug ? slugify(String(body.slug)) : slugify(name),
          description: body.description ?? null,
          ingredients: body.ingredients ?? null,
          how_to_use: body.how_to_use ?? null,
          precautions: body.precautions ?? null,
          price_pkr: Number(body.price_pkr ?? 0),
          compare_at_price_pkr: body.compare_at_price_pkr != null ? Number(body.compare_at_price_pkr) : null,
          stock_qty: Number(body.stock_qty ?? 0),
          track_inventory: body.track_inventory ?? true,
          low_stock_threshold: Number(body.low_stock_threshold ?? 5),
          allow_backorder: body.allow_backorder ?? false,
          status: body.status ?? "draft",
          is_featured: body.is_featured ?? false,
          category_id: body.category_id || null,
        }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "product.create", "product", data!.id, { name });
        return json({ product: data }, 201);
      }
      if (productId && parts[2] === "images" && method === "POST") {
        const body = await readJson(req);
        const images = Array.isArray(body.images) ? body.images : [];
        const rows = images.map((im, idx) => {
          const img = im as Record<string, unknown>;
          return {
            product_id: productId,
            storage_path: String(img.storage_path ?? ""),
            alt_text: (img.alt_text as string) ?? null,
            sort_order: Number(img.sort_order ?? idx),
            is_main: Boolean(img.is_main) && idx === 0,
          };
        }).filter((r) => r.storage_path);
        if (!rows.length) return err("No images provided");
        const { data, error } = await supabase.from("product_images").insert(rows).select();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "product.images", "product", productId, { count: rows.length });
        return json({ images: data }, 201);
      }
      if (productId && method === "PATCH") {
        const body = await readJson(req);
        const allowed: Record<string, unknown> = {};
        for (const k of ["name", "slug", "description", "ingredients", "how_to_use", "precautions", "compare_at_price_pkr", "track_inventory", "low_stock_threshold", "allow_backorder", "status", "is_featured", "category_id"]) {
          if (k in body) allowed[k] = body[k] === "" && k === "category_id" ? null : body[k];
        }
        if ("price_pkr" in body) allowed.price_pkr = Number(body.price_pkr);
        if ("stock_qty" in body) allowed.stock_qty = Number(body.stock_qty);
        if ("low_stock_threshold" in body) allowed.low_stock_threshold = Number(body.low_stock_threshold);
        if ("name" in allowed) allowed.slug = body.slug ? slugify(String(body.slug)) : slugify(String(allowed.name));
        if ("category_id" in allowed) allowed.category_id = allowed.category_id || null;
        const { data, error } = await supabase.from("products").update(allowed).eq("id", productId).select().maybeSingle();
        if (error) return err(error.message, 400);
        if (!data) return err("Product not found", 404);
        await logActivity(user.id, "product.update", "product", productId, allowed);
        return json({ product: data });
      }
      if (productId && method === "DELETE") {
        // archive (soft delete) — historical orders keep their snapshots
        const { error } = await supabase.from("products").update({ status: "archived" }).eq("id", productId);
        if (error) return err(error.message, 400);
        await logActivity(user.id, "product.archive", "product", productId);
        return json({ ok: true });
      }
    }

    // ---------- product images ----------
    if (parts[0] === "images" && parts[1]) {
      const imageId = parts[1];
      if (method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        if ("alt_text" in body) upd.alt_text = body.alt_text;
        if ("sort_order" in body) upd.sort_order = Number(body.sort_order);
        if ("is_main" in body) upd.is_main = Boolean(body.is_main);
        if (upd.is_main === true) {
          const { data: img } = await supabase.from("product_images").select("product_id").eq("id", imageId).maybeSingle();
          if (img) await supabase.from("product_images").update({ is_main: false }).eq("product_id", img.product_id).neq("id", imageId);
        }
        const { data, error } = await supabase.from("product_images").update(upd).eq("id", imageId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "image.update", "product_image", imageId, upd);
        return json({ image: data });
      }
      if (method === "DELETE") {
        const { data: img } = await supabase.from("product_images").select("storage_path").eq("id", imageId).maybeSingle();
        if (img?.storage_path) {
          await supabase.storage.from("product-images").remove([img.storage_path]);
        }
        const { error } = await supabase.from("product_images").delete().eq("id", imageId);
        if (error) return err(error.message, 400);
        await logActivity(user.id, "image.delete", "product_image", imageId);
        return json({ ok: true });
      }
    }

    // ---------- categories ----------
    if (parts[0] === "categories") {
      const catId = parts[1];
      if (!catId && method === "GET") {
        const { data, error } = await supabase.from("categories").select("*, products(count)").order("sort_order");
        if (error) return err(error.message, 400);
        return json({ categories: data ?? [] });
      }
      if (!catId && method === "POST") {
        const body = await readJson(req);
        const name = String(body.name ?? "").trim();
        if (!name) return err("Category name is required");
        const { data, error } = await supabase.from("categories").insert({
          name, slug: slugify(String(body.slug ?? name)),
          description: body.description ?? null,
          sort_order: Number(body.sort_order ?? 0),
          is_active: body.is_active ?? true,
        }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "category.create", "category", data!.id, { name });
        return json({ category: data }, 201);
      }
      if (catId && method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        for (const k of ["name", "description", "is_active"]) if (k in body) upd[k] = body[k];
        if ("slug" in body) upd.slug = slugify(String(body.slug));
        if ("sort_order" in body) upd.sort_order = Number(body.sort_order);
        const { data, error } = await supabase.from("categories").update(upd).eq("id", catId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "category.update", "category", catId, upd);
        return json({ category: data });
      }
      if (catId && method === "DELETE") {
        const { error } = await supabase.from("categories").delete().eq("id", catId);
        if (error) return err(error.message, 400);
        await logActivity(user.id, "category.delete", "category", catId);
        return json({ ok: true });
      }
    }

    // ---------- bundles ----------
    if (parts[0] === "bundles") {
      const bundleId = parts[1];
      if (!bundleId && method === "GET") {
        const { data, error } = await supabase
          .from("bundles")
          .select("*, bundle_items(quantity, product:products(id,name,slug,price_pkr,status))")
          .order("created_at", { ascending: false });
        if (error) return err(error.message, 400);
        return json({ bundles: data ?? [] });
      }
      if (!bundleId && method === "POST") {
        const body = await readJson(req);
        const name = String(body.name ?? "").trim();
        if (!name) return err("Bundle name is required");
        const { data, error } = await supabase.from("bundles").insert({
          name,
          slug: slugify(String(body.slug ?? name)),
          description: body.description ?? null,
          bundle_price_pkr: Number(body.bundle_price_pkr ?? 0),
          compare_at_price_pkr: body.compare_at_price_pkr != null ? Number(body.compare_at_price_pkr) : null,
          image_storage_path: body.image_storage_path ?? null,
          status: body.status ?? "draft",
          is_featured: body.is_featured ?? false,
          sort_order: Number(body.sort_order ?? 0),
        }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "bundle.create", "bundle", data!.id, { name });
        return json({ bundle: data }, 201);
      }
      if (bundleId && parts[2] === "items" && method === "POST") {
        const body = await readJson(req);
        const items = Array.isArray(body.items) ? body.items : [];
        // replace set of items
        const { error: delErr } = await supabase.from("bundle_items").delete().eq("bundle_id", bundleId);
        if (delErr) return err(delErr.message, 400);
        const rows = items.map((it) => {
          const item = it as Record<string, unknown>;
          return { bundle_id: bundleId, product_id: String(item.product_id), quantity: Number(item.quantity ?? 1) };
        }).filter((r) => r.product_id && r.quantity > 0);
        if (rows.length) {
          const { error } = await supabase.from("bundle_items").insert(rows);
          if (error) return err(error.message, 400);
        }
        await logActivity(user.id, "bundle.items", "bundle", bundleId, { count: rows.length });
        return json({ ok: true });
      }
      if (bundleId && method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        for (const k of ["name", "description", "image_storage_path", "status", "is_featured"]) if (k in body) upd[k] = body[k];
        if ("slug" in body) upd.slug = slugify(String(body.slug));
        if ("bundle_price_pkr" in body) upd.bundle_price_pkr = Number(body.bundle_price_pkr);
        if ("compare_at_price_pkr" in body) upd.compare_at_price_pkr = body.compare_at_price_pkr != null ? Number(body.compare_at_price_pkr) : null;
        if ("sort_order" in body) upd.sort_order = Number(body.sort_order);
        const { data, error } = await supabase.from("bundles").update(upd).eq("id", bundleId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "bundle.update", "bundle", bundleId, upd);
        return json({ bundle: data });
      }
      if (bundleId && method === "DELETE") {
        const { error } = await supabase.from("bundles").update({ status: "archived" }).eq("id", bundleId);
        if (error) return err(error.message, 400);
        await logActivity(user.id, "bundle.archive", "bundle", bundleId);
        return json({ ok: true });
      }
    }

    // ---------- orders ----------
    if (parts[0] === "orders") {
      const orderId = parts[1];
      if (!orderId && method === "GET") {
        const status = url.searchParams.get("status");
        const q = url.searchParams.get("q");
        let query = supabase
          .from("orders")
          .select("id,order_number,customer_id,customer_name,customer_phone,city:address_city,total_pkr,status,payment_status,created_at")
          .order("created_at", { ascending: false })
          .limit(200);
        if (status) query = query.eq("status", status);
        if (q) query = query.or(`order_number.ilike.%${q}%,customer_name.ilike.%${q}%,customer_phone.ilike.%${q}%`);
        const { data, error } = await query;
        if (error) return err(error.message, 400);
        return json({ orders: data ?? [] });
      }
      if (orderId && !parts[2] && method === "GET") {
        const [{ data: order }, { data: items }, { data: history }, { data: notes }, { data: acceptances }] = await Promise.all([
          supabase.from("orders").select("*, policy_tos:policy_versions!orders_policy_tos_version_id_fkey(version_number,policy_type), policy_privacy:policy_versions!orders_policy_privacy_version_id_fkey(version_number,policy_type)").eq("id", orderId).maybeSingle(),
          supabase.from("order_items").select("*").eq("order_id", orderId),
          supabase.from("order_status_history").select("*").eq("order_id", orderId).order("created_at"),
          supabase.from("order_notes").select("*").eq("order_id", orderId).order("created_at"),
          supabase.from("policy_acceptances").select("*").eq("order_id", orderId),
        ]);
        if (!order) return err("Order not found", 404);
        return json({ order, items: items ?? [], history: history ?? [], notes: notes ?? [], acceptances: acceptances ?? [] });
      }
      if (orderId && parts[2] === "status" && method === "PATCH") {
        const body = await readJson(req);
        const next = String(body.status ?? "");
        const allowedStatuses = ["pending", "confirmed", "processing", "dispatched", "delivered", "cancelled"];
        if (!allowedStatuses.includes(next)) return err("Invalid status");
        const { data: order } = await supabase.from("orders").select("id,status,customer_id,total_pkr,order_number,email_contact").eq("id", orderId).maybeSingle();
        if (!order) return err("Order not found", 404);
        if (order.status === next) return json({ ok: true, unchanged: true });
        const { error } = await supabase.from("orders").update({ status: next }).eq("id", orderId);
        if (error) return err(error.message, 400);
        await supabase.from("order_status_history").insert({
          order_id: orderId, from_status: order.status, to_status: next,
          changed_by: user.id, note: (body.note as string) ?? null,
        });
        // cancelled orders restore reserved inventory through the
        // stock_restorations ledger — an order can restore stock at most
        // once, regardless of repeated status flips (restore_stock itself
        // is called with the ACTUAL recorded order-item quantities)
        if (next === "cancelled" && order.status !== "cancelled") {
          await supabase.rpc("restore_order_stock", { p_order_id: orderId, p_restored_by: user.id }).catch(() => {});
        }
        // customer status-update email (dedupe per order+status)
        const customerEmail = order.email_contact;
        if (customerEmail && next !== "pending") {
          await supabase.from("email_logs").upsert({
            order_id: orderId,
            kind: "order_status_update",
            recipient: customerEmail,
            subject: `Your VELEURA order ${order.order_number}: ${next}`,
            dedupe_key: `${orderId}:status:${next}`,
            status: "pending",
          }, { onConflict: "dedupe_key", ignoreDuplicates: true });
          await supabase.functions.invoke("mailer", { body: { action: "flush" } }).catch(() => {});
        }
        await logActivity(user.id, "order.status", "order", orderId, { from: order.status, to: next });
        return json({ ok: true });
      }
      if (orderId && parts[2] === "notes" && method === "POST") {
        const body = await readJson(req);
        const note = String(body.note ?? "").trim();
        if (!note) return err("Note text is required");
        const { data, error } = await supabase.from("order_notes").insert({ order_id: orderId, note, author_id: user.id }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "order.note", "order", orderId);
        return json({ note: data }, 201);
      }
    }

    // ---------- customers ----------
    if (parts[0] === "customers") {
      const customerId = parts[1];
      if (!customerId && method === "GET") {
        const q = url.searchParams.get("q");
        let query = supabase
          .from("customer_profiles")
          .select("id,email,name,phone,status,order_count,last_order_at,last_login_at,registered_at")
          .order("registered_at", { ascending: false })
          .limit(200);
        if (q) query = query.or(`email.ilike.%${q}%,name.ilike.%${q}%,phone.ilike.%${q}%`);
        const { data, error } = await query;
        if (error) return err(error.message, 400);
        return json({ customers: data ?? [] });
      }
      if (customerId && !parts[2] && method === "GET") {
        const [{ data: profile }, { data: orders }, { data: acceptances }] = await Promise.all([
          supabase.from("customer_profiles").select("*").eq("id", customerId).maybeSingle(),
          supabase.from("orders").select("id,order_number,status,total_pkr,created_at,payment_status").eq("customer_id", customerId).order("created_at", { ascending: false }),
          supabase.from("policy_acceptances").select("policy_type,policy_version_number,accepted_at,acceptance_context").eq("customer_id", customerId).order("accepted_at", { ascending: false }).limit(20),
        ]);
        if (!profile) return err("Customer not found", 404);
        return json({ customer: profile, orders: orders ?? [], acceptances: acceptances ?? [] });
      }
      if (customerId && method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        if ("status" in body) {
          if (!["active", "disabled"].includes(String(body.status))) return err("Invalid status");
          upd.status = body.status;
        }
        const { data, error } = await supabase.from("customer_profiles").update(upd).eq("id", customerId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "customer.update", "customer", customerId, upd);
        return json({ customer: data });
      }
    }

    // ---------- website links ----------
    if (parts[0] === "links") {
      const linkId = parts[1];
      if (!linkId && method === "GET") {
        const { data, error } = await supabase.from("website_links").select("*").order("group_name").order("sort_order");
        if (error) return err(error.message, 400);
        return json({ links: data ?? [] });
      }
      if (!linkId && method === "POST") {
        const body = await readJson(req);
        const elementKey = String(body.element_key ?? "").trim();
        const label = String(body.label ?? "").trim();
        const destination = String(body.destination ?? "").trim();
        if (!elementKey || !label || !destination) return err("element_key, label and destination are required");
        if (!["header","footer","homepage","banner","shop","product","bundle","contact","custom"].includes(String(body.group_name))) return err("Invalid group");
        if (!["internal","external"].includes(String(body.destination_type ?? "internal"))) return err("Invalid destination type");
        const { data, error } = await supabase.from("website_links").insert({
          element_key: elementKey,
          label, group_name: body.group_name,
          destination_type: body.destination_type ?? "internal",
          destination,
          is_enabled: body.is_enabled ?? true,
          sort_order: Number(body.sort_order ?? 0),
        }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "link.create", "website_link", data!.id, { elementKey });
        return json({ link: data }, 201);
      }
      if (linkId && method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        for (const k of ["label", "destination", "destination_type", "is_enabled", "group_name"]) if (k in body) upd[k] = body[k];
        if ("sort_order" in body) upd.sort_order = Number(body.sort_order);
        if ("is_enabled" in body) upd.is_enabled = Boolean(body.is_enabled);
        upd.updated_at = new Date().toISOString();
        const { data, error } = await supabase.from("website_links").update(upd).eq("id", linkId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "link.update", "website_link", linkId, upd);
        return json({ link: data });
      }
      if (linkId && method === "DELETE") {
        const { error } = await supabase.from("website_links").delete().eq("id", linkId);
        if (error) return err(error.message, 400);
        await logActivity(user.id, "link.delete", "website_link", linkId);
        return json({ ok: true });
      }
    }

    // ---------- content pages ----------
    if (parts[0] === "pages") {
      const pageId = parts[1];
      if (!pageId && method === "GET") {
        const { data, error } = await supabase.from("content_pages").select("*").order("page_key");
        if (error) return err(error.message, 400);
        return json({ pages: data ?? [] });
      }
      if (!pageId && method === "POST") {
        const body = await readJson(req);
        const title = String(body.title ?? "").trim();
        const pageKey = String(body.page_key ?? "").trim();
        if (!title || !pageKey) return err("title and page_key are required");
        const { data, error } = await supabase.from("content_pages").insert({
          page_key: pageKey,
          title,
          slug: slugify(String(body.slug ?? title)),
          content_html: String(body.content_html ?? ""),
          draft_title: title,
          draft_content_html: String(body.content_html ?? ""),
          meta_description: body.meta_description ?? null,
          seo_title: body.seo_title ?? null,
          status: "draft",
          is_system: Boolean(body.is_system ?? false),
        }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "page.create", "content_page", data!.id, { title });
        return json({ page: data }, 201);
      }
      if (pageId && !parts[2] && method === "GET") {
        const { data, error } = await supabase.from("content_pages").select("*").eq("id", pageId).maybeSingle();
        if (error) return err(error.message, 400);
        if (!data) return err("Page not found", 404);
        return json({ page: data });
      }
      if (pageId && !parts[2] && method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        // draft edits are saved separately from the live published copy
        if ("draft_title" in body) upd.draft_title = body.draft_title;
        if ("draft_content_html" in body) upd.draft_content_html = body.draft_content_html;
        if ("meta_description" in body) upd.meta_description = body.meta_description;
        if ("seo_title" in body) upd.seo_title = body.seo_title;
        if ("title" in body && !("draft_title" in body)) upd.draft_title = body.title;
        if ("content_html" in body && !("draft_content_html" in body)) upd.draft_content_html = body.content_html;
        upd.updated_at = new Date().toISOString();
        const { data, error } = await supabase.from("content_pages").update(upd).eq("id", pageId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "page.draft_save", "content_page", pageId);
        return json({ page: data });
      }
      if (pageId && parts[2] === "publish" && method === "POST") {
        const { data: page } = await supabase.from("content_pages").select("*").eq("id", pageId).maybeSingle();
        if (!page) return err("Page not found", 404);
        const { data, error } = await supabase.from("content_pages").update({
          title: page.draft_title ?? page.title,
          content_html: page.draft_content_html ?? page.content_html,
          status: "published",
          published_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }).eq("id", pageId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "page.publish", "content_page", pageId, { title: data!.title });
        return json({ page: data });
      }
    }

    // ---------- legal policies ----------
    if (parts[0] === "policies") {
      const policyId = parts[1];
      if (!policyId && method === "GET") {
        const { data, error } = await supabase.from("policy_versions").select("*").order("policy_type").order("version_number", { ascending: false });
        if (error) return err(error.message, 400);
        return json({ policies: data ?? [] });
      }
      if (!policyId && method === "POST") {
        const body = await readJson(req);
        const policyType = String(body.policy_type ?? "");
        if (!["terms_of_service", "privacy_policy"].includes(policyType)) return err("Invalid policy type");
        const title = String(body.title ?? "").trim();
        if (!title) return err("Title is required");
        // next version number for this policy type
        const { data: existing } = await supabase.from("policy_versions").select("version_number").eq("policy_type", policyType).order("version_number", { ascending: false }).limit(1);
        const nextVersion = ((existing?.[0]?.version_number as number) ?? 0) + 1;
        const { data, error } = await supabase.from("policy_versions").insert({
          policy_type: policyType,
          version_number: nextVersion,
          title,
          content_html: String(body.content_html ?? ""),
          is_published: false,
          created_by: user.id,
        }).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "policy.create", "policy_version", data!.id, { policyType, version: nextVersion });
        return json({ policy: data }, 201);
      }
      if (policyId && !parts[2] && method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = {};
        if ("title" in body) upd.title = body.title;
        if ("content_html" in body) upd.content_html = body.content_html;
        const { data, error } = await supabase.from("policy_versions").update(upd).eq("id", policyId).select().maybeSingle();
        if (error) return err(error.message, 400);
        if (!data) return err("Policy version not found", 404);
        if (data.is_published) return err("Published policy versions are immutable; create a new version instead", 400);
        await logActivity(user.id, "policy.update", "policy_version", policyId);
        return json({ policy: data });
      }
      if (policyId && parts[2] === "publish" && method === "POST") {
        const { data: pol } = await supabase.from("policy_versions").select("*").eq("id", policyId).maybeSingle();
        if (!pol) return err("Policy version not found", 404);
        if (pol.is_published) return json({ policy: pol });
        // unpublish other versions of this type, then publish this one —
        // checkout always binds to the latest published version
        await supabase.from("policy_versions").update({ is_published: false }).eq("policy_type", pol.policy_type);
        const { data, error } = await supabase.from("policy_versions").update({
          is_published: true, published_at: new Date().toISOString(),
        }).eq("id", policyId).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "policy.publish", "policy_version", policyId, { type: pol.policy_type, version: pol.version_number });
        return json({ policy: data });
      }
    }

    // ---------- email logs ----------
    if (parts[0] === "email-logs" && method === "GET") {
      const { data, error } = await supabase.from("email_logs").select("*").order("created_at", { ascending: false }).limit(200);
      if (error) return err(error.message, 400);
      return json({ logs: data ?? [] });
    }
    if (parts[0] === "email-logs" && parts[1] === "retry" && method === "POST") {
      const { data: failed } = await supabase.from("email_logs").select("id").eq("status", "failed").limit(50);
      if (failed?.length) {
        await supabase.from("email_logs").update({ status: "pending", retry_count: 0, error_message: null }).in("id", failed.map((f) => f.id));
      }
      await supabase.functions.invoke("mailer", { body: { action: "flush" } }).catch(() => {});
      await logActivity(user.id, "email.retry", "email_logs");
      return json({ retried: failed?.length ?? 0 });
    }

    // ---------- settings ----------
    if (parts[0] === "settings") {
      if (method === "GET") {
        const { data, error } = await supabase.from("store_settings").select("*").eq("id", 1).maybeSingle();
        if (error) return err(error.message, 400);
        return json({ settings: data });
      }
      if (method === "PATCH") {
        const body = await readJson(req);
        const upd: Record<string, unknown> = { updated_at: new Date().toISOString() };
        for (const k of ["store_name", "support_email", "support_phone", "owner_notify_email", "email_provider", "email_from_name", "email_from_address"]) {
          if (k in body) upd[k] = body[k] === "" ? null : body[k];
        }
        if ("shipping_fee_pkr" in body) upd.shipping_fee_pkr = body.shipping_fee_pkr === null || body.shipping_fee_pkr === "" ? null : Number(body.shipping_fee_pkr);
        if ("free_shipping_threshold_pkr" in body) upd.free_shipping_threshold_pkr = Number(body.free_shipping_threshold_pkr);
        if ("email_provider" in body && !["none", "resend", "smtp_relay"].includes(String(body.email_provider))) return err("Invalid email provider");
        const { data, error } = await supabase.from("store_settings").update(upd).eq("id", 1).select().maybeSingle();
        if (error) return err(error.message, 400);
        await logActivity(user.id, "settings.update", "store_settings", "1", upd);
        return json({ settings: data });
      }
    }

    // ---------- account security (change own password) ----------
    if (parts[0] === "account" && parts[1] === "password" && method === "POST") {
      const body = await readJson(req);
      const currentPassword = String(body.current_password ?? "");
      const newPassword = String(body.new_password ?? "");
      if (newPassword.length < 10) return err("New password must be at least 10 characters");
      // verify the current password before allowing a change
      const verifyRes = await fetch(`${Deno.env.get("SUPABASE_URL")!}/auth/v1/token?grant_type=password`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: Deno.env.get("SUPABASE_ANON_KEY")! },
        body: JSON.stringify({ email: user.email, password: currentPassword }),
      });
      if (!verifyRes.ok) return err("Current password is incorrect", 403);
      const { error: updateErr } = await supabase.auth.admin.updateUserById(user.id, { password: newPassword });
      if (updateErr) return err(updateErr.message, 400);
      await logActivity(user.id, "admin.password_change", "auth_user", user.id);
      return json({ ok: true });
    }

    return err("Not found", 404);
  } catch (e) {
    return fail(e);
  }
});
