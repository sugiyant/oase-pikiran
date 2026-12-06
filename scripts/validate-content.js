import fs from "node:fs/promises";
import path from "node:path";
// Daftar kategori diambil dari SATU sumber kebenaran: src/content.config.ts
// (z.enum([...]) pada skema `category`). Jangan menulis ulang daftarnya di sini —
// daftar duplikat yang usang itulah penyebab CI merah saat kategori baru ditambah.
const configPath=path.join(process.cwd(),"src/content.config.ts");
const config=await fs.readFile(configPath,"utf8");
const enumMatch=config.match(/category:\s*z\.enum\(\[([^\]]+)\]\)/);
if(!enumMatch){console.error(`Gagal membaca daftar kategori dari ${configPath}`);process.exit(1)}
const allowed=enumMatch[1].split(",").map(s=>s.trim().replace(/^["']|["']$/g,"")).filter(Boolean);
if(!allowed.length){console.error("Daftar kategori kosong — periksa src/content.config.ts");process.exit(1)}
const dir=path.join(process.cwd(),"src/content/articles");
const files=(await fs.readdir(dir)).filter(f=>f.endsWith(".md"));
let bad=false;
for(const f of files){
 const s=await fs.readFile(path.join(dir,f),"utf8");
 for(const field of ["title:","description:","date:","category:","readingTime:","status:"])if(!s.includes(field)){console.error(`${f}: missing ${field}`);bad=true}
 const m=s.match(/category:\s*["']?([a-z]+)["']?/); if(m&&!allowed.includes(m[1])){console.error(`${f}: invalid category "${m[1]}"`);bad=true}
 if(s.includes("{{")||s.includes("}}")){console.error(`${f}: template residue`);bad=true}
}
if(bad)process.exit(1);
console.log(`Validated ${files.length} article files (${allowed.length} kategori).`);
