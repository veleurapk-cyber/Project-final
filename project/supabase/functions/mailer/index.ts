// veleura edge function: mailer
// Mailer — delivers pending notification emails via Resend.
// POST /mailer  { action: "flush" }
//
// Authorization: this endpoint performs server-to-server work only.
// It accepts either the service role key (internal invocation from other
// edge functions) or a valid admin session. Arbitrary public visitors are
// rejected, so email delivery cannot be triggered by outsiders.
//
// Reliability: pending jobs are claimed ATOMICALLY (status pending ->
// sending by conditional update), delivery results are logged, failures
// retry up to 3 times, and the unique dedupe_key prevents duplicate
// notifications for the same order + kind.
import { adminClient } from "./_lib/db.ts";
import { options, json, err, fail, getUser, isAdminUser, esc } from "./_lib/http.ts";

const MAX_RETRIES = 3;

function moneyTable(order: Record<string, unknown>, items: Record<string, unknown>[], escFn: (s: unknown) => string): string {
  const rows = (items ?? [])
    .map((i) => `<tr><td style="padding:6px 12px">${escFn(i.product_name)} × ${Number(i.quantity)}</td><td style="padding:6px 12px;text-align:right">Rs ${Number(i.line_total_pkr).toLocaleString()}</td></tr>`)
    .join("");
  const shipping = Number(order.shipping_fee_pkr);
  return `<table style="width:100%;border-collapse:collapse">${rows}
    <tr><td style="padding:6px 12px">Shipping</td><td style="padding:6px 12px;text-align:right">${shipping === 0 ? "Free" : `Rs ${shipping.toLocaleString()}`}</td></tr>
    <tr><td style="padding:6px 12px;border-top:1px solid #eee"><strong>Total payable</strong></td>
    <td style="padding:6px 12px;border-top:1px solid #eee;text-align:right"><strong>Rs ${Number(order.total_pkr).toLocaleString()}</strong></td></tr></table>`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return options();
  if (req.method !== "POST") return err("Method not allowed", 405);

  try {
    // --- server-to-server / admin-only authorization ---
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
    const authHeader = req.headers.get("Authorization") ?? "";
    const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice("Bearer ".length) : "";
    let authorized = bearer === serviceKey && bearer.length > 0;
    if (!authorized) {
      const user = await getUser(req);
      authorized = !!user && isAdminUser(user);
    }
    if (!authorized) return err("Not authorized", 403);

    const supabase = adminClient();
    const apiKey = Deno.env.get("RESEND_API_KEY");
    const fromAddress = Deno.env.get("EMAIL_FROM_ADDRESS") ?? "VELEURA <onboarding@resend.dev>";

    const { data: pending, error } = await supabase
      .from("email_logs")
      .select("id,kind,recipient,subject,order_id,retry_count")
      .eq("status", "pending")
      .order("created_at")
      .limit(20);
    if (error) throw error;
    if (!pending || pending.length === 0) return json({ sent: 0, skipped: 0, reason: apiKey ? null : "RESEND_API_KEY not configured" });

    let sent = 0;
    let skipped = 0;

    for (const log of pending) {
      if (!apiKey) {
        await supabase.from("email_logs").update({
          status: "failed",
          error_message: "Email provider not configured: RESEND_API_KEY secret missing",
        }).eq("id", log.id);
        skipped++;
        continue;
      }

      // atomic single-instance claim: only the worker that flips
      // pending -> sending may deliver this job
      const { data: claimed } = await supabase
        .from("email_logs")
        .update({ status: "sending" })
        .eq("id", log.id)
        .eq("status", "pending")
        .select("id");
      if (!claimed || claimed.length === 0) {
        skipped++; // another worker claimed it
        continue;
      }

      // load order data for the body
      let html = "";
      if (log.order_id) {
        const [{ data: order }, { data: items }] = await Promise.all([
          supabase.from("orders").select("order_number,subtotal_pkr,shipping_fee_pkr,total_pkr,customer_name,customer_phone,address_city,status").eq("id", log.order_id).maybeSingle(),
          supabase.from("order_items").select("product_name,quantity,line_total_pkr").eq("order_id", log.order_id),
        ]);
        if (order) {
          if (log.kind === "order_status_update") {
            html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
              <h2 style="letter-spacing:2px">VELEURA</h2>
              <p>Hello${order.customer_name ? ` ${esc(order.customer_name)}` : ""}, your order status has been updated.</p>
              <p><strong>Order ${esc(order.order_number)}</strong> — new status: <strong>${esc(log.subject ?? "").replace(/^.*?:\s*/, "")}</strong></p>
              <p style="color:#666;font-size:12px">Track your order any time from your VELEURA account.</p></div>`;
          } else if (log.kind === "owner_new_order") {
            html = `<div style="font-family:Arial,sans-serif">
              <h2 style="letter-spacing:2px">VELEURA — New Order</h2>
              <p><strong>${esc(order.order_number)}</strong> (Cash on Delivery)</p>
              <p>Customer: ${esc(order.customer_name)} — ${esc(order.customer_phone)}<br/>City: ${esc(order.address_city)}</p>
              ${moneyTable(order, items ?? [], esc)}
              <p style="color:#666;font-size:12px">Manage this order in the VELEURA owner dashboard.</p></div>`;
          } else {
            html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto">
              <h2 style="letter-spacing:2px">VELEURA</h2>
              <p>Thank you${order.customer_name ? `, ${esc(order.customer_name)}` : ""}. Your order has been received.</p>
              <p><strong>Order ${esc(order.order_number)}</strong> — Cash on Delivery</p>
              ${moneyTable(order, items ?? [], esc)}
              <p style="color:#666;font-size:12px">You will pay this amount in cash when your order is delivered.</p></div>`;
          }
        }
      }
      if (!html) html = `<p>${esc(log.subject ?? "VELEURA notification")}</p>`;

      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: fromAddress,
          to: [log.recipient],
          subject: log.subject ?? "VELEURA notification",
          html,
        }),
      });

      if (resendRes.ok) {
        const payload = await resendRes.json().catch(() => ({}));
        await supabase.from("email_logs").update({
          status: "sent",
          sent_at: new Date().toISOString(),
          provider_message_id: payload?.id ?? null,
          error_message: null,
        }).eq("id", log.id);
        sent++;
      } else {
        const errText = await resendRes.text().catch(() => "Unknown provider error");
        const retries = (log.retry_count ?? 0) + 1;
        // failed permanently after MAX_RETRIES; otherwise back to pending
        // for the next flush (status_update guard: only claim from pending)
        await supabase.from("email_logs").update({
          status: retries >= MAX_RETRIES ? "failed" : "pending",
          retry_count: retries,
          error_message: errText.slice(0, 500),
        }).eq("id", log.id).eq("status", "sending");
        skipped++;
      }
    }

    return json({ sent, skipped });
  } catch (e) {
    return fail(e);
  }
});
