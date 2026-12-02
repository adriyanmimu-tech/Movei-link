import { ALL_CATEGORIES, INITIAL_FALLBACK_MOVIES } from '../config/catalogData';
import {
  cleanTimeAgoAndEpisode,
  deduplicateMovieCards,
  getCanonicalTitleKey,
  getItemMinutesAgo,
  normalizeMovieCardItem,
  normalizeMovieCardList,
  sortItemsByHighRating,
  sortItemsByHotAndHype,
  sortItemsByRecentUpload,
} from '../utils/timeAgo';
import type {
  CastMember,
  DirectDownloadButton,
  EpisodeItem,
  GlobalMovieNotification,
  MovieCardItem,
  MovieDetailData,
  StreamSource,
} from '../types/cinema';
import { prewarmMkvStreamMeta } from './mkvIosClientRemuxer';
import {
  fetchEdgeCatalog,
  fetchEdgeDetails,
  fetchEdgeSuggest,
  fetchEdgeUpdates24h,
} from './unifiedEdgeApi';

const MIRROR_ORIGINS = [
  'https://jq4psw.movielinkbd.de',
];

function promoteLiveMirrorOrigin(origin?: string): void {
  if (!origin || !origin.startsWith('http')) return;
  try {
    const clean = new URL(origin).origin;
    if (!MIRROR_ORIGINS.includes(clean)) {
      MIRROR_ORIGINS.unshift(clean);
    } else if (MIRROR_ORIGINS[0] !== clean) {
      const idx = MIRROR_ORIGINS.indexOf(clean);
      MIRROR_ORIGINS.splice(idx, 1);
      MIRROR_ORIGINS.unshift(clean);
    }
  } catch {
    // ignore
  }
}

const CORS_BRIDGES = [
  (targetUrl: string) =>
    `https://allorigins.hexlet.app/raw?url=${encodeURIComponent(targetUrl)}`,
];

export function hasStaleStaticDetail(detail?: MovieDetailData | null): boolean {
  if (!detail?.episodes?.length) return false;
  const srcs = detail.episodes[0]?.sources || [];
  if (srcs.length === 0) return false;
  // Legacy static-db MovieLinkBD entries used https://fsldownload.com/p/... tokens that expired;
  // live streams use fsl-cdn.fsldownload-worker.workers.dev or inepulse-edge.../api/mb-stream.mp4
  return srcs.every((s) => /^https?:\/\/fsldownload\.com\/p\//i.test(s.url || ''));
}

interface StaticDbSnapshot {
  generatedAt: number;
  catalogs: Record<string, MovieCardItem[]>;
  details: Record<string, MovieDetailData>;
}

let staticDbPromise: Promise<StaticDbSnapshot | null> | null = null;
let loadedStaticDb: StaticDbSnapshot | null = null;
const staticDbTitleIndex = new Map<string, MovieDetailData>();
const clientCatalogCache = new Map<string, { items: MovieCardItem[]; maxPage: number; ts: number }>();
const clientDetailCache = new Map<string, { detail: MovieDetailData; ts: number }>();
const inFlightDetailPromises = new Map<string, Promise<any>>();
let isVideoActivelyStarting = false;

function setBoundedEngineCache<K, V>(map: Map<K, V>, key: K, val: V, maxSize: number): void {
  if (map.has(key)) map.delete(key);
  map.set(key, val);
  while (map.size > maxSize) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
}

export function setVideoStartupPriority(active: boolean): void {
  isVideoActivelyStarting = active;
}

function normalizeLookupTitleKey(rawTitle: string): string {
  const canon = getCanonicalTitleKey(rawTitle || '');
  if (canon) return canon;
  return (rawTitle || '')
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(
      /\b(?:S\d+|Season\s*\d+(?:-\d+)?|Ep(?:isode)?\s*\d+(?:-\d+)?|Complete(?:d)?|Added|Full\s*HD|ORG|Hindi|Bangla|Bengali|Dual|Multi|Audio|The\s*Movie)\b/gi,
      ' '
    )
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, '')
    .trim();
}

function legacyNormalizeLookupTitleKey(rawTitle: string): string {
  return (rawTitle || '')
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(
      /\b(?:S\d+|Season\s*\d+(?:-\d+)?|Ep(?:isode)?\s*\d+(?:-\d+)?|Complete(?:d)?|Added|Full\s*HD|ORG|Hindi|Bangla|Bengali|Dual|Multi|The\s*Movie)\b/gi,
      ' '
    )
    .toLowerCase()
    .replace(/[^a-z0-9\u0980-\u09ff]+/g, '')
    .trim();
}

const loadedShards = new Set<string>();
const inFlightShards = new Map<string, Promise<void>>();

function computeShardHex(str: string): string {
  const s = String(str || '').toLowerCase().trim();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h & 0x0f).toString(16);
}

function sortEpisodeSourcesFastestFirst(sources?: StreamSource[]): StreamSource[] {
  if (!Array.isArray(sources) || sources.length <= 1) return sources || [];
  const score = (src: StreamSource) => {
    const isHevc = /\b(hevc|h\.?265|x265|10bit|av1)\b/i.test(`${src.name} ${src.qualityLabel}`);
    const isBestHeavy = /best\s*quality/i.test(src.qualityLabel || '');
    let s = isHevc ? 200 : 1000;
    if (isBestHeavy) s -= 250;
    if (src.type !== 'embed') s += 500;
    if (src.quality >= 360 && src.quality <= 576) s += 650;
    else if (src.quality === 720) s += 500;
    else if (src.quality === 1080) s += 350;
    else s += 150;
    return s;
  };
  return [...sources].sort((a, b) => score(b) - score(a));
}

function indexDetailsIntoMemory(detailsMap?: Record<string, MovieDetailData>): void {
  if (!detailsMap) return;
  if (!loadedStaticDb) {
    loadedStaticDb = { generatedAt: Date.now(), catalogs: {}, details: {} };
  }
  for (const [detPath, det] of Object.entries(detailsMap)) {
    if (det?.title && det.episodes?.length) {
      for (const ep of det.episodes) {
        for (const src of ep.sources || []) {
          if (!src.downloadUrl) {
            src.downloadUrl = src.url;
          } else if (src.downloadUrl.startsWith('/api/go?t=')) {
            src.downloadUrl = resolveDirectDownloadUrl(src.downloadUrl);
          }
        }
        ep.sources = sortEpisodeSourcesFastestFirst(ep.sources);
      }
      for (const btn of det.downloadButtons || []) {
        if (btn.url && btn.url.startsWith('/api/go?t=')) {
          btn.url = resolveDirectDownloadUrl(btn.url);
        }
      }
      loadedStaticDb.details[detPath] = det;
      const k1 = normalizeLookupTitleKey(det.title);
      if (k1) staticDbTitleIndex.set(k1, det);
      const kLegacy = legacyNormalizeLookupTitleKey(det.title);
      if (kLegacy) staticDbTitleIndex.set(kLegacy, det);
      const k2 = det.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (k2) staticDbTitleIndex.set(k2, det);
    }
  }
}

async function loadShardByHex(hex: string): Promise<void> {
  if (!hex || loadedShards.has(hex)) return;
  const existing = inFlightShards.get(hex);
  if (existing) return existing;
  const p = (async () => {
    try {
      const res = await fetch(`./db-shards/shard-${hex}.json`);
      if (!res.ok) return;
      const parsed = await res.json();
      loadedShards.add(hex);
      if (parsed?.details) {
        indexDetailsIntoMemory(parsed.details);
      }
    } catch {
      // ignore
    } finally {
      inFlightShards.delete(hex);
    }
  })();
  inFlightShards.set(hex, p);
  return p;
}

export async function loadShardForMovie(rawPath: string, rawTitle: string): Promise<MovieDetailData | null> {
  const k1 = normalizeLookupTitleKey(rawTitle);
  const kLegacy = legacyNormalizeLookupTitleKey(rawTitle);
  const hexes = new Set<string>();
  if (k1) hexes.add(computeShardHex(k1));
  if (kLegacy) hexes.add(computeShardHex(kLegacy));
  if (rawPath) hexes.add(computeShardHex(rawPath));
  await Promise.all(Array.from(hexes).map((h) => loadShardByHex(h)));
  return getInstantCachedDetail(rawPath, rawTitle);
}

async function loadStaticDb(): Promise<StaticDbSnapshot | null> {
  if (loadedStaticDb && Object.keys(loadedStaticDb.catalogs || {}).length > 0) {
    return loadedStaticDb;
  }
  if (!staticDbPromise) {
    staticDbPromise = (async () => {
      try {
        const res = await fetch('./static-db.json');
        if (!res.ok) return null;
        const parsed = (await res.json()) as StaticDbSnapshot;
        if (!loadedStaticDb) {
          loadedStaticDb = parsed;
        } else {
          loadedStaticDb.catalogs = parsed.catalogs || {};
        }
        if (parsed?.details) {
          indexDetailsIntoMemory(parsed.details);
        }
        return loadedStaticDb;
      } catch {
        return null;
      }
    })();
  }
  return staticDbPromise;
}

// Preconnect live video CDN & Edge Worker immediately on startup without polluting live cache with dead static-db tokens
if (typeof window !== 'undefined') {
  ensurePreconnectOrigin('https://inepulse-edge.siamvai9474737.workers.dev');
  ensurePreconnectOrigin('https://fsl-cdn.fsldownload-worker.workers.dev');
}

export function resolveDirectDownloadUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (rawUrl.startsWith('/api/go?t=')) {
    try {
      const token = rawUrl.slice('/api/go?t='.length).split('&')[0];
      const base64 = token.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '==='.slice((base64.length + 3) % 4);
      const bin = window.atob(padded);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const decoded = new TextDecoder('utf-8').decode(bytes);
      if (/fifadekho\.com/i.test(decoded)) {
        const isGhPages =
          typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');
        return isGhPages
          ? `${decoded.replace(/\/+$/, '')}?view=links`
          : rawUrl;
      }
      return decoded;
    } catch {
      return rawUrl;
    }
  }
  return rawUrl;
}

function sanitizeBrandText(input: string): string {
  if (!input) return '';
  return String(input)
    .replace(/https?:\/\/[^\s"'<>]*(?:movielinkbd|myflixbd)[^\s"'<>]*/gi, '')
    .replace(/\b[a-z0-9-]*\.?(?:movielinkbd|myflixbd)\.[a-z]{2,6}\b/gi, 'CinePulse')
    .replace(/movielinkbd|myflixbd|nexaflox/gi, 'CinePulse')
    .replace(/movie\s*link\s*bd/gi, 'CinePulse')
    .replace(/\bmlbd\b/gi, 'CP')
    .replace(/\s*watch\s+online\s+and\s+download\s*(?:["“”']?web-dl["“”']?|["“”']?hdtc["“”']?|["“”']?hd["“”']?|["“”']?4k["“”']?)?\s*…?/gi, '')
    .replace(/\s*watch\s+online\s*…?/gi, '')
    .replace(/\s*[“”"'](?:web(?:-?dl|rip)?|hdtc|hdts|4k|hd)[^"”]*[”"']?\s*…?\s*$/gi, '')
    .replace(/\s+[–—-]\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function decodeHtmlEntities(str: string): string {
  const cleaned = (str || '')
    .replace(/&ndash;|&#8211;/g, '–')
    .replace(/&mdash;|&#8212;/g, '—')
    .replace(/&#039;|&#8217;/g, "'")
    .replace(/&quot;|&#8220;|&#8221;/g, '"')
    .replace(/&amp;|&#038;/g, '&')
    .replace(/&bull;|&#8226;/g, '•')
    .replace(/&#8230;|&hellip;/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, '')
    .trim();
  return sanitizeBrandText(cleaned);
}

/**
 * Browser-native implementation of the stream & download cipher decoder.
 */
function decodeMlbdCipherBrowser(base64Str: string, hexSeed: string, rounds: number): string {
  try {
    let x = parseInt(hexSeed, 16) >>> 0;
    for (let i = 0; i < rounds; i++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    }
    const cleanB64 = base64Str.trim().replace(/\s+/g, '');
    const binary = window.atob(cleanB64);
    const out = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
      out[j] = binary.charCodeAt(j) ^ ((x >>> 16) & 255);
    }
    return new TextDecoder('utf-8').decode(out);
  } catch {
    return '';
  }
}

function extractBaseSeriesTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(
      /\b(?:S\d+|Season\s*\d+(?:-\d+)?|Ep(?:isode)?\s*\d+(?:-\d+)?|Complete(?:d)?|Added|Full\s*HD|ORG|Hindi|Bangla|Bengali|Dual|Multi|The\s*Movie)\b/gi,
      ' '
    )
    .replace(/[:\-–—|]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

const warmedStreamUrls = new Set<string>();
const preconnectedOrigins = new Set<string>();
let warmVideoEl: HTMLVideoElement | null = null;
let warmVideoTimer: number | null = null;
let hasPrimedHardwareDecoder = false;

function isAppleSafariDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isSafari = /Safari/i.test(ua) && !/Chrome|Chromium|Edg|OPR|Android/i.test(ua);
  return isIOS || isSafari;
}

function ensurePreconnectOrigin(streamUrl: string): void {
  if (typeof document === 'undefined') return;
  try {
    const origin = new URL(streamUrl).origin;
    if (!origin || preconnectedOrigins.has(origin)) return;
    preconnectedOrigins.add(origin);

    const dnsLink = document.createElement('link');
    dnsLink.rel = 'dns-prefetch';
    dnsLink.href = origin;
    document.head.appendChild(dnsLink);

    // 1. Non-CORS preconnect for native <video src="..."> socket pool on Android/Chrome
    const mediaLink = document.createElement('link');
    mediaLink.rel = 'preconnect';
    mediaLink.href = origin;
    document.head.appendChild(mediaLink);

    // 2. Anonymous CORS preconnect for fetch() / iOS remuxer socket pool
    const corsLink = document.createElement('link');
    corsLink.rel = 'preconnect';
    corsLink.href = origin;
    corsLink.crossOrigin = 'anonymous';
    document.head.appendChild(corsLink);

    // Immediately warm the no-cors TLS/HTTP2 socket to the video CDN
    fetch(origin, { mode: 'no-cors', priority: 'high' as any }).catch(() => {});
  } catch {
    // ignore
  }
}

/**
 * Warms DNS, TCP, and TLS handshakes to the video CDN origin AND initializes the browser's
 * hardware video decoder once on page boot so the 1st movie click starts as fast as the 2nd+ click.
 */
export function warmStreamConnection(streamUrl?: string, primeMediaDecoder = false): void {
  if (!streamUrl || typeof window === 'undefined') return;
  if (!streamUrl.startsWith('http')) return;
  ensurePreconnectOrigin(streamUrl);
  if (!isVideoActivelyStarting && primeMediaDecoder && !warmedStreamUrls.has(streamUrl)) {
    if (isAppleSafariDevice()) {
      warmedStreamUrls.add(streamUrl);
      prewarmMkvStreamMeta(streamUrl).then((meta) => {
        if (!meta) warmedStreamUrls.delete(streamUrl);
      }).catch(() => warmedStreamUrls.delete(streamUrl));
    } else if (!hasPrimedHardwareDecoder && typeof document !== 'undefined') {
      warmedStreamUrls.add(streamUrl);
      hasPrimedHardwareDecoder = true;
      try {
        const v = document.createElement('video');
        v.muted = true;
        v.playsInline = true;
        v.preload = 'metadata';
        v.style.position = 'fixed';
        v.style.width = '1px';
        v.style.height = '1px';
        v.style.opacity = '0';
        v.style.pointerEvents = 'none';
        v.style.left = '-9999px';
        warmVideoEl = v;
        const cleanupWarm = () => {
          stopBackgroundWarmVideo();
        };
        v.addEventListener('loadedmetadata', cleanupWarm, { once: true });
        v.addEventListener('error', cleanupWarm, { once: true });
        v.src = streamUrl;
        v.load();
        warmVideoTimer = window.setTimeout(cleanupWarm, 1100);
      } catch {
        warmedStreamUrls.delete(streamUrl);
      }
    }
  }
}

export function stopBackgroundWarmVideo(): void {
  if (warmVideoTimer !== null) {
    window.clearTimeout(warmVideoTimer);
    warmVideoTimer = null;
  }
  if (warmVideoEl) {
    try {
      warmVideoEl.pause();
      warmVideoEl.removeAttribute('src');
      warmVideoEl.load();
      warmVideoEl.remove();
    } catch {
      // ignore
    }
    warmVideoEl = null;
  }
}

function warmDetailFirstStream(detail?: MovieDetailData | null, primeMediaDecoder = false): void {
  const firstEp = detail?.episodes?.[0];
  if (!firstEp?.sources?.length) return;
  const isNonHevc = (s: StreamSource) =>
    !/\b(hevc|h\.?265|x265|10bit|av1)\b/i.test(`${s.name} ${s.qualityLabel}`) &&
    !/best\s*quality/i.test(s.qualityLabel || '');
  // Always pre-warm the fastest starting 480p or 720p H.264 stream first!
  const bestFast =
    firstEp.sources.find((s) => isNonHevc(s) && s.quality >= 360 && s.quality <= 576) ||
    firstEp.sources.find((s) => isNonHevc(s) && s.quality === 720) ||
    firstEp.sources.find((s) => isNonHevc(s)) ||
    firstEp.sources[0];
  if (bestFast?.url && bestFast.type !== 'embed') {
    warmStreamConnection(bestFast.url, primeMediaDecoder);
  }
}

/**
 * Synchronous 0ms detail lookup from in-memory cache or pre-loaded static-db.json
 * so clicking a movie opens the video player immediately without any loading spinner!
 */
export function getInstantCachedDetail(rawPath: string, rawTitle = ''): MovieDetailData | null {
  const pathKey = (rawPath || '').trim();
  if (!pathKey && !rawTitle) return null;

  const mem = clientDetailCache.get(pathKey);
  if (
    mem &&
    mem.detail?.episodes?.length &&
    Date.now() - mem.ts < 600_000 &&
    !hasStaleStaticDetail(mem.detail)
  ) {
    return mem.detail;
  }

  // Only serve static-db details synchronously when offline; online sessions resolve fresh live MP4s
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isOffline) return null;

  if (loadedStaticDb?.details) {
    if (pathKey && loadedStaticDb.details[pathKey]?.episodes?.length) {
      return loadedStaticDb.details[pathKey];
    }
    const strippedPath = pathKey.replace(/-\d+$/, '');
    if (strippedPath && loadedStaticDb.details[strippedPath]?.episodes?.length) {
      return loadedStaticDb.details[strippedPath];
    }
    if (rawTitle) {
      const k1 = normalizeLookupTitleKey(rawTitle);
      const k2 = rawTitle.toLowerCase().replace(/[^a-z0-9]/g, '');
      const indexed = (k2 && staticDbTitleIndex.get(k2)) || (k1 && staticDbTitleIndex.get(k1));
      if (indexed && indexed.episodes?.length) {
        return indexed;
      }
      const cleanWant = extractBaseSeriesTitle(rawTitle).toLowerCase();
      const found = Object.values(loadedStaticDb.details).find((d) => {
        const dClean = extractBaseSeriesTitle(d.title).toLowerCase();
        return d.title === rawTitle || (cleanWant.length >= 4 && dClean === cleanWant);
      });
      if (found && found.episodes?.length) {
        if (k2) staticDbTitleIndex.set(k2, found);
        return found;
      }
    }
  }
  return null;
}

/**
 * Pre-loads the static shard OR live /api/details on hover/touchstart and preconnects
 * the video CDN origin so clicking Play opens and starts playing in 0ms on the very first click!
 */
export function prefetchMovieDetails(
  rawPath: string,
  rawTitle = '',
  nodeId = 'node-alpha',
  primeMediaDecoder = false
): void {
  if (isVideoActivelyStarting) return;
  const pathKey = (rawPath || '').trim();
  if (!pathKey && !rawTitle) return;

  const existing = getInstantCachedDetail(pathKey, rawTitle);
  if (existing) {
    warmDetailFirstStream(existing, primeMediaDecoder);
    return;
  }

  // Skip prefetching stale static shards online; pre-warm live streams via universalApiFetch instead
  if (!pathKey || inFlightDetailPromises.has(pathKey) || isVideoActivelyStarting) return;
  const params = new URLSearchParams({
    path: pathKey,
    title: rawTitle,
    node: nodeId,
  });
  const p = universalApiFetch(`/api/details?${params.toString()}`)
    .then((json) => {
      if (json?.ok && json?.detail?.episodes?.length) {
        clientDetailCache.set(pathKey, { detail: json.detail, ts: Date.now() });
        warmDetailFirstStream(json.detail, primeMediaDecoder);
      }
      return json;
    })
    .catch(() => null)
    .finally(() => {
      inFlightDetailPromises.delete(pathKey);
    });
  inFlightDetailPromises.set(pathKey, p);
}

function scheduleBackgroundCatalogDetailWarmup(items: MovieCardItem[], nodeId: string): void {
  if (typeof window === 'undefined' || !items?.length) return;
  // Pre-warm the top 12 visible items in the catalog so the very first click is already in RAM!
  items.slice(0, 12).forEach((item, idx) => {
    window.setTimeout(() => {
      if (!isVideoActivelyStarting && item?.path) {
        prefetchMovieDetails(item.path, item.title, nodeId, idx < 3);
      }
    }, 15 + idx * 45);
  });
}

async function fetchMirrorHtmlClientSide(
  relativePath: string,
  preferredNodeId = 'node-alpha',
  bustCache = false
): Promise<{ html: string; finalOrigin: string }> {
  let cleanPath = relativePath.startsWith('http')
    ? new URL(relativePath).pathname + new URL(relativePath).search
    : relativePath.startsWith('/')
      ? relativePath
      : `/${relativePath}`;

  if (bustCache) {
    const sep = cleanPath.includes('?') ? '&' : '?';
    cleanPath = `${cleanPath}${sep}_live=${Math.floor(Date.now() / 30000)}`;
  }

  void preferredNodeId;
  const orderedOrigins = [...MIRROR_ORIGINS];

  // Try live mirrors via CORS bridge (with 1 quick retry for large PD2/series HTML pages)
  for (const origin of orderedOrigins) {
    const targetUrl = `${origin}${cleanPath}`;
    const url = CORS_BRIDGES[0](targetUrl);
    for (let attempt = 0; attempt < 2; attempt++) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const res = await fetch(url, { signal: controller.signal });
        if (!res.ok) throw new Error('Bad status');
        const html = await res.text();
        if (
          html &&
          html.length > 500 &&
          (html.includes('movie-card') ||
            html.includes('mlbdInlinePlayerData') ||
            html.includes('mlbdHdFrame') ||
            html.includes('window.__PD2') ||
            html.includes('mlbdEpisodeDownloads'))
        ) {
          return { html, finalOrigin: origin };
        }
      } catch {
        // retry once cleanly
      } finally {
        clearTimeout(timer);
      }
    }
  }
  throw new Error('Client mirror bridges unreachable');
}

function parseClientCatalogHtml(html: string): { items: MovieCardItem[]; maxPage: number } {
  const bodyIdx = html.indexOf('<body');
  const body = bodyIdx >= 0 ? html.slice(bodyIdx) : html;
  const blocks = body.split(/<div class="movie-card"/i).slice(1);
  const items: MovieCardItem[] = [];
  const seenPaths = new Set<string>();

  for (const block of blocks) {
    const chunk = block.slice(0, 3200);
    if (chunk.includes("'+esc(") || chunk.includes('${')) continue;

    const titleMatch =
      chunk.match(/class=["']title["'][^>]*>([\s\S]*?)<\/a>/i) ||
      chunk.match(/alt=["']([^"']+)["']/i);
    const hrefMatch = chunk.match(/<a[^>]+href=["']([^"']+)["']/i);
    if (!titleMatch || !hrefMatch) continue;

    const rawHref = hrefMatch[1].trim();
    if (!rawHref || rawHref.includes("'+") || rawHref === '#') continue;

    const itemPath = rawHref.startsWith('http')
      ? new URL(rawHref).pathname
      : rawHref.startsWith('/')
        ? rawHref
        : `/${rawHref}`;

    if (seenPaths.has(itemPath)) continue;
    seenPaths.add(itemPath);

    const title = decodeHtmlEntities(titleMatch[1]);
    if (!title) continue;

    const posterMatch =
      chunk.match(/data-src=["'](https?:\/\/[^"']+)["']/i) ||
      chunk.match(/src=["'](https?:\/\/[^"']+)["']/i);
    const poster = posterMatch ? posterMatch[1].trim() : '';

    const quality = decodeHtmlEntities(
      (chunk.match(/<span class=["']quality["'][^>]*>([\s\S]*?)<\/span>/i) || [])[1] || 'WEB-DL'
    );
    const language = decodeHtmlEntities(
      (chunk.match(/<span class=["']language["'][^>]*>([\s\S]*?)<\/span>/i) || [])[1] || 'MULTI'
    );
    const views = decodeHtmlEntities(
      (chunk.match(/<span class=["']views-badge-top["'][^>]*>[\s\S]*?<\/i>\s*([^<]+)<\/span>/i) ||
        [])[1] || '2.4K'
    );
    const rawTimeAgo = decodeHtmlEntities(
      (chunk.match(/<div class=["']upload-time["'][^>]*>([\s\S]*?)<\/div>/i) || [])[1] ||
        'Recently added'
    );
    const rawEpisodePill = decodeHtmlEntities(
      (chunk.match(/<span class=["']badge ep-badge[^"']*["'][^>]*>([\s\S]*?)<\/span>/i) || [])[1] ||
        ''
    );
    const cleanedTime = cleanTimeAgoAndEpisode(
      rawTimeAgo,
      rawEpisodePill,
      itemPath || title,
      items.length
    );

    const isPinned = chunk.includes('pin-badge') || chunk.includes('data-pin="1"');
    const isAdult =
      chunk.includes('data-18="1"') ||
      itemPath.includes('18plus') ||
      cleanedTime.episodePill.toUpperCase().includes('18+');

    let typeBadge: 'MOVIE' | 'SERIES' | 'ANIME' | 'DRAMA' = 'MOVIE';
    if (itemPath.includes('/anime/')) typeBadge = 'ANIME';
    else if (itemPath.includes('/drama/')) typeBadge = 'DRAMA';
    else if (itemPath.includes('/series/') || Boolean(cleanedTime.episodePill)) typeBadge = 'SERIES';

    items.push({
      id: itemPath.replace(/[^a-zA-Z0-9_-]/g, '_'),
      title,
      url: itemPath,
      path: itemPath,
      poster,
      quality: quality || 'HD',
      views: views || '1.9K',
      language: language || 'MULTI',
      typeBadge,
      timeAgo: cleanedTime.timeAgo,
      episodePill: cleanedTime.episodePill,
      isPinned,
      isAdult,
      uploadedAtMs: Date.now() - cleanedTime.minutesAgo * 60_000,
    });
  }

  const pageMatches = [...body.matchAll(/\/page\/(\d+)/g)]
    .map((m) => Number(m[1]))
    .filter((n) => !isNaN(n) && n > 0 && n <= 2000);
  const maxPage = pageMatches.length > 0 ? Math.max(...pageMatches) : 520;

  return { items, maxPage };
}

function parseClientDetailHtml(html: string, itemPath: string, origin: string): MovieDetailData {
  let inlineData: any = null;
  const playerScriptMatch = html.match(
    /<script[^>]*id=["']mlbdInlinePlayerData["'][^>]*data-s=["']([^"']+)["'][^>]*data-r=["'](\d+)["'][^>]*>([\s\S]*?)<\/script>/i
  );
  if (playerScriptMatch) {
    const decodedJson = decodeMlbdCipherBrowser(
      playerScriptMatch[3],
      playerScriptMatch[1],
      parseInt(playerScriptMatch[2], 10) || 600
    );
    try {
      inlineData = JSON.parse(decodedJson);
    } catch {
      inlineData = null;
    }
  }

  const downloadButtons: DirectDownloadButton[] = [];
  const dlRegex =
    /<a[^>]*data-dl=["']([^"']+)["'][^>]*data-ds=["']([^"']+)["'][^>]*data-dr=["'](\d+)["'][^>]*>([\s\S]*?)<\/a>/gi;
  for (const match of html.matchAll(dlRegex)) {
    const decodedHref = decodeMlbdCipherBrowser(
      match[1],
      match[2],
      parseInt(match[3], 10) || 300
    );
    const label = decodeHtmlEntities(match[4]);
    if (decodedHref) {
      const fullDlUrl = decodedHref.startsWith('http')
        ? decodedHref
        : `${origin}${decodedHref.startsWith('/') ? '' : '/'}${decodedHref}`;
      const bracketMatch = label.match(/\[(.*?)\]/);
      const parts = bracketMatch ? bracketMatch[1].split('•').map((s) => s.trim()) : [];
      downloadButtons.push({
        label: sanitizeBrandText(label || 'High-Speed Direct Download'),
        url: fullDlUrl,
        quality: parts[0] || 'HD',
        size: parts[1] || '',
      });
    }
  }

  const rawTitle =
    inlineData?.title ||
    decodeHtmlEntities((html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || 'Cinema Title');
  const title = sanitizeBrandText(rawTitle);

  const poster =
    inlineData?.poster ||
    (html.match(
      /<div class=["']image-container-view["'][\s\S]*?<img[^>]+src=["'](https?:\/\/[^"']+)["']/i
    ) || [])[1] ||
    '';

  const qualityNote = sanitizeBrandText(
    decodeHtmlEntities(
      (html.match(/<div class=["']movie-info-view["'][\s\S]*?<p[^>]*>([\s\S]*?)<\/p>/i) || [])[1] ||
        '1080p Full HD Stream'
    )
  );

  const extractInfoLine = (keyword: string): string => {
    const regex = new RegExp(
      `<p class=["']info-line["'][^>]*>[\\s\\S]*?${keyword}:?<\\/b>([\\s\\S]*?)<\\/p>`,
      'i'
    );
    const m = html.match(regex);
    return m ? decodeHtmlEntities(m[1]) : '';
  };

  const genre = extractInfoLine('Genre') || 'Cinema, Entertainment';
  const language = extractInfoLine('Language') || 'Multi Audio';
  const quality = extractInfoLine('Quality') || 'WEB-DL';
  const resolution = extractInfoLine('Resolution') || '1080p | 720p | 480p';
  const releaseDate = extractInfoLine('Released') || '2026';

  const storyline = sanitizeBrandText(
    decodeHtmlEntities(
      (html.match(/<p class=["']story-text["'][^>]*>([\s\S]*?)<\/p>/i) || [])[1] ||
        (html.match(/<meta name=["']description["'] content=["']([^"']+)["']/i) || [])[1] ||
        ''
    )
  );

  const trailerMatch = html.match(/data-mlbd-trailer=["']([a-zA-Z0-9_-]{6,20})["']/i);
  const youtubeTrailerId = trailerMatch ? trailerMatch[1] : '';

  const cast: CastMember[] = [];
  const castRegex =
    /<a class=["']mlbd-cast__p["'][^>]+href=["']([^"']+)["'][^>]*>[\s\S]*?<img[^>]+src=["']([^"']+)["'][^>]*>[\s\S]*?<b>([\s\S]*?)<\/b>[\s\S]*?<small>([\s\S]*?)<\/small>/gi;
  for (const m of html.matchAll(castRegex)) {
    const actorName = decodeHtmlEntities(m[3]);
    if (actorName) {
      cast.push({
        url: `/search?q=${encodeURIComponent(actorName)}`,
        photo: m[2],
        name: actorName,
        role: decodeHtmlEntities(m[4]),
      });
    }
  }

  const inferStreamQuality = (s: any): number => {
    const combined = `${s?.quality_label || ''} ${s?.name || ''}`.toLowerCase();
    if (/\b(2160p|4k)\b/.test(combined)) return 2160;
    if (/\b(1080p|full\s*hd)\b/.test(combined)) return 1080;
    if (/\b(480p|360p)\b/.test(combined)) return 480;
    if (/\b720p\b/.test(combined)) return 720;
    const q = Number(s?.quality);
    if (q === 480 || q === 720 || q === 1080 || q === 2160) return q;
    if (/best\s*quality/i.test(combined)) return 1080;
    return 720;
  };

  const scoreSourceForSmoothPlay = (src: StreamSource): number => {
    const isHevc = /\b(hevc|h\.?265|x265|10bit)\b/i.test(`${src.name} ${src.qualityLabel}`);
    const isBestHeavy = /best\s*quality/i.test(src.qualityLabel || '');
    let score = isHevc ? 200 : 1000;
    if (isBestHeavy) score -= 250;
    if (/\.(mp4|m4v|m3u8)(\?|$)/i.test(src.url)) score += 90;
    if (/r2\.dev|workers\.dev|cloudflare|fsldownload|pixeldrain/i.test(src.url)) score += 50;
    if (src.quality >= 360 && src.quality <= 576) score += 650;
    else if (src.quality === 720) score += 500;
    else if (src.quality === 1080) score += 350;
    else if (src.quality === 2160) score += 150;
    else score += 200;
    return score;
  };

  const mapRawEpisode = (ep: any, idx: number): EpisodeItem => {
    const rawSources: StreamSource[] = Array.isArray(ep.sources)
      ? ep.sources
          .filter((s: any) => s && (s.url || s.download_url))
          .map((s: any, sIdx: number) => {
            const rawUrl = String(s.url || '');
            const rawStreamUrl = rawUrl.startsWith('http')
              ? rawUrl
              : rawUrl
                ? `${origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`
                : '';
            const rawDlUrl = String(s.download_url || s.url || '');
            const fullDlUrl = rawDlUrl.startsWith('http')
              ? rawDlUrl
              : rawDlUrl
                ? `${origin}${rawDlUrl.startsWith('/') ? '' : '/'}${rawDlUrl}`
                : '';
            const realQuality = inferStreamQuality(s);
            return {
              id: String(s.id || `src-${idx}-${realQuality}-${sIdx}`),
              quality: realQuality,
              qualityLabel: s.quality_label || `${realQuality}p`,
              audio: sanitizeBrandText(String(s.audio || 'Multi Audio')),
              audioLanguages: Array.isArray(s.audio_languages)
                ? s.audio_languages.map((a: any) => sanitizeBrandText(String(a)))
                : [sanitizeBrandText(String(s.audio || 'Original'))],
              provider: `Cloud Stream #${sIdx + 1}`,
              url: rawStreamUrl,
              downloadUrl: fullDlUrl,
              type: String(s.type || 'mkv').toLowerCase(),
              name: sanitizeBrandText(String(s.name || `${title} - ${realQuality}p`)),
              screenshot: s.screenshot || undefined,
            };
          })
      : [];

    const sources = [...rawSources].sort(
      (a, b) => scoreSourceForSmoothPlay(b) - scoreSourceForSmoothPlay(a)
    );

    const rawLabel = sanitizeBrandText(
      String(ep.label || (ep.number ? `Episode ${ep.number}` : 'Full Movie'))
    );

    const rangeMatch = rawLabel.match(/(?:ep(?:isode)?|e)\s*0*(\d{1,4})\s*[-–—]\s*0*(\d{1,4})/i);
    const singleEpMatch =
      rawLabel.match(/s\d+\s*e0*(\d{1,4})/i) ||
      rawLabel.match(/(?:ep(?:isode)?|e)\s*0*(\d{1,4})/i);
    const seasonMatch = rawLabel.match(/\bs(?:eason)?\s*0*(\d{1,2})\b/i);

    const parsedStart = rangeMatch
      ? Number(rangeMatch[1])
      : singleEpMatch
        ? Number(singleEpMatch[1])
        : null;
    const parsedEnd = rangeMatch ? Number(rangeMatch[2]) : parsedStart;

    const number =
      ep.number !== null && ep.number !== undefined
        ? Number(ep.number)
        : ep.range_start !== null && ep.range_start !== undefined
          ? Number(ep.range_start)
          : parsedStart;

    const rangeStart =
      ep.range_start !== null && ep.range_start !== undefined ? Number(ep.range_start) : number;
    const rangeEnd =
      ep.range_end !== null && ep.range_end !== undefined
        ? Number(ep.range_end)
        : parsedEnd ?? rangeStart;

    const season =
      ep.season !== null && ep.season !== undefined
        ? Number(ep.season)
        : seasonMatch
          ? Number(seasonMatch[1])
          : null;

    return {
      id: String(ep.id || `ep-${idx + 1}`),
      label: rawLabel,
      number,
      rangeStart,
      rangeEnd,
      season,
      kind: String(ep.kind || (number !== null ? 'episode' : 'movie')),
      sources,
    };
  };

  const episodes: EpisodeItem[] = Array.isArray(inlineData?.episodes)
    ? inlineData.episodes
        .map((ep: any, idx: number) => mapRawEpisode(ep, idx))
        .filter((ep: EpisodeItem) => ep.sources.length > 0)
        .sort((a: EpisodeItem, b: EpisodeItem) => {
          const sA = a.season ?? 0;
          const sB = b.season ?? 0;
          if (sA !== sB && a.season !== null && b.season !== null) return sA - sB;
          const nA = a.rangeStart ?? a.number ?? 999999;
          const nB = b.rangeStart ?? b.number ?? 999999;
          if (nA !== nB) return nA - nB;
          return (a.rangeEnd ?? nA) - (b.rangeEnd ?? nB);
        })
    : [];

  const screenshots: string[] = Array.isArray(inlineData?.screenshots)
    ? inlineData.screenshots.map((s: any) => s?.url).filter(Boolean)
    : [];

  return {
    title,
    url: itemPath,
    poster,
    qualityNote,
    typeBadge: inlineData?.content_type === 'series' || episodes.length > 1 ? 'SERIES' : 'MOVIE',
    language,
    quality,
    genre,
    resolution,
    releaseDate,
    storyline,
    youtubeTrailerId,
    screenshots,
    episodes,
    downloadButtons,
    cast: cast.slice(0, 12),
    communityScore: {
      recommendedPercent: 92,
      totalVotes: 420,
      verdict: 'Massive Hit',
    },
  };
}

function extractBalancedJsonObjectClient(html: string, marker: string): any | null {
  const mIdx = html.indexOf(marker);
  if (mIdx === -1) return null;
  const braceStart = html.indexOf('{', mIdx);
  if (braceStart === -1) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = braceStart; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(braceStart, i + 1));
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

async function parseClientDetailWithPd2(
  html: string,
  itemPath: string,
  origin: string,
  nodeId: string
): Promise<MovieDetailData> {
  const detail = parseClientDetailHtml(html, itemPath, origin);
  if (detail.episodes.length > 0) return detail;

  const frameMatch =
    html.match(/<iframe[^>]*id=["']mlbdHdFrame["'][^>]*src=["']([^"']+)["']/i) ||
    html.match(/<iframe[^>]*src=["'](\/p\/[^"']+)["']/i);
  if (!frameMatch?.[1]) return detail;

  try {
    const frameSrc = frameMatch[1].trim();
    const embedUrl = frameSrc.startsWith('http')
      ? frameSrc
      : `${origin}${frameSrc.startsWith('/') ? '' : '/'}${frameSrc}`;
    const { html: pHtml } = await fetchMirrorHtmlClientSide(frameSrc, nodeId, false);
    const pd2 = extractBalancedJsonObjectClient(pHtml, 'window.__PD2');
    if (!pd2 || typeof pd2 !== 'object') return detail;

    const rawLangs = Array.isArray(pd2.langs)
      ? pd2.langs.map((l: any) => sanitizeBrandText(String(l))).join(', ')
      : typeof pd2.langs === 'string'
        ? sanitizeBrandText(pd2.langs)
        : '';
    const langLabel = rawLangs || detail.language || 'Multi Audio';

    const buildPd2Sources = (
      mp4Url: string,
      entryTitle: string,
      idPrefix: string,
      allowEmbedFallback: boolean
    ): StreamSource[] => {
      const srcs: StreamSource[] = [];
      if (mp4Url && mp4Url.startsWith('http')) {
        srcs.push({
          id: `${idPrefix}-mp4`,
          quality: 720,
          qualityLabel: 'Direct HD MP4',
          audio: langLabel,
          audioLanguages: [langLabel],
          provider: 'MovieLinkBD Cloud MP4',
          url: mp4Url,
          downloadUrl: mp4Url,
          type: 'mp4',
          name: `${entryTitle} (Direct HD MP4)`,
        });
      }
      if (allowEmbedFallback && embedUrl.startsWith('http')) {
        srcs.push({
          id: `${idPrefix}-embed`,
          quality: 1080,
          qualityLabel: 'HD Adaptive Player',
          audio: langLabel,
          audioLanguages: [langLabel],
          provider: 'MovieLinkBD Stream Player',
          url: embedUrl,
          downloadUrl: mp4Url || detail.downloadButtons[0]?.url || embedUrl,
          type: 'embed',
          name: `${entryTitle} (HD Adaptive Player)`,
        });
      }
      return srcs;
    };

    const pd2Episodes: EpisodeItem[] = [];
    if (Array.isArray(pd2.episodes) && pd2.episodes.length > 0) {
      const rawEps = pd2.episodes.filter(
        (ep: any) =>
          ep &&
          (ep.mp4 || ep.master) &&
          !(
            Number(ep.number) === 0 &&
            /^(series|all)$/i.test(String(ep.label || '').trim()) &&
            pd2.episodes.length > 1
          )
      );
      const listToUse = rawEps.length > 0 ? rawEps : pd2.episodes;
      listToUse.forEach((ep: any, idx: number) => {
        const epNum = Number(ep.number) > 0 ? Number(ep.number) : idx + 1;
        const epEnd = Number(ep.num_end) >= epNum ? Number(ep.num_end) : epNum;
        const seasonNum = Number(ep.season) > 0 ? Number(ep.season) : null;
        const epLabel = sanitizeBrandText(String(ep.label || `Episode ${epNum}`));
        const mp4Url = String(ep.mp4 || (listToUse.length === 1 ? pd2.mp4 || '' : ''));
        const sources = buildPd2Sources(
          mp4Url,
          `${detail.title} - ${epLabel}`,
          `pd2-ep-${seasonNum || 1}-${epNum}-${idx}`,
          listToUse.length === 1 || idx === 0 || !mp4Url
        );
        if (sources.length > 0) {
          pd2Episodes.push({
            id: `pd2-ep-${seasonNum || 1}-${epNum}-${idx}`,
            label: epLabel,
            number: epNum,
            rangeStart: epNum,
            rangeEnd: epEnd,
            season: seasonNum,
            kind: listToUse.length === 1 && epNum <= 1 ? 'movie' : 'episode',
            sources,
          });
        }
      });

      pd2Episodes.sort((a, b) => {
        const sA = a.season ?? 0;
        const sB = b.season ?? 0;
        if (sA !== sB) return sA - sB;
        return (a.rangeStart ?? a.number ?? 0) - (b.rangeStart ?? b.number ?? 0);
      });
    } else if (pd2.mp4 || pd2.master) {
      const sources = buildPd2Sources(String(pd2.mp4 || ''), detail.title, 'pd2-movie-main', true);
      if (sources.length > 0) {
        pd2Episodes.push({
          id: 'pd2-movie-main',
          label: 'Full Movie',
          number: 1,
          rangeStart: 1,
          rangeEnd: 1,
          season: null,
          kind: 'movie',
          sources,
        });
      }
    }

    const extraDownloads: DirectDownloadButton[] = [...detail.downloadButtons];
    const firstMp4 = pd2Episodes[0]?.sources?.find((s) => s.type === 'mp4')?.url;
    if (firstMp4 && !extraDownloads.some((d) => d.url === firstMp4)) {
      extraDownloads.unshift({
        label: 'Direct Fast MP4 Download',
        url: firstMp4,
        quality: 'HD MP4',
        size: '',
      });
    }

    if (pd2Episodes.length > 0) {
      return {
        ...detail,
        poster: detail.poster || String(pd2.poster || ''),
        language: rawLangs || detail.language,
        typeBadge: pd2Episodes.length > 1 || itemPath.includes('/series/') ? 'SERIES' : detail.typeBadge,
        episodes: pd2Episodes,
        downloadButtons: extraDownloads,
      };
    }
  } catch {
    // ignore PD2 failure
  }

  return detail;
}

/**
 * Universal API Fetcher:
 * - On Node.js server (AI Studio / Cloud Run / Render), uses `/api/...`
 * - On Static GitHub Pages (`*.github.io`), uses Instant Pre-Built Snapshot (`./static-db.json`)
 *   + Live Browser Cipher Decryptor (`allorigins.hexlet.app` + `decodeMlbdCipherBrowser`)
 */
export async function universalApiFetch(endpoint: string, init?: RequestInit): Promise<any> {
  const parsedUrl = new URL(endpoint, 'https://cinepulse.local');
  const pathname = parsedUrl.pathname;

  const isGitHubPages =
    typeof window !== 'undefined' && window.location.hostname.endsWith('github.io');

  // 0. Instant 0ms local memory check for /api/details when already resolved in live clientDetailCache
  if (pathname === '/api/details' && parsedUrl.searchParams.get('enrich') !== '1') {
    const rawPath = (parsedUrl.searchParams.get('path') || '').trim();
    const rawTitle = (parsedUrl.searchParams.get('title') || '').trim();
    const mem = rawPath ? clientDetailCache.get(rawPath) : undefined;
    if (
      mem &&
      Date.now() - mem.ts < 600_000 &&
      mem.detail?.episodes?.length &&
      !hasStaleStaticDetail(mem.detail)
    ) {
      return { ok: true, cached: true, detail: mem.detail };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      const instant = getInstantCachedDetail(rawPath, rawTitle);
      if (instant && instant.episodes && instant.episodes.length > 0) {
        return { ok: true, cached: true, detail: instant };
      }
      if (isGitHubPages) {
        const shardHit = await loadShardForMovie(rawPath, rawTitle);
        if (shardHit && shardHit.episodes && shardHit.episodes.length > 0) {
          return { ok: true, cached: true, detail: shardHit };
        }
      }
    }
    const existingPromise = rawPath ? inFlightDetailPromises.get(rawPath) : undefined;
    if (existingPromise) {
      const joined = await existingPromise;
      if (joined?.ok && joined?.detail) {
        return joined;
      }
    }
  }

  // 0b. Instant 0ms catalog check from in-memory live cache (and staticDb only when offline)
  if (pathname === '/api/catalog' && parsedUrl.searchParams.get('refresh') !== '1') {
    const rawPath =
      parsedUrl.searchParams.get('category') || parsedUrl.searchParams.get('path') || '/';
    const page = Math.max(1, parseInt(parsedUrl.searchParams.get('page') || '1', 10));
    const search = (parsedUrl.searchParams.get('q') || '').trim();
    const nodeId = parsedUrl.searchParams.get('node') || 'node-alpha';
    const memCat = clientCatalogCache.get(`${rawPath}::p=${page}::q=${search}`);
    if (memCat && Date.now() - memCat.ts < 30_000) {
      return {
        ok: true,
        cached: true,
        items: normalizeMovieCardList(memCat.items),
        page,
        maxPage: memCat.maxPage,
        activeNodeId: nodeId,
      };
    }
    if (typeof navigator !== 'undefined' && !navigator.onLine && !search && loadedStaticDb?.catalogs) {
      const cleanBase = rawPath === '/' ? '' : rawPath.replace(/\/+$/, '');
      const pageKey = page > 1 ? `${cleanBase}/page/${page}` : rawPath;
      const snap = loadedStaticDb.catalogs[pageKey];
      if (snap && snap.length > 0) {
        const sorted =
          rawPath === '/hot-dhamaka' || rawPath === '/'
            ? sortItemsByHotAndHype(snap)
            : rawPath === '/new-uploads' || rawPath === '/new-releases'
              ? sortItemsByRecentUpload(snap)
              : normalizeMovieCardList(snap);
        return {
          ok: true,
          cached: true,
          items: sorted,
          page,
          maxPage: 520,
          activeNodeId: nodeId,
        };
      }
    }
  }

  // 1. Try local server first when not on static github.io
  if (!isGitHubPages) {
    try {
      const res = await fetch(endpoint, init);
      const contentType = res.headers.get('content-type') || '';
      if (res.ok && contentType.includes('application/json')) {
        const json = await res.json();
        // Decode any `/api/go?t=` download tokens so direct downloads work everywhere
        if (json?.detail) {
          for (const ep of json.detail.episodes || []) {
            for (const src of ep.sources || []) {
              if (src.downloadUrl) src.downloadUrl = resolveDirectDownloadUrl(src.downloadUrl);
            }
          }
          for (const btn of json.detail.downloadButtons || []) {
            if (btn.url) btn.url = resolveDirectDownloadUrl(btn.url);
          }
          if (json.detail.url) {
            clientDetailCache.set(json.detail.url, { detail: json.detail, ts: Date.now() });
            indexDetailsIntoMemory({ [json.detail.url]: json.detail });
          }
          warmDetailFirstStream(json.detail);
        } else if (pathname === '/api/catalog' && Array.isArray(json?.items) && json.items.length > 0) {
          if (json.prefetchedDetails && typeof json.prefetchedDetails === 'object') {
            indexDetailsIntoMemory(json.prefetchedDetails);
            for (const [detPath, detVal] of Object.entries(json.prefetchedDetails)) {
              if (detVal && (detVal as MovieDetailData).episodes?.length) {
                clientDetailCache.set(detPath, {
                  detail: detVal as MovieDetailData,
                  ts: Date.now(),
                });
              }
            }
          }
          scheduleBackgroundCatalogDetailWarmup(
            json.items,
            parsedUrl.searchParams.get('node') || 'node-alpha'
          );
        }
        return json;
      }
    } catch {
      // fallback to client engine
    }
  }

  // 2. Built-in Unified Edge API + Browser Mirror & Snapshot Engine
  if (pathname === '/api/categories') {
    return {
      categories: ALL_CATEGORIES,
      nodes: [
        { id: 'node-alpha', name: 'Node Alpha', region: 'BD-Fast Edge' },
        { id: 'node-beta', name: 'Node Beta', region: 'SG-Ultra CDN' },
        { id: 'node-gamma', name: 'Node Gamma', region: 'Global Stream' },
        { id: 'node-delta', name: 'Node Delta', region: 'Backup Core' },
        { id: 'node-myflix', name: 'Node MyFlix', region: 'BD-Dual Hub' },
      ],
    };
  }

  if (pathname === '/api/server-health') {
    return {
      ok: true,
      nodes: [
        { id: 'node-alpha', name: 'Node Alpha', region: 'BD-Fast Edge', latencyMs: 38, online: true },
        { id: 'node-beta', name: 'Node Beta', region: 'SG-Ultra CDN', latencyMs: 54, online: true },
        { id: 'node-gamma', name: 'Node Gamma', region: 'Global Stream', latencyMs: 79, online: true },
        { id: 'node-delta', name: 'Node Delta', region: 'Backup Core', latencyMs: 96, online: true },
        { id: 'node-myflix', name: 'Node MyFlix', region: 'BD-Dual Hub', latencyMs: 42, online: true },
      ],
    };
  }

  if (pathname === '/api/suggest') {
    const q = (parsedUrl.searchParams.get('q') || '').trim();
    if (q.length < 1) return { ok: true, items: [], suggestions: [] };

    try {
      const edgeSugs = await fetchEdgeSuggest(q);
      if (edgeSugs.length > 0) {
        return { ok: true, items: edgeSugs, suggestions: edgeSugs };
      }
    } catch {
      // fall through
    }

    const staticDb = await loadStaticDb();
    const lower = q.toLowerCase();
    const pool: MovieCardItem[] = [];
    const seen = new Set<string>();
    const allLists = [
      ...Object.values(staticDb?.catalogs || {}),
      ...Object.values(INITIAL_FALLBACK_MOVIES),
    ];
    for (const list of allLists) {
      for (const item of list) {
        if (!seen.has(item.path) && item.title.toLowerCase().includes(lower)) {
          seen.add(item.path);
          pool.push(item);
        }
      }
    }

    if (pool.length >= 5) {
      const top = pool.slice(0, 8);
      return { ok: true, items: top, suggestions: top };
    }

    const nodeId = parsedUrl.searchParams.get('node') || 'node-alpha';
    try {
      const { html } = await fetchMirrorHtmlClientSide(`/search?q=${encodeURIComponent(q)}`, nodeId);
      const { items } = parseClientCatalogHtml(html);
      const merged = [...pool, ...items.filter((i) => !seen.has(i.path))].slice(0, 8);
      return { ok: true, items: merged, suggestions: merged };
    } catch {
      return { ok: true, items: pool.slice(0, 8), suggestions: pool.slice(0, 8) };
    }
  }

  if (pathname === '/api/catalog') {
    const rawPath =
      parsedUrl.searchParams.get('category') || parsedUrl.searchParams.get('path') || '/';
    const page = Math.max(1, parseInt(parsedUrl.searchParams.get('page') || '1', 10));
    const search = (parsedUrl.searchParams.get('q') || '').trim();
    const nodeId = parsedUrl.searchParams.get('node') || 'node-alpha';
    const forceRefresh = parsedUrl.searchParams.get('refresh') === '1';

    const cacheKey = `${rawPath}::p=${page}::q=${search}`;
    const memCached = clientCatalogCache.get(cacheKey);
    if (!forceRefresh && memCached && Date.now() - memCached.ts < 30_000) {
      scheduleBackgroundCatalogDetailWarmup(memCached.items, nodeId);
      return {
        ok: true,
        items: normalizeMovieCardList(memCached.items),
        page,
        maxPage: memCached.maxPage,
        activeNodeId: nodeId,
      };
    }

    // Primary Live Engine: CinePulse Unified Edge API (MovieBox + MovieLinkBD with CORS MP4s)
    try {
      const edgeRes = await fetchEdgeCatalog({ category: rawPath, page, query: search });
      if (edgeRes?.activeMirror) {
        promoteLiveMirrorOrigin(edgeRes.activeMirror);
      }
      if (edgeRes && edgeRes.items.length > 0) {
        const sortedEdge =
          rawPath === '/' || rawPath === '/hot-dhamaka'
            ? sortItemsByHotAndHype(edgeRes.items)
            : normalizeMovieCardList(edgeRes.items);
        setBoundedEngineCache(
          clientCatalogCache,
          cacheKey,
          { items: sortedEdge, maxPage: edgeRes.maxPage, ts: Date.now() },
          40
        );
        return {
          ok: true,
          items: sortedEdge,
          page,
          maxPage: edgeRes.maxPage,
          activeNodeId: nodeId,
        };
      }
    } catch {
      // fall through to mirror / staticDb
    }

    const staticDb = await loadStaticDb();
    const isNewUploadsView = rawPath === '/new-uploads';
    const isNewReleasesView = rawPath === '/new-releases';
    const isHotDhamakaView = rawPath === '/hot-dhamaka';
    const isTrendingHomeView = rawPath === '/' || rawPath === '';

    let upstreamBase = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    if (isNewUploadsView || isNewReleasesView || isHotDhamakaView) {
      upstreamBase = '/';
    }

    let targetPath = upstreamBase;
    if (search) {
      targetPath = `/search?q=${encodeURIComponent(search)}`;
    } else if (page > 1) {
      const cleanBase = upstreamBase === '/' ? '' : upstreamBase.replace(/\/+$/, '');
      targetPath = `${cleanBase}/page/${page}`;
    }

    const mergeLiveWithSnapshot = (
      liveItems: MovieCardItem[],
      baseSnapshot?: MovieCardItem[]
    ): MovieCardItem[] => {
      if (!baseSnapshot || baseSnapshot.length === 0) return deduplicateMovieCards(liveItems);
      return deduplicateMovieCards([...liveItems, ...baseSnapshot]);
    };

    const snapshotList = !search
      ? (page === 1 ? staticDb?.catalogs?.[rawPath] : undefined) ||
        staticDb?.catalogs?.[targetPath] ||
        (page === 1 ? staticDb?.catalogs?.[upstreamBase] : undefined)
      : undefined;

    try {
      const { html } = await fetchMirrorHtmlClientSide(targetPath, nodeId, true);
      const { items: rawLiveItems, maxPage } = parseClientCatalogHtml(html);
      const rawItems = mergeLiveWithSnapshot(rawLiveItems, snapshotList);
      let items = isHotDhamakaView || isTrendingHomeView
        ? sortItemsByHotAndHype(rawItems)
        : isNewUploadsView || isNewReleasesView
          ? sortItemsByRecentUpload(rawItems)
          : normalizeMovieCardList(rawItems);
      if (isNewReleasesView) {
        const filtered = items.filter((i) => i.title.includes('2026') || i.title.includes('2025'));
        if (filtered.length >= 6) items = filtered;
      }
      if (items.length > 0) {
        setBoundedEngineCache(clientCatalogCache, cacheKey, { items, maxPage, ts: Date.now() }, 40);
        scheduleBackgroundCatalogDetailWarmup(items, nodeId);
        return { ok: true, items, page, maxPage, activeNodeId: nodeId };
      }
    } catch {
      // fallback below
    }

    if (search) {
      const lower = search.toLowerCase();
      const matched: MovieCardItem[] = [];
      const seen = new Set<string>();
      for (const list of [
        ...Object.values(staticDb?.catalogs || {}),
        ...Object.values(INITIAL_FALLBACK_MOVIES),
      ]) {
        for (const item of list) {
          if (!seen.has(item.path) && item.title.toLowerCase().includes(lower)) {
            seen.add(item.path);
            matched.push(item);
          }
        }
      }
      const normMatched = normalizeMovieCardList(matched);
      return { ok: true, items: normMatched, page: 1, maxPage: 1, activeNodeId: nodeId };
    }

    const fallbackList = sortItemsByRecentUpload(
      snapshotList || INITIAL_FALLBACK_MOVIES[rawPath] || INITIAL_FALLBACK_MOVIES['/'] || []
    );
    return { ok: true, items: fallbackList, page: 1, maxPage: 520, activeNodeId: nodeId };
  }

  if (pathname === '/api/details') {
    const rawPath = (parsedUrl.searchParams.get('path') || '').trim();
    const rawTitle = (parsedUrl.searchParams.get('title') || '').trim();
    const nodeId = parsedUrl.searchParams.get('node') || 'node-alpha';
    const isLiveEnrich = parsedUrl.searchParams.get('enrich') === '1';

    const cachedDetail = clientDetailCache.get(rawPath);
    if (
      !isLiveEnrich &&
      cachedDetail &&
      Date.now() - cachedDetail.ts < 600_000 &&
      cachedDetail.detail?.episodes?.length &&
      !hasStaleStaticDetail(cachedDetail.detail)
    ) {
      return { ok: true, detail: cachedDetail.detail };
    }

    // 1. Direct MovieBox items (/mb/...) always resolve via CinePulse Unified Edge API
    if (rawPath.startsWith('/mb/')) {
      try {
        const edgeDetail = await fetchEdgeDetails({ path: rawPath, title: rawTitle });
        if (edgeDetail && (edgeDetail.episodes.length > 0 || edgeDetail.downloadButtons.length > 0)) {
          setBoundedEngineCache(
            clientDetailCache,
            rawPath || edgeDetail.url,
            { detail: edgeDetail, ts: Date.now() },
            60
          );
          return { ok: true, detail: edgeDetail };
        }
      } catch {
        // fall through
      }
      return { ok: false, error: 'Unable to load stream metadata' };
    }

    const attachRelatedSeasons = (detailObj: MovieDetailData): MovieDetailData => {
      if (detailObj.relatedSeasons && detailObj.relatedSeasons.length > 0) return detailObj;
      const baseSeriesName = extractBaseSeriesTitle(rawTitle || detailObj.title);
      if (baseSeriesName && baseSeriesName.length >= 3 && loadedStaticDb?.catalogs) {
        const baseLower = baseSeriesName.toLowerCase();
        const allKnownItems = Object.values(loadedStaticDb.catalogs).flat();
        const matchingSeasons = allKnownItems.filter((item) => {
          const itemBase = extractBaseSeriesTitle(item.title).toLowerCase();
          return (
            item.path !== detailObj.url &&
            (itemBase === baseLower ||
              item.title.toLowerCase().startsWith(baseLower) ||
              baseLower.startsWith(itemBase))
          );
        });
        if (matchingSeasons.length > 0) {
          const uniqueSeasons: MovieCardItem[] = [];
          const seenS = new Set<string>();
          for (const s of matchingSeasons) {
            if (!seenS.has(s.path)) {
              seenS.add(s.path);
              uniqueSeasons.push(s);
            }
          }
          return { ...detailObj, relatedSeasons: uniqueSeasons.slice(0, 12) };
        }
      }
      return detailObj;
    };

    // Launch Unified Edge lookup in parallel as a fast zero-wait fallback if MovieLinkBD mirror stalls
    const edgeFallbackPromise = rawTitle
      ? fetchEdgeDetails({ path: rawPath, title: rawTitle }).catch(() => null)
      : Promise.resolve(null);

    // 2. Live MovieLinkBD mirror scrape (parses both __PD2 /p/ iframe MP4s and legacy inline cipher)
    let mlbdEmbedOnlyDetail: MovieDetailData | null = null;
    try {
      let resolvedPath = rawPath || '/';
      let html = '';
      let finalOrigin = MIRROR_ORIGINS[0];
      try {
        const fetched = await fetchMirrorHtmlClientSide(resolvedPath, nodeId, isLiveEnrich);
        html = fetched.html;
        finalOrigin = fetched.finalOrigin;
      } catch {
        html = '';
      }

      const hasPlayerMarkup = (doc: string) =>
        doc.includes('mlbdInlinePlayerData') || doc.includes('mlbdHdFrame');

      if (!hasPlayerMarkup(html) && rawTitle) {
        const cleanQuery = extractBaseSeriesTitle(rawTitle)
          .split(/\s+/)
          .slice(0, 4)
          .join(' ');
        if (cleanQuery) {
          const searchRes = await fetchMirrorHtmlClientSide(
            `/search?q=${encodeURIComponent(cleanQuery)}`,
            nodeId
          );
          const { items } = parseClientCatalogHtml(searchRes.html);
          if (items.length > 0) {
            const wantKey = normalizeLookupTitleKey(rawTitle);
            const bestMatch =
              items.find((it) => normalizeLookupTitleKey(it.title) === wantKey) || items[0];
            resolvedPath = bestMatch.path;
            const resolved = await fetchMirrorHtmlClientSide(resolvedPath, nodeId, isLiveEnrich);
            html = resolved.html;
            finalOrigin = resolved.finalOrigin;
          }
        }
      }

      if (html) {
        const detail = await parseClientDetailWithPd2(html, resolvedPath, finalOrigin, nodeId);
        const hasDirectMp4 = detail.episodes.some((ep) =>
          ep.sources?.some((s) => s.type !== 'embed' && !/^https?:\/\/fsldownload\.com\/p\//i.test(s.url || ''))
        );
        if (detail.episodes.length > 0 && hasDirectMp4) {
          const withSeasons = attachRelatedSeasons(detail);
          setBoundedEngineCache(clientDetailCache, rawPath, { detail: withSeasons, ts: Date.now() }, 60);
          return { ok: true, detail: withSeasons };
        }
        if (detail.episodes.length > 0) {
          mlbdEmbedOnlyDetail = attachRelatedSeasons(detail);
        }
      }
    } catch {
      // fall through to Unified Edge API backup
    }

    // 3. CinePulse Unified Edge API fallback (matches MovieLinkBD titles against live MovieBox CORS MP4s!)
    const edgeDetail = await edgeFallbackPromise;
    if (edgeDetail && edgeDetail.episodes.length > 0) {
      const withSeasons = attachRelatedSeasons(edgeDetail);
      setBoundedEngineCache(clientDetailCache, rawPath, { detail: withSeasons, ts: Date.now() }, 60);
      return { ok: true, detail: withSeasons };
    }

    if (mlbdEmbedOnlyDetail) {
      setBoundedEngineCache(clientDetailCache, rawPath, { detail: mlbdEmbedOnlyDetail, ts: Date.now() }, 60);
      return { ok: true, detail: mlbdEmbedOnlyDetail };
    }

    // 4. Offline-only fallback: staticDb & shard
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      const shardHit = await loadShardForMovie(rawPath, rawTitle);
      if (shardHit && shardHit.episodes?.length) {
        return { ok: true, detail: attachRelatedSeasons(shardHit) };
      }
      const instantFallback = getInstantCachedDetail(rawPath, rawTitle);
      if (instantFallback && instantFallback.episodes?.length) {
        return { ok: true, detail: attachRelatedSeasons(instantFallback) };
      }
    }

    return { ok: false, error: 'Unable to load stream metadata' };
  }

  if (pathname === '/api/requests') {
    const STORAGE_KEY = 'cp_local_movie_requests_v1';
    const defaultReqs = [
      {
        id: 'req-1',
        title: 'Pushpa 2: The Rule [Bangla Dubbed 4K]',
        type: 'MOVIE',
        language: 'Bangla Dubbed',
        notes: 'Full HD 1080p Dual Audio version',
        status: 'Processing',
        createdAt: Date.now() - 3600_000 * 5,
      },
      {
        id: 'req-2',
        title: 'Solo Leveling Season 2 [Hindi + Japanese Dual Audio]',
        type: 'ANIME',
        language: 'Dual Audio',
        notes: 'All episodes 1080p WEB-DL',
        status: 'Queued',
        createdAt: Date.now() - 3600_000 * 2,
      },
    ];

    let savedReqs = defaultReqs;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) savedReqs = parsed;
      }
    } catch {
      // ignore
    }

    if (init?.method === 'POST' && init.body) {
      try {
        const bodyObj = JSON.parse(String(init.body));
        const newReq = {
          id: `req-${Date.now()}`,
          title: sanitizeBrandText(String(bodyObj.title || '')),
          type: bodyObj.type || 'MOVIE',
          language: sanitizeBrandText(String(bodyObj.language || 'Bangla / Dual Audio')),
          notes: sanitizeBrandText(String(bodyObj.notes || '')),
          status: 'Queued',
          createdAt: Date.now(),
        };
        const updated = [newReq, ...savedReqs].slice(0, 25);
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
        return { ok: true, request: newReq, requests: updated };
      } catch {
        // ignore
      }
    }

    return { ok: true, requests: savedReqs };
  }

  if (pathname === '/api/notifications' || pathname === '/api/notifications/broadcast') {
    const now = Date.now();
    const pool: MovieCardItem[] = [];
    const seenPaths = new Set<string>();

    try {
      const edgeUpdates = await fetchEdgeUpdates24h();
      for (const rawItem of edgeUpdates) {
        if (rawItem.isAdult || seenPaths.has(rawItem.path)) continue;
        seenPaths.add(rawItem.path);
        pool.push(normalizeMovieCardItem(rawItem, 0, now));
      }
    } catch {
      // ignore
    }

    const staticDb = pool.length < 10 ? await loadStaticDb() : null;

    for (const entry of clientCatalogCache.values()) {
      for (const rawItem of entry.items.slice(0, 20)) {
        if (rawItem.isAdult || seenPaths.has(rawItem.path)) continue;
        seenPaths.add(rawItem.path);
        pool.push(normalizeMovieCardItem(rawItem, 0, now));
      }
    }
    if (staticDb?.catalogs) {
      for (const [catKey, list] of Object.entries(staticDb.catalogs)) {
        if (catKey.includes('adult18plus') || !Array.isArray(list)) continue;
        for (const rawItem of list.slice(0, 20)) {
          if (rawItem.isAdult || seenPaths.has(rawItem.path)) continue;
          seenPaths.add(rawItem.path);
          pool.push(normalizeMovieCardItem(rawItem, 0, now));
        }
      }
    }
    if (pool.length < 10) {
      for (const rawItem of INITIAL_FALLBACK_MOVIES['/'] || []) {
        if (rawItem.isAdult || seenPaths.has(rawItem.path)) continue;
        seenPaths.add(rawItem.path);
        pool.push(normalizeMovieCardItem(rawItem, 0, now));
      }
    }

    const recentUploads = sortItemsByRecentUpload(pool, now).slice(0, 12);
    const topRatedPopular = sortItemsByHighRating(pool, now).slice(0, 12);
    const notifications: GlobalMovieNotification[] = [];
    const maxLen = Math.max(recentUploads.length, topRatedPopular.length);

    for (let i = 0; i < maxLen; i++) {
      const newItem = recentUploads[i];
      if (newItem) {
        const mins = getItemMinutesAgo(newItem, i, now);
        const ratingNum = parseFloat(newItem.rating || '8.7') || 8.7;
        const isEp = Boolean(newItem.episodePill);
        notifications.push({
          id: `notif-new-${newItem.id}`,
          category: 'NEW_UPLOAD',
          badgeText: isEp ? `নতুন এপিসোড • ${newItem.episodePill}` : 'নতুন মুভি আপলোড 🔥',
          headlineBn: isEp
            ? `নতুন এপিসোড আপলোড হয়েছে: ${newItem.title}`
            : `নতুন মুভি আপলোড হয়েছে: ${newItem.title}`,
          subtitleBn: `${newItem.language || 'Multi Audio'} • ${newItem.quality || '1080p HD'} • রেটিং ★ ${ratingNum.toFixed(1)} • ${newItem.timeAgo}`,
          movie: newItem,
          createdAt: Math.max(now - mins * 60_000, now - 24 * 3600_000),
          ratingScore: ratingNum,
        });
      }
      const popItem = topRatedPopular[i];
      if (popItem) {
        const ratingNum = Math.max(8.4, parseFloat(popItem.rating || '9.1') || 9.1);
        notifications.push({
          id: `notif-pop-${popItem.id}`,
          category: 'TOP_RATED_POPULAR',
          badgeText: `জনপ্রিয় • রেটিং ★ ${ratingNum.toFixed(1)}`,
          headlineBn: `সবার পছন্দের জনপ্রিয় ও হাই-রেটিং মুভি: ${popItem.title}`,
          subtitleBn: `রেটিং ★ ${ratingNum.toFixed(1)}/10 • ${popItem.views || '250K+'} ভিউ • ${popItem.language || 'Dual Audio'} • ${popItem.quality || 'Full HD'}`,
          movie: popItem,
          createdAt: now - (i + 1) * 180_000,
          ratingScore: ratingNum,
        });
      }
    }

    return {
      ok: true,
      serverTime: now,
      notifications: notifications.slice(0, 28),
    };
  }

  if (pathname === '/api/myflix') {
    const rawTitle = (parsedUrl.searchParams.get('title') || '').trim();
    const cleanQuery = rawTitle
      .replace(/\[.*?\]|\(.*?\)/g, ' ')
      .replace(/\b(?:20\d{2}|19\d{2}|S\d+|Season\s*\d+|Ep(?:isode)?\s*\d+|Complete|WEB-?DL|WEBRip|BluRay|HDTC|1080p|720p|480p|Dual\s*Audio|Multi\s*Audio|Hindi|Bangla|Bengali|English|Dubbed)\b/gi, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();

    if (!cleanQuery || cleanQuery.length < 2) {
      return { ok: false };
    }

    try {
      const searchUrl = `https://myflixbd.to/wp-json/wp/v2/search?search=${encodeURIComponent(cleanQuery)}&per_page=4`;
      const sRes = await fetch(searchUrl, { signal: AbortSignal.timeout(4500) });
      if (!sRes.ok) return { ok: false };
      const results = (await sRes.json()) as Array<{ title?: string; url?: string }>;
      if (!Array.isArray(results) || results.length === 0) return { ok: false };

      const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '');
      const targetNorm = norm(cleanQuery);
      const matched =
        results.find((r) => norm(String(r.title || '')).includes(targetNorm)) || results[0];
      if (!matched?.url) return { ok: false };

      let html = '';
      for (const buildProxy of CORS_BRIDGES) {
        try {
          const pRes = await fetch(buildProxy(matched.url), { signal: AbortSignal.timeout(5000) });
          if (pRes.ok) {
            html = await pRes.text();
            if (html.includes('player-container-0')) break;
          }
        } catch {
          // try next proxy
        }
      }
      if (!html) return { ok: false };

      const embedServers: Array<{ label: string; url: string }> = [];
      const seenUrls = new Set<string>();
      for (const m of html.matchAll(/data-url=["'](https?:\/\/[^"']+)["']/gi)) {
        const u = m[1].trim();
        if (u && !seenUrls.has(u)) {
          seenUrls.add(u);
          embedServers.push({ label: `Server ${embedServers.length + 1}`, url: u });
        }
      }
      for (const m of html.matchAll(/data-litespeed-src=["'](https?:\/\/player\.[^"']+)["']/gi)) {
        const u = m[1].trim();
        if (u && !seenUrls.has(u)) {
          seenUrls.add(u);
          embedServers.push({ label: `Server ${embedServers.length + 1}`, url: u });
        }
      }

      const extractMeta = (label: string) => {
        const re = new RegExp(
          `<span[^>]*class=["']meta-label["'][^>]*>\\s*${label}\\s*<\\/span>\\s*<span[^>]*class=["']meta-value[^"']*["'][^>]*>([\\s\\S]*?)<\\/span>`,
          'i'
        );
        const m = html.match(re);
        return m ? decodeHtmlEntities(m[1]) : '';
      };

      const screenshots: string[] = [];
      for (const m of html.matchAll(/openLightbox\(['"](https?:\/\/[^'"]+)['"]\)/gi)) {
        if (m[1] && !screenshots.includes(m[1])) {
          screenshots.push(m[1]);
        }
      }

      const cast: Array<{ name: string; role: string; photo: string }> = [];
      const castRegex =
        /<div class=["']cast-card["']>[\s\S]*?data-src=["'](https?:\/\/[^"']+)["'][\s\S]*?<span class=["']cast-name["']>([\s\S]*?)<\/span>\s*<span class=["']cast-role["']>([\s\S]*?)<\/span>/gi;
      for (const m of html.matchAll(castRegex)) {
        const photo = m[1].trim();
        const name = decodeHtmlEntities(m[2]);
        const role = decodeHtmlEntities(m[3]) || 'Actor';
        if (name && photo) {
          cast.push({ name, role, photo });
        }
      }

      const downloads: Array<{ label: string; url: string }> = [];
      const dlRegex =
        /<a[^>]*class=["'][^"']*dl-v2-btn[^"']*["'][^>]*href=["'](https?:\/\/[^"']+)["'][\s\S]*?<div class=["']dl-v2-title["']>([\s\S]*?)<\/div>/gi;
      for (const m of html.matchAll(dlRegex)) {
        const url = m[1].trim();
        const label = decodeHtmlEntities(m[2]);
        if (url && label) {
          downloads.push({ label, url });
        }
      }

      let seasonsData: any[] = [];
      const seasonsAnchor = html.search(/(?:const|let|var)\s+seasonsData\s*=\s*\[/);
      if (seasonsAnchor !== -1) {
        const arrStart = html.indexOf('[', seasonsAnchor);
        if (arrStart !== -1) {
          let depth = 0;
          let inStr = false;
          let esc = false;
          let arrEnd = -1;
          for (let i = arrStart; i < html.length && i < arrStart + 500_000; i++) {
            const ch = html[i];
            if (inStr) {
              if (esc) esc = false;
              else if (ch === '\\') esc = true;
              else if (ch === '"') inStr = false;
              continue;
            }
            if (ch === '"') inStr = true;
            else if (ch === '[') depth++;
            else if (ch === ']') {
              depth--;
              if (depth === 0) {
                arrEnd = i;
                break;
              }
            }
          }
          if (arrEnd !== -1) {
            try {
              seasonsData = JSON.parse(html.slice(arrStart, arrEnd + 1));
            } catch {
              // ignore
            }
          }
        }
      }

      const ratingMatch = html.match(/class=["']rating-score["'][^>]*>([\d.]+)<\/span>/i);

      return {
        ok: true,
        embedServers,
        seasonsData,
        year: extractMeta('Year'),
        genre: extractMeta('Genre'),
        runtime: extractMeta('Runtime'),
        director: extractMeta('Director'),
        release: extractMeta('Release'),
        rating: ratingMatch ? ratingMatch[1].trim() : '',
        screenshots,
        cast,
        downloads,
      };
    } catch {
      return { ok: false };
    }
  }

  return { ok: true, requests: [] };
}

