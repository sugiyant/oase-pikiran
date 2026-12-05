export const prerender = false;

import type { APIRoute } from "astro";

/**
 * Daftar artikel untuk konsumen ringan (beranda, jelajah, pencarian, tersimpan).
 *
 * SEBELUMNYA endpoint ini `SELECT *` tanpa batas: 812 artikel dengan `content`
 * penuh = 6,3 MB / ±9 detik tiap permintaan, dan service worker menyimpannya utuh.
 * Sekarang:
 *   - default: tanpa `content`, hanya metadata + `excerpt` (±180 karakter)
 *   - `?limit=` maksimum 1000, default 50, ada `?offset=`
 *   - `?q=`: pencarian di server (judul, isi, kategori) — bukan unduh semua lalu filter
 *   - `?slugs=a,b,c`: hanya artikel tertentu (halaman Tersimpan), maks 200
 *   - `?category=`: filter kategori
 *   - `?full=1`: ikutkan `content` penuh (dipakai panel admin yang sudah di balik Cloudflare Access)
 *
 * Bentuk respons tetap array datar supaya konsumen lama tidak rusak.
 */

const SLIM_COLUMNS =
  "slug, title, category, status, created_at, published_at, views, impact_score, " +
  // Potongan isi hanya untuk membuat `excerpt`. Tanpa ini deskripsi kosong karena
  // D1 live tidak punya kolom `description`.
  "substr(content, 1, 400) AS content_snippet";

const MAX_LIMIT = 1000;
const DEFAULT_LIMIT = 50;

const stripMarkdown = (text: string) =>
  text
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~|]/g, " ")
    .replace(/^\s*[-+]\s+/gm, " ")
    .replace(/\s+/g, " ")
    .trim();

const json = (body: unknown, status: number, cache: string) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cache,
    },
  });

export const GET: APIRoute = async (context) => {
  const db = (context.locals as any)?.runtime?.env?.DB;
  if (!db) return json({ error: "DB not bound" }, 500, "no-store");

  const params = context.url.searchParams;
  const q = (params.get("q") || "").trim();
  const slugsParam = (params.get("slugs") || "").trim();
  const category = (params.get("category") || "").trim().toLowerCase();
  const full = params.get("full") === "1";

  const rawLimit = Number.parseInt(params.get("limit") || "", 10);
  const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, MAX_LIMIT) : DEFAULT_LIMIT;
  const rawOffset = Number.parseInt(params.get("offset") || "", 10);
  const offset = Number.isFinite(rawOffset) && rawOffset > 0 ? rawOffset : 0;

  // Jalur "seluruh isi arsip" (6,3 MB, belasan detik) sengaja dibatasi: konsumen
  // meminta isi per-artikel lewat ?slugs=. Tanpa slugs, full=1 hanya untuk batch kecil.
  if (full && !slugsParam && limit > 200) {
    return json({ error: "full=1 tanpa slugs dibatasi limit<=200" }, 400, "no-store");
  }

  const where: string[] = [];
  const binds: unknown[] = [];

  if (slugsParam) {
    const slugs = slugsParam
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[a-z0-9][a-z0-9-]{0,89}$/.test(s))
      .slice(0, 200);
    if (slugs.length === 0) return json([], 200, "public, max-age=60");
    where.push(`slug IN (${slugs.map(() => "?").join(",")})`);
    binds.push(...slugs);
  }

  if (category) {
    where.push("lower(category) = ?");
    binds.push(category);
  }

  if (q) {
    // LIKE aman: % dan _ di istilah pengguna di-escape supaya tidak jadi wildcard.
    // Catatan: JANGAN pakai `?1` di sini — placeholder bernomor akan bertabrakan
    // dengan `?` biasa dari klausa lain (slugs/kategori) dan mengikat nilai salah.
    const needle = `%${q.toLowerCase().replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push(
      "(lower(title) LIKE ? ESCAPE '\\' OR lower(content) LIKE ? ESCAPE '\\' OR lower(category) LIKE ? ESCAPE '\\')"
    );
    binds.push(needle, needle, needle);
  }

  const sql =
    `SELECT ${full ? "*" : SLIM_COLUMNS} FROM articles` +
    (where.length ? ` WHERE ${where.join(" AND ")}` : "") +
    ` ORDER BY COALESCE(published_at, created_at) DESC LIMIT ? OFFSET ?`;

  try {
    const { results } = await db.prepare(sql).bind(...binds, limit, offset).all();
    const rows: any[] = results ?? [];

    const payload = rows.map((row) => {
      const description = (row.description || "").trim();
      const excerpt = description || stripMarkdown(String(row.content_snippet || row.content || "")).slice(0, 180);
      const item: Record<string, unknown> = {
        slug: row.slug,
        title: row.title,
        category: row.category,
        status: row.status,
        created_at: row.created_at,
        published_at: row.published_at,
        views: row.views ?? 0,
        impact_score: row.impact_score ?? null,
        description,
        excerpt,
      };
      if (full) item.content = row.content ?? "";
      return item;
    });

    const cache = q || slugsParam ? "public, max-age=60" : "public, max-age=300";
    return json(payload, 200, cache);
  } catch (error: any) {
    console.error("get-articles gagal:", error?.message ?? error);
    return json({ error: error?.message ?? "Gagal mengambil artikel" }, 500, "no-store");
  }
};
