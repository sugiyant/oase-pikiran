/**
 * Membersihkan markdown menjadi teks polos untuk excerpt/kartu/meta description.
 *
 * Kenapa ada: kolom `description` tidak ada di skema D1 produksi, sehingga
 * halaman kategori/arsip/artikel memotong `content` mentah apa adanya dan
 * menampilkan `#`, `##`, `**`, dan sisa blok kode di kartu.
 */

/** Buang semua penanda markdown, sisakan prosa. */
export function stripMarkdown(input: unknown): string {
  let t = String(input ?? "");
  if (!t) return "";

  t = t.replace(/^\uFEFF/, "");
  // frontmatter YAML di awal isi
  t = t.replace(/^\s*---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
  // blok kode + pagar markdown yang bocor dari pipeline
  t = t.replace(/^\s*```[a-z]*\s*\n/i, "");
  t = t.replace(/```[\s\S]*?```/g, " ");
  t = t.replace(/```/g, " ");
  // inline code, gambar, tautan
  t = t.replace(/`([^`]*)`/g, "$1");
  t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  // heading, kutipan, daftar, tabel
  t = t.replace(/^\s{0,3}#{1,6}\s+/gm, "");
  t = t.replace(/^\s{0,3}#{1,6}\s*$/gm, " ");
  t = t.replace(/^\s{0,3}>\s?/gm, "");
  t = t.replace(/^\s{0,3}([-*+]|\d+[.)])\s+/gm, "");
  t = t.replace(/^\s*\|?[\s:|-]{3,}\|?\s*$/gm, " ");
  t = t.replace(/\|/g, " ");
  // penekanan
  t = t.replace(/[*_~]{1,3}([^*_~]+)[*_~]{1,3}/g, "$1");
  t = t.replace(/[*_~#]+/g, " ");
  // garis pemisah, spasi berlebih
  t = t.replace(/^\s*(-{3,}|\*{3,}|_{3,})\s*$/gm, " ");
  t = t.replace(/\s+/g, " ").trim();
  return t;
}

/**
 * Buang heading di awal dokumen (biasanya mengulang judul artikel atau subjudul
 * pembuka) — kartu sudah menampilkan judulnya sendiri.
 */
function dropLeadingHeading(input: string): string {
  let t = input;
  // berulang: `#` judul, `##`/`###` subjudul, lalu penulis kadang menaruh dua-tiga heading berurutan
  for (let i = 0; i < 4; i += 1) {
    const next = t.replace(/^\s*(?:#{1,6}\s+[^\n]*\n+)+/, "");
    if (next === t) break;
    t = next;
  }
  return t;
}

/**
 * Excerpt siap tampil: teks polos, dipotong di batas kalimat, maksimal `max` karakter.
 */
export function makeExcerpt(input: unknown, max = 160): string {
  const t = stripMarkdown(dropLeadingHeading(String(input ?? "")));
  if (!t) return "";
  if (t.length <= max) return t;

  const cut = t.slice(0, max);
  const stop = Math.max(
    cut.lastIndexOf(". "),
    cut.lastIndexOf("! "),
    cut.lastIndexOf("? "),
    cut.lastIndexOf(".” "),
  );
  const body = stop > max * 0.5 ? cut.slice(0, stop + 1) : cut.replace(/\s+\S*$/, "");
  return `${body.trim().replace(/[.,;:]$/, "")}…`;
}
