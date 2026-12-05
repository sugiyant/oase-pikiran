export const prerender = false;

import type { APIRoute } from "astro";

/**
 * Panel admin Oase Pikiran — API CRUD artikel (D1).
 *
 * Aturan keamanan (fail closed):
 * 1. Token HANYA dibaca dari Cloudflare secret `ADMIN_API_TOKEN`.
 *    Tidak ada fallback ke `BASIC_AUTH_PASS` dan tidak ada nilai default di kode
 *    maupun di wrangler.toml. Kalau secret belum dipasang → 500, semua ditolak.
 * 2. Token lemah (mis. "admin", < 16 karakter) ditolak → 500.
 * 3. Klien mengirim SHA-256(token) sebagai Bearer; perbandingan constant-time.
 * 4. Parameter divalidasi: `publish`/`delete` wajib slug non-kosong agar tidak
 *    ada query destruktif tanpa sasaran.
 */

const WEAK_TOKENS = new Set([
  "admin",
  "bypassed",
  "password",
  "pass",
  "secret",
  "123456",
  "12345678",
  "test",
  "oase",
  "oasepikiran",
  "oase-pikiran",
]);

const MIN_TOKEN_LENGTH = 16;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export const POST: APIRoute = async (context) => {
  const env = (context.locals as any)?.runtime?.env as Record<string, string> | undefined;

  const secret = env?.ADMIN_API_TOKEN;
  if (!isNonEmptyString(secret)) {
    return json({ error: "Unauthorized: ADMIN_API_TOKEN belum dipasang" }, 500);
  }
  if (secret.trim().length < MIN_TOKEN_LENGTH || WEAK_TOKENS.has(secret.trim().toLowerCase())) {
    return json({ error: "Unauthorized: ADMIN_API_TOKEN terlalu lemah, ganti secret" }, 500);
  }

  const expected = await sha256Hex(secret);
  const authHeader = context.request.headers.get("Authorization") ?? "";
  const presented = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";

  if (!constantTimeEqual(presented, expected)) {
    return json({ error: "Unauthorized" }, 401);
  }

  const db = env?.DB as any;
  if (!db) return json({ error: "DB not bound" }, 500);

  let body: any;
  try {
    body = await context.request.json();
  } catch {
    return json({ error: "Body harus JSON" }, 400);
  }

  const action = body?.action;

  try {
    if (action === "create") {
      const { title, category, content } = body;
      if (!isNonEmptyString(title) || !isNonEmptyString(category) || !isNonEmptyString(content)) {
        return json({ error: "title, category, content wajib diisi" }, 400);
      }
      if (content.length > 200_000) {
        return json({ error: "content terlalu panjang (maks 200.000 karakter)" }, 413);
      }

      const slug = title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "");
      if (!slug) return json({ error: "judul tidak menghasilkan slug valid" }, 400);

      const now = new Date().toISOString();
      await db
        .prepare(
          "INSERT INTO articles (slug, title, category, content, status, impact_score, created_at, published_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(slug, title, category, content, "published", 9, now, now)
        .run();
      return json({ success: true, slug });
    }

    if (action === "publish") {
      const { slug } = body;
      if (!isNonEmptyString(slug)) return json({ error: "slug wajib diisi" }, 400);

      const now = new Date().toISOString();
      const result = await db
        .prepare("UPDATE articles SET status = 'published', published_at = ? WHERE slug = ?")
        .bind(now, slug)
        .run();
      return json({ success: true, changes: result?.meta?.changes ?? null });
    }

    if (action === "delete") {
      const { slug } = body;
      if (!isNonEmptyString(slug)) return json({ error: "slug wajib diisi" }, 400);

      const result = await db.prepare("DELETE FROM articles WHERE slug = ?").bind(slug).run();
      return json({ success: true, changes: result?.meta?.changes ?? null });
    }

    return json({ error: "Invalid action" }, 400);
  } catch (error: any) {
    return json({ error: error?.message ?? "Internal error" }, 500);
  }
};
