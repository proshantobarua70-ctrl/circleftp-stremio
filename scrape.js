// Circle FTP scraper -> data/catalog.json + data/details/NN.json
// Env: MODE=recent|full  PAGES=3  CONCURRENCY=6  REFRESH_SERIES=1
const fs = require('fs');
const path = require('path');
const { DATA_DIR, SHARDS, shardOf, MAIN_HOST, API_HOSTS, CATS } = require('../lib/common');

const MODE = (process.env.MODE || 'recent').toLowerCase();
const PAGES = parseInt(process.env.PAGES || '3', 10);
const CONC = parseInt(process.env.CONCURRENCY || '6', 10);
const REFRESH_SERIES = process.env.REFRESH_SERIES !== '0';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(endpoint, hosts = API_HOSTS) {
  let lastErr;
  for (const host of hosts) {
    for (let a = 0; a < 2; a++) {
      try {
        const res = await fetch(host + endpoint, {
          signal: AbortSignal.timeout(20000),
          headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        return await res.json();
      } catch (e) {
        lastErr = e;
        await sleep(400);
      }
    }
  }
  throw lastErr;
}

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.max(1, n) }, async () => {
      while (i < items.length) {
        const idx = i++;
        await fn(items[idx], idx);
      }
    })
  );
}

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function stripHtml(s) {
  return String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .trim();
}

const firstInt = (s) => {
  const m = /^\d+/.exec(String(s || '').trim());
  return m ? parseInt(m[0], 10) : null;
};

const SEASON_RE = /(\d+)/;
const EP_RE = /\bE\s*:?\s*0?(\d{1,4})\b/i;

function normalize(post, d) {
  const id = String(post.id);
  const isSeries = post.type === 'series';
  const img = (d.image || '').trim() || (d.imageSm || post.imageSm || '').trim();
  const rec = {
    name: d.title || post.title,
    poster: img ? `${MAIN_HOST}/uploads/${img}` : null,
    year: firstInt(d.year),
    runtime: (d.watchTime || '').trim() || null,
    quality: (d.quality || post.quality || '').trim() || null,
    desc: stripHtml(d.metaData) || null,
    genres: [...new Set((d.categories || []).map((c) => (c.name || '').trim()).filter(Boolean))]
  };
  if (isSeries) {
    const eps = [];
    (d.content || []).forEach((season, si) => {
      const sn = parseInt((SEASON_RE.exec(season.seasonName || '') || [])[1], 10) || si + 1;
      (season.episodes || []).forEach((ep, ei) => {
        if (!ep.link || !String(ep.link).trim()) return;
        const m = EP_RE.exec(ep.title || '');
        const en = m ? parseInt(m[1], 10) : ei + 1;
        eps.push({ s: sn, e: en, t: (ep.title || '').trim(), l: ep.link });
      });
    });
    rec.eps = eps;
  } else {
    rec.link = typeof d.content === 'string' ? d.content : '';
  }
  return { id, rec };
}

(async () => {
  console.log(`MODE=${MODE} PAGES=${PAGES} CONCURRENCY=${CONC}`);

  // Preflight: site reachable kina
  try {
    await getJson('/api/posts?categoryExact=80&page=1&order=desc&limit=1');
  } catch (e) {
    console.error(
      'ERROR: Circle FTP API te connect hoy nai (' + e.message + ').\n' +
        'Eta BDIX-only hote pare. GitHub er server Bangladesh e nai, tai BD er internet/self-hosted runner theke run koro.'
    );
    process.exit(1);
  }

  const catalog = readJson(path.join(DATA_DIR, 'catalog.json'), []);
  const byId = new Map(catalog.map((x) => [x.id, x]));
  const details = {};
  for (let s = 0; s < SHARDS; s++) {
    Object.assign(details, readJson(path.join(DATA_DIR, 'details', `${s}.json`), {}));
  }

  // 1) Discover posts
  const seen = new Map(); // id -> { post, cols:Set }
  await pool(Object.entries(CATS), 4, async ([catId, catName]) => {
    let page = 1;
    let pages = 1;
    do {
      let data;
      try {
        data = await getJson(`/api/posts?categoryExact=${catId}&page=${page}&order=desc&limit=20`);
      } catch (e) {
        console.warn(`! ${catName} page ${page} failed: ${e.message}`);
        break;
      }
      pages = (data.pagination && data.pagination.pages) || 1;
      for (const post of data.posts || []) {
        if (post.type !== 'singleVideo' && post.type !== 'series') continue;
        const id = String(post.id);
        if (!seen.has(id)) seen.set(id, { post, cols: new Set() });
        seen.get(id).cols.add(catName);
      }
      page++;
    } while (page <= pages && (MODE === 'full' || page <= PAGES));
    console.log(`✓ ${catName}`);
  });

  if (seen.size === 0) {
    console.error('ERROR: kono post paoa jay nai. Data change kora hoy nai.');
    process.exit(1);
  }
  console.log(`Discovered ${seen.size} posts`);

  // 2) Fetch details (new / full / series refresh)
  const toFetch = [];
  for (const [id, s] of seen) {
    if (!byId.has(id) || !details[id] || MODE === 'full' || (REFRESH_SERIES && s.post.type === 'series')) {
      toFetch.push(id);
    }
  }
  console.log(`Fetching ${toFetch.length} detail pages...`);
  let fail = 0;
  await pool(toFetch, CONC, async (id) => {
    const { post } = seen.get(id);
    try {
      const d = await getJson(`/api/posts/${id}`);
      const n = normalize(post, d);
      details[n.id] = n.rec;
    } catch (e) {
      fail++;
      console.warn(`! detail ${id} failed: ${e.message}`);
    }
  });
  if (toFetch.length > 0 && fail > toFetch.length * 0.5) {
    console.error('ERROR: onek detail fetch fail korse, data overwrite kora holo na.');
    process.exit(1);
  }

  // 3) Build catalog
  let maxSeq = catalog.reduce((m, x) => Math.max(m, x.seq || 0), 0);
  const newIds = [...seen.keys()].filter((id) => !byId.has(id) && details[id]);
  const seqFor = new Map();
  newIds.reverse().forEach((id, i) => seqFor.set(id, maxSeq + 1 + i)); // prothom discover howa = sobcheye notun = boro seq

  for (const [id, s] of seen) {
    const rec = details[id];
    if (!rec) continue;
    const old = byId.get(id);
    const cols = [...new Set([...(old ? old.cols : []), ...s.cols])];
    byId.set(id, {
      id,
      type: s.post.type === 'series' ? 'series' : 'movie',
      name: rec.name,
      poster: rec.poster,
      year: rec.year,
      quality: rec.quality,
      cols,
      seq: old ? old.seq : seqFor.get(id)
    });
  }
  const out = [...byId.values()].sort((a, b) => (b.seq || 0) - (a.seq || 0));

  // 4) Write
  fs.mkdirSync(path.join(DATA_DIR, 'details'), { recursive: true });
  const keep = new Set(out.map((x) => x.id));
  const shards = Array.from({ length: SHARDS }, () => ({}));
  for (const [id, rec] of Object.entries(details)) {
    if (keep.has(id)) shards[shardOf(id)][id] = rec;
  }
  shards.forEach((obj, i) => fs.writeFileSync(path.join(DATA_DIR, 'details', `${i}.json`), JSON.stringify(obj)));
  fs.writeFileSync(path.join(DATA_DIR, 'catalog.json'), JSON.stringify(out));
  console.log(`Done. Total items: ${out.length} (new: ${newIds.length})`);
})();
