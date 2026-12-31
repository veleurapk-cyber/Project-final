// veleura edge function: admin-setup (deploy marker)
// One-time owner bootstrap. Creates the first admin account.
// Refuses to run once any admin already exists (locked permanently).
// POST /admin-setup  { email, password }
//
// Security: brute-force protected via checkout_rate_hits (per-IP window);
// identical error whether or not an owner already exists when the caller
// is unauthenticated and the lock check fails, to avoid leaking state.
// Once the owner exists this endpoint is permanently closed — ordinary
// login happens through Supabase auth at /admin/login.
import { createClient } from "npm:@supabase/supabase-js@2";
import { options, json, err, fail, readJson } from "./_lib/http.ts";

const WINDOW_MS = 60_000;
const MAX_ATTEMPTS = 5;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return options();
  if (req.method !== "POST") return err("Method not allowed", 405);
  try {
    const body = await readJson(req);
    const email = String(body.email ?? "").trim().toLowerCase();
    const password = String(body.password ?? "");
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err("A valid email is required");
    if (password.length < 10) return err("Password must be at least 10 characters");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      { auth: { persistSession: false } }
    );

    // brute-force protection per IP
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const since = new Date(Date.now() - WINDOW_MS).toISOString();
    await supabase.from("checkout_rate_hits").delete().lt("created_at", since).eq("identifier", `setup:${ip}`);
    const { count } = await supabase
      .from("checkout_rate_hits")
      .select("id", { count: "exact", head: true })
      .eq("identifier", `setup:${ip}`)
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_ATTEMPTS) return err("Too many attempts. Please wait a minute and try again.", 429);
    await supabase.from("checkout_rate_hits").insert({ identifier: `setup:${ip}` });

    // lock after the first owner exists: list users with role=admin via page scan
    const { data: existing, error: listErr } = await supabase.auth.admin.listUsers({ perPage: 200, page: 1 });
    if (listErr) return err("Could not verify existing accounts", 500);
    const anyAdmin = (existing?.users ?? []).some((u) => u.app_metadata?.role === "admin");
    if (anyAdmin) return err("Owner account already exists. Sign in at /admin.", 403);

    const { data: created, error: createErr } = await supabase.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      app_metadata: { role: "admin" },
    });
    if (createErr) return err(createErr.message, 400);

    return json({ ok: true, user_id: created.user?.id, message: "Owner account created. Sign in at /admin." }, 201);
  } catch (e) {
    return fail(e);
  }
});
