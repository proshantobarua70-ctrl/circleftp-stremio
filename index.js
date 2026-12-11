const fs = require('fs');
const path = require('path');
const { DATA_DIR, shardOf, linkToIp } = require('../lib/common');
const manifest = require('../lib/manifest');

const PAGE_SIZE = 100;
let catalogCache = null;
const shardCache = {};

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}
const getCatalog = () => (catalogCache ||= readJson(path.join(DATA_DIR, 'catalog.json'), []));
function getDetail(id) {
  const s = shardOf(id);
  if (!shardCache[s]) shardCache[s] = readJson(path.join(DATA_DIR, 'details', `${s}.json`), {});
  return shardCache[s][id];
}

function parseExtra(str) {
  const out = {};
  if (!str) return out;
  for (const pair of str.split('&')) {
    const i = pair.indexOf('=');
    if (i < 0) continue;
    out[pair.slice(0, i)] = decodeURIComponent(pair.slice(i + 1));
  }
  return out;
}

const toMeta = (x) => ({
  id: `circleftp:${x.id}`,
  type: x.type,
  name: x.name,
  poster: x.poster || undefined,
  posterShape: 'poster',
  releaseInfo: x.year ? String(x.year) : undefined
});

function catalogHandler(type, extra) {
  const e = parseExtra(extra);
  let items = getCatalog().filter((x) => x.type === type);
  if (e.genre) items = items.filter((x) => x.cols.includes(e.genre));
  if (e.search) {
    const terms = e.search.toLowerCase().split(/\s+/).filter(Boolean);
    items = items.filter((x) => {
      const n = x.name.toLowerCase();
      return terms.every((t) => n.includes(t));
    });
  }
  const skip = parseInt(e.skip || '0', 10) || 0;
  return { metas: items.slice(skip, skip + PAGE_SIZE).map(toMeta) };
}

function metaHandler(type, rawId) {
  const id = rawId.split(':')[1];
  const d = id && getDetail(id);
  if (!d) return { meta: null };
  const meta = {
    id: `circleftp:${id}`,
    type,
    name: d.name,
    poster: d.poster || undefined,
    background: d.poster || undefined,
    description: [d.quality && `Quality: ${d.quality}`, d.desc].filter(Boolean).join('\n\n') || undefined,
    releaseInfo: d.year ? String(d.year) : undefined,
    runtime: d.runtime || undefined,
    genres: d.genres && d.genres.length ? d.genres : undefined
  };
  if (type === 'series') {
    const seen = new Set();
    meta.videos = (d.eps || [])
      .filter((ep) => {
        const k = `${ep.s}:${ep.e}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .sort((a, b) => a.s - b.s || a.e - b.e)
      .map((ep) => ({
        id: `circleftp:${id}:${ep.s}:${ep.e}`,
        title: ep.t || `Episode ${ep.e}`,
        season: ep.s,
        episode: ep.e,
        released: new Date(Date.UTC(2000, 0, 1 + ep.e)).toISOString()
      }));
  }
  return { meta };
}

function mkStreams(link, label, quality) {
  const clean = String(link).trim().replace(/ /g, '%20');
  const tag = (kind) => [label, kind, quality].filter(Boolean).join(' • ');
  const out = [
    { url: clean, name: 'Circle FTP', title: tag('Domain'), behaviorHints: { notWebReady: true, bingeGroup: 'circleftp' } }
  ];
  const ip = linkToIp(clean);
  if (ip !== clean) {
    out.push({ url: ip, name: 'Circle FTP', title: tag('Direct IP'), behaviorHints: { notWebReady: true, bingeGroup: 'circleftp-ip' } });
  }
  return out;
}

function streamHandler(type, rawId) {
  const [, id, s, e] = rawId.split(':');
  const d = id && getDetail(id);
  if (!d) return { streams: [] };
  if (type === 'movie') {
    return { streams: d.link ? mkStreams(d.link, d.name, d.quality) : [] };
  }
  const matches = (d.eps || []).filter((ep) => String(ep.s) === s && String(ep.e) === e);
  return { streams: matches.flatMap((ep) => mkStreams(ep.l, ep.t, d.quality)) };
}

module.exports = (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') {
    res.statusCode = 204;
    return res.end();
  }

  const pathname = (req.url || '/').split('?')[0];
  const host = req.headers['x-forwarded-host'] || req.headers.host || '';

  if (pathname === '/' || pathname === '/index.html') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    return res.end(
      `<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Circle FTP Stremio</title>` +
        `<body style="font-family:system-ui;max-width:520px;margin:12vh auto;padding:0 16px;text-align:center">` +
        `<h1>Circle FTP (BDIX)</h1><p>Stremio addon</p>` +
        `<p><a href="stremio://${host}/manifest.json" style="padding:12px 20px;background:#6b46c1;color:#fff;border-radius:8px;text-decoration:none">Install in Stremio</a></p>` +
        `<p style="color:#666;font-size:14px">Manifest: https://${host}/manifest.json</p></body>`
    );
  }

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600, stale-while-revalidate=86400');

  if (!pathname.endsWith('.json')) {
    res.statusCode = 404;
    return res.end('{"err":"not found"}');
  }
  const parts = pathname.slice(1, -5).split('/');
  try {
    let body;
    if (parts[0] === 'manifest') body = manifest;
    else if (parts[0] === 'catalog') body = catalogHandler(parts[1], parts[3]);
    else if (parts[0] === 'meta') body = metaHandler(parts[1], decodeURIComponent(parts[2] || ''));
    else if (parts[0] === 'stream') body = streamHandler(parts[1], decodeURIComponent(parts[2] || ''));
    else {
      res.statusCode = 404;
      return res.end('{"err":"not found"}');
    }
    return res.end(JSON.stringify(body));
  } catch (e) {
    res.statusCode = 500;
    return res.end(JSON.stringify({ err: String(e.message || e) }));
  }
};
