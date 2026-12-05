import { defineMiddleware } from 'astro:middleware';

/**
 * Peta 301 untuk slug lama:
 *  - 40 artikel duplikat bertanggal (2026-09-10-*) -> artikel kanonis tanpa tanggal
 *  - 11 slug bermasalah (bahasa asing / terpotong) -> slug Indonesia yang benar
 * Dicek paling awal supaya tautan lama dan hasil pencarian ikut pindah.
 */
const REDIRECTS: Record<string, string> = {
  "2026-09-10-ai-ethics-and-fitra": "ai-ethics-and-fitra",
  "2026-09-10-algorithmic-bias-and-human-moral-agency": "algorithmic-bias-and-human-moral-agency",
  "2026-09-10-algorithmic-echo-chambers": "algorithmic-echo-chambers",
  "2026-09-10-algorithms-of-truth": "algorithms-of-truth",
  "2026-09-10-decentralized-web-archiving-preserving-knowledge-against-bit-rot": "decentralized-web-archiving-preserving-knowledge-against-bit-rot",
  "2026-09-10-digital-minimalism-as-fitrah": "digital-minimalism-as-fitrah",
  "2026-09-10-house-of-wisdoms-legacy": "house-of-wisdoms-legacy",
  "2026-09-10-how-the-1925-locarno-treaty-briefly-cured-european-pessimism": "how-the-1925-locarno-treaty-briefly-cured-european-pessimism",
  "2026-09-10-how-the-house-of-wisdom-managed-information-overload": "how-the-house-of-wisdom-managed-information-overload",
  "2026-09-10-islamic-ethics-in-ai-alignment": "islamic-ethics-in-ai-alignment",
  "2026-09-10-islamic-golden-age-algorithmic-roots": "islamic-golden-age-algorithmic-roots",
  "2026-09-10-islamic-golden-age-innovation-models": "islamic-golden-age-innovation-models",
  "2026-09-10-islamic-golden-age-innovation": "islamic-golden-age-innovation",
  "2026-09-10-lessons-from-the-house-of-wisdom-collaborative-translation-movements": "lessons-from-the-house-of-wisdom-collaborative-translation-movements",
  "2026-09-10-neuroplasticity-and-dhikr": "neuroplasticity-and-dhikr",
  "2026-09-10-neuroplasticity-in-dhikr": "neuroplasticity-in-dhikr",
  "2026-09-10-neuroplasticity-in-prayer": "neuroplasticity-in-prayer",
  "2026-09-10-privacy-as-a-moral-imperative": "privacy-as-a-moral-imperative",
  "2026-09-10-stoic-epictetus-on-what-we-control": "stoic-epictetus-on-what-we-control",
  "2026-09-10-stoic-resilience-in-modern-crisis": "stoic-resilience-in-modern-crisis",
  "2026-09-10-stoic-resilience-in-modern-urbanism": "stoic-resilience-in-modern-urbanism",
  "2026-09-10-stoicism-vs-tawakkul": "stoicism-vs-tawakkul",
  "2026-09-10-stoicism-vs-zuhd": "stoicism-vs-zuhd",
  "2026-09-10-the-10th-century-data-revolution": "the-10th-century-data-revolution",
  "2026-09-10-the-byzantine-translation-movement": "the-byzantine-translation-movement",
  "2026-09-10-the-dawn-of-solid-state-batteries-in-grid-storage": "the-dawn-of-solid-state-batteries-in-grid-storage",
  "2026-09-10-the-epictetus-test-filtering-the-uncontrollable-feed": "the-epictetus-test-filtering-the-uncontrollable-feed",
  "2026-09-10-the-fall-of-the-abbasid-library": "the-fall-of-the-abbasid-library",
  "2026-09-10-the-golden-age-of-data-ethics": "the-golden-age-of-data-ethics",
  "2026-09-10-the-golden-age-trade-routes": "the-golden-age-trade-routes",
  "2026-09-10-the-house-of-wisdom-lessons-in-collaborative-epistemology": "the-house-of-wisdom-lessons-in-collaborative-epistemology",
  "2026-09-10-the-neurobiology-of-attention-restoration-in-urban-green-spaces": "the-neurobiology-of-attention-restoration-in-urban-green-spaces",
  "2026-09-10-the-neurobiology-of-deep-focus-in-a-high-distraction-era": "the-neurobiology-of-deep-focus-in-a-high-distraction-era",
  "2026-09-10-the-neurobiology-of-deep-silence": "the-neurobiology-of-deep-silence",
  "2026-09-10-the-neuroplasticity-of-focus-reclaiming-attention-in-2026": "the-neuroplasticity-of-focus-reclaiming-attention-in-2026",
  "2026-09-10-the-peace-of-westphalia-and-the-mechanics-of-modern-empathy": "the-peace-of-westphalia-and-the-mechanics-of-modern-empathy",
  "2026-09-10-the-rise-of-local-first-software": "the-rise-of-local-first-software",
  "2026-09-10-the-stoic-caliph": "the-stoic-caliph",
  "2026-09-10-urban-silence-a-2026-mandate": "urban-silence-a-2026-mandate",
  "2026-09-10-urban-solitude-and-mental-health": "urban-solitude-and-mental-health",
  "kien-truc-su-tinh-lang": "arsitektur-ketenangan-mengapa-jeda-bagian-dari-desain-pikiran",
  "kraljevina-svedska-uvela-cetverodnevni-radni-tjedan": "eksperimen-jam-kerja-pendek-pelajaran-dari-swedia",
  "kraljevina-tajland-usvaja-prvu-zakonodavnu-zastitu-autohtonih-biljaka": "perlindungan-flora-lokal-warisan-ekologis-dan-ketahanan-hayati",
  "the-architecture-of-trust-why-horizontal-networks-outlast-vertical-institutions-in-global-": "arsitektur-kepercayaan-jaringan-horizontal-lebih-bertahan-daripada-institusi-vertikal",
  "ke-thua-phan-mem-nhu-di-san-van-hoa-ao-uc-ma-nguon-va-he-sinh-thai-tram-nam": "warisan-perangkat-lunak-sebagai-warisan-budaya-etika-kode-dan-ekosistem",
  "cross-cultural-resilience-how-global-frameworks-of-rest-and-community-are-reshaping-urban-": "ketahanan-lintas-budaya-istirahat-komunitas-dan-kesehatan-mental-perkotaan",
  "pelajaran-dari-era-korespondensi-lambat-mengapa-budaya-surat-abad-ke-19-bisa-menyembuhkan-": "pelajaran-dari-era-korespondensi-lambat-menyembuhkan-rentang-perhatian-modern",
  "seni-menjaga-kejelasan-pikiran-di-era-kekacauan-pelajaran-dari-tradisi-karantina-kognitif-": "seni-menjaga-kejelasan-pikiran-pelajaran-dari-tradisi-karantina-kognitif-bayt-al-hikmah",
  "seni-menutrisi-jiwa-dengan-micro-awe-menemukan-keajaiban-kecil-untuk-memulihkan-otak-yang-": "seni-menutrisi-jiwa-dengan-micro-awe-memulihkan-otak-yang-lelah",
  "mengurai-paradox-wu-wei-cara-filsafat-taoisme-menyembuhkan-kelelahan-mental-akibat-hustle-": "mengurai-paradoks-wu-wei-filsafat-taoisme-dan-kelelahan-mental",
  "menyembuhkan-fatigue-spiritual-melalui-tauhid-memahami-sifat-al-latif-dan-al-jabbar-dalam-": "menyembuhkan-fatigue-spiritual-melalui-tauhid-al-latif-dan-al-jabbar"
};

const slugFromPath = (path: string) =>
  path.startsWith('/articles/') ? path.slice('/articles/'.length).replace(/\/+$/, '') : '';

export const onRequest = defineMiddleware(async (context, next) => {
  const path = context.url.pathname;

  // Slug lama -> 301 permanen
  const slugLama = slugFromPath(path);
  if (slugLama && REDIRECTS[slugLama]) {
    return new Response(null, {
      status: 301,
      headers: {
        Location: `/articles/${REDIRECTS[slugLama]}/`,
        'Cache-Control': 'public, max-age=86400',
      },
    });
  }
  const isArticle = path.startsWith('/articles/');
  const isCacheable = ['/', '/explore/', '/archive/'].includes(path) || isArticle;

  if (!isCacheable || context.request.method !== 'GET') {
    return next();
  }

  const runtime = (context.locals as any).runtime;
  if (!runtime) {
    const res = await next();
    res.headers.set('X-Debug-Cache', 'No runtime');
    return res;
  }

  const cache = (globalThis as any).caches?.default;
  if (!cache) {
    const res = await next();
    res.headers.set('X-Debug-Cache', 'No cache object');
    return res;
  }

  const cacheKey = context.url.toString();

  try {
    const cached = await cache.match(cacheKey);
    if (cached) {
      const hit = new Response(cached.body, cached);
      hit.headers.set('X-Cache', 'HIT');
      return hit;
    }

    const response = await next();
    const ct = response.headers.get('Content-Type') || '';
    
    if (response.status === 200 && ct.includes('text/html')) {
      const clone = response.clone();
      // Set cache headers to make sure Cloudflare allows saving it
      clone.headers.set('Cache-Control', 'public, s-maxage=600');
      
      const ctx = runtime.ctx;
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(cache.put(cacheKey, clone));
      } else {
        await cache.put(cacheKey, clone);
      }
      
      const out = new Response(response.body, response);
      out.headers.set('X-Cache', 'MISS');
      return out;
    }

    return response;
  } catch (err: any) {
    const res = await next();
    res.headers.set('X-Debug-Cache-Error', err.message || String(err));
    return res;
  }
});
