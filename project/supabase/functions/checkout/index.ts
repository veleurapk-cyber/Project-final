// veleura edge function: checkout
// Checkout API — creates COD orders through the transactional database
// function `create_cod_order`, which validates policy acceptance, stock,
// and recalculates all prices server-side. Sends notification emails.
// POST /checkout  { items, customer_name, customer_phone, email_contact,
//   address_line1, address_city, address_postal_code, address_notes,
//   accepted_tos: true, accepted_privacy: true, customer_id? }
// Headers: Authorization Bearer <access_token> optional (registered users),
//          Idempotency-Key recommended.
//
// Auth context: the RPC is executed through an AS-USER client — the
// signed-in customer's own JWT when registered, the anon key for guests —
// so the SQL function's auth.uid() / customer_id ownership check sees the
// correct caller while all writes still run inside the SECURITY DEFINER
// function. The service-role client is used only for post-order reads.
import { createClient } from "npm:@supabase/supabase-js@2";
import { adminClient } from "./_lib/db.ts";
import { options, json, err, fail, getUser, readJson, esc } from "./_lib/http.ts";

function clientIp(req: Request): string {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    req.headers.get("cf-connecting-ip") ??
    ""
  );
}

// sliding-window checkout rate limit, backed by checkout_rate_hits
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_HITS = 10;

async function rateLimitOk(identifier: string): Promise<boolean> {
  const supabase = adminClient();
  const since = new Date(Date.now() - RATE_WINDOW_MS).toISOString();
  // prune old rows for this identifier
  await supabase.from("checkout_rate_hits").delete().lt("created_at", since).eq("identifier", identifier);
  const { count } = await supabase
    .from("checkout_rate_hits")
    .select("id", { count: "exact", head: true })
    .eq("identifier", identifier)
    .gte("created_at", since);
  if ((count ?? 0) >= RATE_MAX_HITS) return false;
  const { error } = await supabase.from("checkout_rate_hits").insert({ identifier });
  return !error;
}

function orderEmailHtml(orderNumber: string, name: string, items: { product_name: string; quantity: number; line_total_pkr: number }[], shipping: number, total: number): string {
  const rows = items
    .map((i) => `<tr><td style="padding:6px 12px">${esc(i.product_name)} × ${Number(i.quantity)}</td><td style="padding:6px 12px;text-align:right">Rs ${Number(i.line_total_pkr).toLocaleString()}</td></tr>`)
    .join("");
  const safeName = esc(name);
  return `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
    <h2 style="letter-spacing:2px">VELEURA</h2>
    <p>Thank you${safeName ? `, ${safeName}` : ""}. Your order has been received.</p>
    <p><strong>Order ${esc(orderNumber)}</strong> — Cash on Delivery</p>
    <table style="width:100%;border-collapse:collapse">${rows}
      <tr><td style="padding:6px 12px">Shipping</td><td style="padding:6px 12px;text-align:right">${shipping === 0 ? "Free" : `Rs ${Number(shipping).toLocaleString()}`}</td></tr>
      <tr><td style="padding:6px 12px;border-top:1px solid #eee"><strong>Total payable</strong></td>
      <td style="padding:6px 12px;border-top:1px solid #eee;text-align:right"><strong>Rs ${Number(total).toLocaleString()}</strong></td></tr>
    </table>
    <p style="color:#666;font-size:12px">You will pay this amount in cash when your order is delivered.</p>
  </div>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return options();
  if (req.method !== "POST") return err("Method not allowed", 405);

  try {
    const body = await readJson(req);
    const user = await getUser(req);
    const idempotencyKey = req.headers.get("Idempotency-Key") ?? (typeof body.idempotency_key === "string" ? body.idempotency_key : null);

    // abuse protection: per-IP sliding window (also covers guests)
    const ip = clientIp(req);
    if (ip && !(await rateLimitOk(ip))) {
      return err("Too many checkout attempts. Please wait a minute and try again.", 429);
    }

    // If signed in, force customer linkage to the authenticated account so
    // history is permanent; guests omit it. Customers cannot choose another
    // customer's id: the SQL function re-validates auth.uid() = customer_id.
    const customerId = user ? user.id : null;

    const payload = {
      customer_id: customerId,
      customer_name: body.customer_name,
      customer_phone: body.customer_phone,
      email_contact: body.email_contact ?? user?.email ?? null,
      address_line1: body.address_line1,
      address_city: body.address_city,
      address_postal_code: body.address_postal_code ?? null,
      address_notes: body.address_notes ?? null,
      items: body.items,
      accepted_tos: body.accepted_tos === true ? "true" : "false",
      accepted_privacy: body.accepted_privacy === true ? "true" : "false",
      ip_address: ip,
      user_agent: req.headers.get("user-agent") ?? "",
      idempotency_key: idempotencyKey,
      discount_pkr: 0,
    };

    // as-user client: carries the caller's JWT so auth.uid() is correct
    const authHeader = req.headers.get("Authorization") ?? "";
    const asUser = authHeader.startsWith("Bearer ")
      ? createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_ANON_KEY")!,
          { global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } }
        )
      : createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_ANON_KEY")!,
          { auth: { persistSession: false } }
        );

    const { data: orderResult, error: rpcError } = await asUser.rpc("create_cod_order", { p_payload: payload });
    if (rpcError) return err(rpcError.message, 400);
    if (!orderResult || typeof orderResult !== "object") return err("Order creation failed", 500);
    const result = orderResult as Record<string, unknown>;

    // Fetch created order + items for emails (skip duplicates)
    const duplicate = result.duplicate === true;
    if (!duplicate) {
      const supabase = adminClient();
      const orderId = String(result.order_id);
      const [{ data: order }, { data: items }] = await Promise.all([
        supabase.from("orders").select("order_number,subtotal_pkr,shipping_fee_pkr,total_pkr,customer_name,email_contact").eq("id", orderId).maybeSingle(),
        supabase.from("order_items").select("product_name,quantity,line_total_pkr").eq("order_id", orderId),
      ]);
      if (order) {
        const dedupeBase = `${orderId}`;
        const rows: Record<string, unknown>[] = [];
        const { data: settings } = await supabase.from("store_settings").select("owner_notify_email,email_provider,email_from_name,email_from_address").eq("id", 1).maybeSingle();
        if (settings?.owner_notify_email) {
          rows.push({
            order_id: orderId,
            kind: "owner_new_order",
            recipient: settings.owner_notify_email,
            subject: `New COD order ${order.order_number} — Rs ${Number(order.total_pkr).toLocaleString()}`,
            dedupe_key: `${dedupeBase}:owner`,
            status: "pending",
          });
        }
        const customerEmail = order.email_contact || user?.email;
        if (customerEmail) {
          rows.push({
            order_id: orderId,
            kind: "customer_confirmation",
            recipient: customerEmail,
            subject: `Your VELEURA order ${order.order_number} is confirmed`,
            dedupe_key: `${dedupeBase}:customer`,
            status: "pending",
          });
        }
        if (rows.length) {
          await supabase.from("email_logs").upsert(rows, { onConflict: "dedupe_key", ignoreDuplicates: true });
          await supabase.functions.invoke("mailer", { body: { action: "flush" } }).catch(() => {});
        }
      }
    }

    return json(result, duplicate ? 200 : 201);
  } catch (e) {
    return fail(e);
  }
});
