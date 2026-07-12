// Generates static SEO pages into landing/ from the Supabase venue DB.
//   node scripts/generate-seo-pages.mjs   (or: npm run seo:pages)
// Output:
//   landing/restaurants/index.html          — directory hub
//   landing/restaurants/<slug>/index.html   — one page per venue (menu >= MIN_MENU_ITEMS)
//   landing/sitemap.xml                     — regenerated with every page
// Re-run whenever venue/menu data changes, then deploy the landing project.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = path.join(ROOT, "landing", "restaurants");
const SITE = "https://weoutside.co.zw";
const APP_URL = "https://app.weoutside.co.zw/onboarding";
const MIN_MENU_ITEMS = 5;
// Menu SAMPLE only — the full menu (esp. as JSON-LD) is the exact dataset a
// competitor would lift, so the public page shows a taste and the app has the
// rest. Round-robin across sections so the sample spans starters/mains/drinks.
const MENU_SAMPLE_SIZE = 10;
// ponytail: junk gate is a small denylist; revisit if the ETL keeps importing non-venues
const EXCLUDED_CATEGORIES = new Set(["Beauty salon", "Picnic ground"]);

// ── env ──────────────────────────────────────────────────────────────────────
const env = Object.fromEntries(
  fs
    .readFileSync(path.join(ROOT, ".env"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);
const SUPABASE_URL = env.EXPO_PUBLIC_SUPABASE_URL;
// Service role, NOT anon: since 20260720000000 the venue tables/views are not
// readable by anon — the anon key would "succeed" with empty arrays and this
// script would generate zero pages. Same key convention as generate-embeddings.
const SUPABASE_KEY = env.SUPABASE_SERVICE_ROLE_KEY;
if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error("Missing EXPO_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY in .env");
  process.exit(1);
}

// ── data fetch (paginated — PostgREST caps rows per request) ────────────────
async function fetchAll(pathAndQuery) {
  const rows = [];
  const page = 1000;
  for (let from = 0; ; from += page) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${pathAndQuery}`, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
        Range: `${from}-${from + page - 1}`,
      },
    });
    if (!res.ok) throw new Error(`${pathAndQuery} → HTTP ${res.status}`);
    const batch = await res.json();
    rows.push(...batch);
    if (batch.length < page) return rows;
  }
}

// ── helpers ──────────────────────────────────────────────────────────────────
const esc = (s) =>
  String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const money = (v) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? `$${n.toFixed(2).replace(/\.00$/, "")}` : null;
};

// "Chinese restaurant" → "Chinese" for servesCuisine; null when category isn't cuisine-shaped
const CUISINE_FROM_CATEGORY = {
  "Chinese restaurant": "Chinese",
  "Chinese takeaway": "Chinese",
  "Thai restaurant": "Thai",
  "Sushi restaurant": "Japanese",
  "Indian restaurant": "Indian",
  "Italian restaurant": "Italian",
  "Mexican restaurant": "Mexican",
  "Tex-Mex restaurant": "Tex-Mex",
  "Portuguese restaurant": "Portuguese",
  "Greek restaurant": "Greek",
  "Turkish restaurant": "Turkish",
  "African restaurant": "African",
  "Seafood restaurant": "Seafood",
  "Barbecue restaurant": "Barbecue",
  "Bar & grill": "Barbecue",
  "Tapas bar": "Spanish",
};

const categoryLabel = (c) => (!c || c === "?" ? "Restaurant" : c);

// deterministic per-venue pick so re-runs don't churn every file
const hash = (s) => [...s].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 0);

function intro(v, topItems) {
  const cat = categoryLabel(v.category).toLowerCase();
  const openers = [
    `${v.name} is a ${cat} in Harare.`,
    `A Harare ${cat}, ${v.name} is one of the city's spots worth knowing.`,
    `${v.name} — a ${cat} on the Harare scene.`,
  ];
  const parts = [v.description ? v.description.trim() : openers[hash(v.slug) % openers.length]];
  const cost = money(v.cost_per_person);
  if (cost) parts.push(`Expect to spend around ${cost} per person.`);
  if (v.vibes?.length) parts.push(`The vibe: ${v.vibes.slice(0, 4).join(", ")}.`);
  if (topItems.length)
    parts.push(
      `The menu runs to ${v.menu_item_count} items, including ${topItems
        .slice(0, 3)
        .map((i) => i.name)
        .join(", ")}.`
    );
  return parts.join(" ");
}

function metaDescription(v) {
  const cost = money(v.cost_per_person);
  let d = `${v.name} in Harare — ${categoryLabel(v.category)}. Menu highlights with prices${
    cost ? `, around ${cost} per person` : ""
  }. Plan your night out with We Outside.`;
  if (d.length > 158) d = d.slice(0, 155).replace(/\s+\S*$/, "") + "…";
  return d;
}

// ── shared page chrome ───────────────────────────────────────────────────────
const CSS = `
*{margin:0;padding:0;box-sizing:border-box}
:root{--cream:#F4F1EA;--surface:#FBFAF5;--ink:#2E2A24;--ink2:#6A6258;--border:#E4DAC8;--terra:#C96E3F;--terra-deep:#b4541f}
body{background:var(--cream);color:var(--ink);font-family:'Inter',system-ui,sans-serif;line-height:1.6;-webkit-font-smoothing:antialiased}
.serif{font-family:'Fraunces',Georgia,serif}
a{color:inherit;text-decoration:none}
.wrap{max-width:880px;margin:0 auto;padding:0 20px}
nav.top{border-bottom:1px solid var(--border);background:var(--surface)}
nav.top .wrap{display:flex;align-items:center;justify-content:space-between;padding:14px 20px}
nav.top .brand{font-weight:700;letter-spacing:.5px;display:flex;align-items:center;gap:9px}
nav.top img{width:26px;height:26px;display:block}
.btn{display:inline-block;background:var(--terra);color:#fff;padding:11px 22px;border-radius:999px;font-weight:600;font-size:15px}
.btn:hover{background:var(--terra-deep)}
.crumbs{font-size:13px;color:var(--ink2);padding:22px 0 0}
.crumbs a{text-decoration:underline;text-underline-offset:3px}
header.venue{padding:18px 0 8px}
h1{font-family:'Fraunces',Georgia,serif;font-size:clamp(30px,5vw,44px);line-height:1.15;font-weight:600}
.eyebrow{font-size:12px;letter-spacing:2px;text-transform:uppercase;font-weight:700;color:var(--terra);margin-bottom:8px}
.facts{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.chip{border:1px solid var(--border);background:var(--surface);border-radius:999px;padding:5px 13px;font-size:13px;color:var(--ink2)}
.intro{max-width:640px;color:var(--ink2);margin:6px 0 22px}
.photo{width:100%;max-height:420px;object-fit:cover;border-radius:14px;border:1px solid var(--border);margin:8px 0 26px}
h2{font-family:'Fraunces',Georgia,serif;font-size:24px;font-weight:600;margin:34px 0 12px;padding-bottom:8px;border-bottom:1px solid var(--border)}
ul.menu{list-style:none}
ul.menu li{display:flex;justify-content:space-between;gap:16px;padding:9px 0;border-bottom:1px dashed var(--border);font-size:15px}
ul.menu .nm b{font-weight:600}
ul.menu .nm small{display:block;color:var(--ink2);font-size:13px}
ul.menu .pr{white-space:nowrap;font-weight:600;color:var(--terra-deep)}
.cta{background:var(--surface);border:1px solid var(--border);border-radius:16px;padding:28px;margin:40px 0;text-align:center}
.cta p{color:var(--ink2);margin:6px 0 16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin:14px 0}
.card{border:1px solid var(--border);background:var(--surface);border-radius:12px;padding:16px}
.card b{font-family:'Fraunces',Georgia,serif;font-weight:600;font-size:17px}
.card span{display:block;color:var(--ink2);font-size:13px;margin-top:3px}
footer{border-top:1px solid var(--border);margin-top:56px;padding:28px 0 40px;font-size:14px;color:var(--ink2)}
footer .wrap{display:flex;flex-wrap:wrap;gap:18px;justify-content:space-between}
footer a{text-decoration:underline;text-underline-offset:3px}
.maplink{font-size:14px;color:var(--terra-deep);text-decoration:underline;text-underline-offset:3px}
`;

function pageShell({ title, description, canonical, ogImage, jsonLd, body }) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}" />
<link rel="canonical" href="${canonical}" />
<meta name="theme-color" content="#F4F1EA" />
<link rel="icon" type="image/png" href="/media/favicon-48.png" />
<meta property="og:title" content="${esc(title)}" />
<meta property="og:description" content="${esc(description)}" />
<meta property="og:type" content="website" />
<meta property="og:url" content="${canonical}" />
<meta property="og:site_name" content="We Outside" />
<meta property="og:image" content="${ogImage}" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:image" content="${ogImage}" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,400;9..144,600&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet" />
<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>
<style>${CSS}</style>
</head>
<body>
<nav class="top"><div class="wrap">
  <a class="brand" href="/"><img src="/media/logo.png" alt="" width="26" height="26" /> We Outside</a>
  <a class="btn" href="${APP_URL}">Open the app</a>
</div></nav>
${body}
<footer><div class="wrap">
  <span>© ${new Date().getFullYear()} We Outside — Harare, Zimbabwe</span>
  <span>
    <a href="/">Home</a> · <a href="/restaurants">All restaurants</a> ·
    <a href="${APP_URL}">Open the app</a> ·
    <a href="https://app.weoutside.co.zw/legal/privacy">Privacy</a> ·
    <a href="https://app.weoutside.co.zw/legal/terms">Terms</a>
  </span>
</div></footer>
</body>
</html>`;
}

const breadcrumbLd = (items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, url], i) => ({
    "@type": "ListItem",
    position: i + 1,
    name,
    ...(url ? { item: url } : {}),
  })),
});

// ── venue page ───────────────────────────────────────────────────────────────
function venuePage(v, sections, related) {
  const canonical = `${SITE}/restaurants/${v.slug}`;
  const cost = money(v.cost_per_person);
  const cuisine = CUISINE_FROM_CATEGORY[v.category];

  // Round-robin sample: one item per section per pass until MENU_SAMPLE_SIZE,
  // so the taste spans the whole menu, not just the first section. Everything
  // below (HTML *and* JSON-LD) renders the sample only.
  const totalItems = sections.reduce((n, s) => n + s.items.length, 0);
  const sampled = sections.map((s) => ({ name: s.name, items: [] }));
  let picked = 0;
  for (let round = 0; picked < MENU_SAMPLE_SIZE; round++) {
    const before = picked;
    for (let si = 0; si < sections.length && picked < MENU_SAMPLE_SIZE; si++) {
      const item = sections[si].items[round];
      if (item) {
        sampled[si].items.push(item);
        picked++;
      }
    }
    if (picked === before) break; // all sections exhausted
  }
  sections = sampled.filter((s) => s.items.length > 0);
  const topItems = sections.flatMap((s) => s.items).filter((i) => i.name);

  const restaurantLd = {
    "@type": "Restaurant",
    name: v.name,
    url: canonical,
    ...(v.image ? { image: v.image } : {}),
    address: { "@type": "PostalAddress", addressLocality: "Harare", addressCountry: "ZW" },
    ...(v.latitude && v.longitude
      ? { geo: { "@type": "GeoCoordinates", latitude: v.latitude, longitude: v.longitude } }
      : {}),
    ...(v.price_level ? { priceRange: v.price_level } : {}),
    ...(cuisine ? { servesCuisine: cuisine } : {}),
    ...(v.rating && v.review_count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: v.rating,
            reviewCount: v.review_count,
          },
        }
      : {}),
    hasMenu: {
      "@type": "Menu",
      hasMenuSection: sections.map((s) => ({
        "@type": "MenuSection",
        name: s.name,
        hasMenuItem: s.items.map((i) => ({
          "@type": "MenuItem",
          name: i.name,
          ...(i.description ? { description: i.description } : {}),
          ...(money(i.price)
            ? { offers: { "@type": "Offer", price: Number(i.price).toFixed(2), priceCurrency: "USD" } }
            : {}),
        })),
      })),
    },
  };

  const menuHtml = sections
    .map(
      (s) => `<section>
<h2 class="serif">${esc(s.name)}</h2>
<ul class="menu">
${s.items
  .map(
    (i) => `<li><span class="nm"><b>${esc(i.name)}</b>${
      i.description ? `<small>${esc(i.description)}</small>` : ""
    }</span>${money(i.price) ? `<span class="pr">${money(i.price)}</span>` : ""}</li>`
  )
  .join("\n")}
</ul>
</section>`
    )
    .join("\n");

  const body = `
<main class="wrap">
  <div class="crumbs"><a href="/">Home</a> / <a href="/restaurants">Restaurants in Harare</a> / ${esc(v.name)}</div>
  <header class="venue">
    <p class="eyebrow">${esc(categoryLabel(v.category))} · Harare</p>
    <h1>${esc(v.name)}</h1>
    <div class="facts">
      ${v.price_level ? `<span class="chip">${esc(v.price_level)}</span>` : ""}
      ${cost ? `<span class="chip">~${cost} / person</span>` : ""}
      ${(v.vibes ?? [])
        .slice(0, 5)
        .map((t) => `<span class="chip">${esc(t)}</span>`)
        .join("")}
    </div>
    <p class="intro">${esc(intro(v, topItems))}</p>
    ${
      v.latitude && v.longitude
        ? `<a class="maplink" href="https://www.google.com/maps/search/?api=1&query=${v.latitude},${v.longitude}" rel="noopener noreferrer" target="_blank">View on Google Maps ↗</a>`
        : ""
    }
  </header>
  ${v.image ? `<img class="photo" src="${esc(v.image)}" alt="${esc(v.name)}, ${esc(categoryLabel(v.category).toLowerCase())} in Harare" loading="lazy" />` : ""}
  ${menuHtml}
  ${
    totalItems > picked
      ? `<p class="intro" style="margin-top:18px">Menu highlights — ${picked} of ${totalItems} items. <a href="${APP_URL}" style="text-decoration:underline;text-underline-offset:3px;color:var(--terra-deep)">See the full menu in the app →</a></p>`
      : ""
  }
  <div class="cta">
    <h2 class="serif" style="border:none;margin-top:0">Planning a night out?</h2>
    <p>Set your budget and vibe — We Outside matches you to Harare's best spots and plans the whole evening. Free every day.</p>
    <a class="btn" href="${APP_URL}">Plan a night at ${esc(v.name)}</a>
  </div>
  ${
    related.length
      ? `<h2 class="serif">More ${esc(categoryLabel(v.category).toLowerCase())}s in Harare</h2>
<div class="grid">
${related
  .map(
    (r) => `<a class="card" href="/restaurants/${r.slug}"><b>${esc(r.name)}</b><span>${esc(
      categoryLabel(r.category)
    )}${money(r.cost_per_person) ? ` · ~${money(r.cost_per_person)}/person` : ""}</span></a>`
  )
  .join("\n")}
</div>`
      : ""
  }
</main>`;

  return pageShell({
    title: `${v.name} — Menu & Prices | We Outside`,
    description: metaDescription(v),
    canonical,
    ogImage: v.image || `${SITE}/og.jpg`,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        restaurantLd,
        breadcrumbLd([
          ["Home", SITE + "/"],
          ["Restaurants in Harare", SITE + "/restaurants"],
          [v.name],
        ]),
      ],
    },
    body,
  });
}

// ── hub page ─────────────────────────────────────────────────────────────────
function hubPage(venues) {
  const byCat = new Map();
  for (const v of venues) {
    const c = categoryLabel(v.category);
    if (!byCat.has(c)) byCat.set(c, []);
    byCat.get(c).push(v);
  }
  const cats = [...byCat.entries()].sort((a, b) => b[1].length - a[1].length);

  const body = `
<main class="wrap">
  <div class="crumbs"><a href="/">Home</a> / Restaurants in Harare</div>
  <header class="venue">
    <p class="eyebrow">The directory · Harare</p>
    <h1>Restaurants, Cafés &amp; Bars in Harare</h1>
    <p class="intro">${venues.length} spots with real menus and prices — from sadza to sushi.
    Browse by category, or let We Outside plan the whole night around your budget and vibe.</p>
  </header>
  ${cats
    .map(
      ([cat, vs]) => `<h2 class="serif">${esc(cat)}${vs.length > 1 ? `s` : ""} <span style="font-family:Inter;font-size:14px;color:var(--ink2)">· ${vs.length}</span></h2>
<div class="grid">
${vs
  .sort((a, b) => a.name.localeCompare(b.name))
  .map(
    (v) => `<a class="card" href="/restaurants/${v.slug}"><b>${esc(v.name)}</b><span>${
      v.menu_item_count
    } menu items${money(v.cost_per_person) ? ` · ~${money(v.cost_per_person)}/person` : ""}</span></a>`
  )
  .join("\n")}
</div>`
    )
    .join("\n")}
  <div class="cta">
    <h2 class="serif" style="border:none;margin-top:0">Don't scroll — just say the vibe.</h2>
    <p>Budget + vibe in, full evening plan out. Free every day.</p>
    <a class="btn" href="${APP_URL}">Open the app</a>
  </div>
</main>`;

  return pageShell({
    title: "Harare Restaurants, Cafés & Bars — Menus & Prices | We Outside",
    description: `Browse ${venues.length} Harare restaurants, cafés and bars with real menus and prices. Filter by budget and vibe, then let We Outside plan your whole night. Free.`,
    canonical: `${SITE}/restaurants`,
    ogImage: `${SITE}/og.jpg`,
    jsonLd: {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "ItemList",
          name: "Restaurants in Harare",
          numberOfItems: venues.length,
          itemListElement: venues.slice(0, 50).map((v, i) => ({
            "@type": "ListItem",
            position: i + 1,
            url: `${SITE}/restaurants/${v.slug}`,
          })),
        },
        breadcrumbLd([
          ["Home", SITE + "/"],
          ["Restaurants in Harare"],
        ]),
      ],
    },
    body,
  });
}

// ── sitemap ──────────────────────────────────────────────────────────────────
function sitemap(venues) {
  const urls = [
    { loc: `${SITE}/`, lastmod: null },
    { loc: `${SITE}/restaurants`, lastmod: null },
    ...venues.map((v) => ({
      loc: `${SITE}/restaurants/${v.slug}`,
      lastmod: v.updated_at ? v.updated_at.slice(0, 10) : null,
    })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls
  .map(
    (u) => `  <url>
    <loc>${u.loc}</loc>${u.lastmod ? `\n    <lastmod>${u.lastmod}</lastmod>` : ""}
  </url>`
  )
  .join("\n")}
</urlset>
`;
}

// ── main ─────────────────────────────────────────────────────────────────────
const [venueRows, catRows, itemRows] = await Promise.all([
  fetchAll(
    "restaurant_list_view?select=id,name,slug,description,category,image,latitude,longitude,cost_per_person,price_level,vibes,rating,review_count,menu_item_count,updated_at&order=name"
  ),
  fetchAll("menu_categories?select=id,restaurant_id,name,sort_order&order=sort_order"),
  // order=name: deterministic sample picks, so re-runs don't churn every file
  fetchAll("menu_items?select=restaurant_id,category_id,name,price,description&order=name"),
]);

const catById = new Map(catRows.map((c) => [c.id, c]));
const itemsByRestaurant = new Map();
for (const it of itemRows) {
  if (!itemsByRestaurant.has(it.restaurant_id)) itemsByRestaurant.set(it.restaurant_id, []);
  itemsByRestaurant.get(it.restaurant_id).push(it);
}

const venues = venueRows.filter(
  (v) =>
    v.slug &&
    v.name &&
    (v.menu_item_count ?? 0) >= MIN_MENU_ITEMS &&
    !EXCLUDED_CATEGORIES.has(v.category)
);

// Abort before touching landing/restaurants/ — an empty result (bad key, RLS
// change, DB hiccup) must never delete the deployed pages.
if (venues.length === 0) {
  console.error("Fetched 0 publishable venues — aborting without touching landing/restaurants/.");
  process.exit(1);
}

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

for (const v of venues) {
  const items = itemsByRestaurant.get(v.id) ?? [];
  const bySection = new Map();
  for (const it of items) {
    const sectionName = catById.get(it.category_id)?.name ?? "Menu";
    if (!bySection.has(sectionName)) bySection.set(sectionName, []);
    bySection.get(sectionName).push(it);
  }
  const sections = [...bySection.entries()]
    .sort(
      (a, b) =>
        (catRows.find((c) => c.name === a[0])?.sort_order ?? 99) -
        (catRows.find((c) => c.name === b[0])?.sort_order ?? 99)
    )
    .map(([name, its]) => ({ name, items: its }));

  const related = venues
    .filter((r) => r.slug !== v.slug && categoryLabel(r.category) === categoryLabel(v.category))
    .sort((a, b) => hash(v.slug + a.slug) - hash(v.slug + b.slug))
    .slice(0, 4);

  const dir = path.join(OUT_DIR, v.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "index.html"), venuePage(v, sections, related));
}

fs.writeFileSync(path.join(OUT_DIR, "index.html"), hubPage(venues));
fs.writeFileSync(path.join(ROOT, "landing", "sitemap.xml"), sitemap(venues));

console.log(
  `Generated ${venues.length} venue pages + hub + sitemap (skipped ${
    venueRows.length - venues.length
  } thin/excluded venues) → landing/restaurants/`
);
