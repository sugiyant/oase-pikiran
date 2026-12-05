export const prerender = false;

import type { APIRoute } from "astro";

/**
 * Sitemap artikel + halaman kategori, dibaca langsung dari D1.
 *
 * Sitemap bawaan @astrojs/sitemap hanya mendaftar rute statis (7 URL) karena
 * artikel dan kategori baru diketahui saat request. Endpoint ini melengkapinya,
 * jadi robots.txt menunjuk dua sitemap: sitemap-index.xml (statis) dan
 * sitemap-articles.xml (dinamis).
 */
export const GET: APIRoute = async (context) => {
  const site = (context.site ?? new URL(context.url.origin)).toString().replace(/\/$/, "");
  const db = (context.locals as any)?.runtime?.env?.DB;

  if (!db) {
    return new Response("Sitemap sementara tidak tersedia (DB tidak terikat).", {
      status: 503,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const esc = (s: string) =>
    s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

  const iso = (value: unknown) => {
    if (!value) return null;
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  };

  let rows: { slug: string; published_at: string | null }[] = [];
  let categories: { category: string; updated: string | null; total: number }[] = [];

  try {
    const articles = await db
      .prepare(
        "SELECT slug, published_at FROM articles WHERE status = 'published' AND slug IS NOT NULL ORDER BY published_at DESC"
      )
      .all();
    rows = articles.results ?? [];

    const cats = await db
      .prepare(
        "SELECT lower(category) AS category, MAX(published_at) AS updated, COUNT(*) AS total FROM articles WHERE status = 'published' AND category IS NOT NULL GROUP BY lower(category) ORDER BY total DESC"
      )
      .all();
    categories = cats.results ?? [];
  } catch (e) {
    // Jangan kirim sitemap separuh jadi: mesin pencari bisa menganggap artikel hilang.
    const msg = e instanceof Error ? e.message : String(e);
    console.error("Sitemap gagal membaca D1:", msg);
    return new Response("Sitemap gagal dibuat.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  const urls: string[] = [];
  for (const row of rows) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(row.slug)) continue;
    const lastmod = iso(row.published_at);
    urls.push(
      `  <url><loc>${esc(`${site}/articles/${row.slug}/`)}</loc>` +
        (lastmod ? `<lastmod>${lastmod}</lastmod>` : "") +
        `<changefreq>monthly</changefreq><priority>0.8</priority></url>`
    );
  }
  for (const cat of categories) {
    if (!cat.category) continue;
    // Kategori dengan garis miring (data lama) tidak punya rute yang sah.
    if (!/^[a-z0-9][a-z0-9-]*$/.test(cat.category)) continue;
    const lastmod = iso(cat.updated);
    urls.push(
      `  <url><loc>${esc(`${site}/category/${cat.category}/`)}</loc>` +
        (lastmod ? `<lastmod>${lastmod}</lastmod>` : "") +
        `<changefreq>weekly</changefreq><priority>0.6</priority></url>`
    );
  }

  const xml =
    `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    urls.join("\n") +
    `\n</urlset>\n`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
