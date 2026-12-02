import type {
  EpisodeItem,
  MovieCardItem,
  MovieDetailData,
  StreamSource,
} from '../types/cinema';

export const UNIFIED_EDGE_BASE = 'https://inepulse-edge.siamvai9474737.workers.dev';
export const UNIFIED_EDGE_API_KEY = 'cp_live_cd8eb993ad6cf4ec9719054e6a85b15d07dc6ff3';

function buildEdgeUrl(apiPath: string): string {
  const sep = apiPath.includes('?') ? '&' : '?';
  return `${UNIFIED_EDGE_BASE}${apiPath}${sep}apiKey=${encodeURIComponent(UNIFIED_EDGE_API_KEY)}`;
}

async function fetchEdgeJson(apiPath: string, timeoutMs = 9500): Promise<any | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(buildEdgeUrl(apiPath), {
      headers: {
        'x-api-key': UNIFIED_EDGE_API_KEY,
      },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface EdgeSourceWithProxy extends StreamSource {
  proxyUrl?: string;
}

export function normalizeEdgeStreamSources(sources?: EdgeSourceWithProxy[]): StreamSource[] {
  if (!Array.isArray(sources)) return [];
  return sources
    .filter((s) => s && (s.proxyUrl || s.url))
    .map((s) => {
      const playableUrl = s.proxyUrl || s.url;
      return {
        ...s,
        url: playableUrl,
        downloadUrl: s.downloadUrl || playableUrl,
      };
    });
}

function normalizeEdgeCard(raw: any): MovieCardItem | null {
  if (!raw || !raw.title) return null;
  const pathStr = String(raw.path || raw.url || '');
  if (!pathStr) return null;
  return {
    id: String(raw.id || pathStr.replace(/[^a-zA-Z0-9_-]/g, '_')),
    title: String(raw.title),
    url: pathStr,
    path: pathStr,
    poster: String(raw.poster || raw.previewImage || ''),
    quality: String(raw.quality || '1080p FHD'),
    views: String(raw.views || (raw.rating ? `★ ${raw.rating}` : 'HD')),
    language: String(raw.language || 'Multi Audio'),
    typeBadge: (['MOVIE', 'SERIES', 'ANIME', 'DRAMA'].includes(raw.typeBadge)
      ? raw.typeBadge
      : 'MOVIE') as MovieCardItem['typeBadge'],
    timeAgo: String(raw.timeAgo || 'Recently'),
    episodePill: String(raw.episodePill || ''),
    isPinned: Boolean(raw.isPinned),
    isAdult: Boolean(raw.isAdult),
    rating: raw.rating ? String(raw.rating) : undefined,
    hypeScore: typeof raw.hypeScore === 'number' ? raw.hypeScore : undefined,
    isHot: Boolean(raw.isHot),
    isDhamaka: Boolean(raw.isDhamaka),
    hypeBadge: raw.hypeBadge ? String(raw.hypeBadge) : undefined,
    uploadedAtMs: typeof raw.uploadedAtMs === 'number' ? raw.uploadedAtMs : undefined,
  };
}

function mergeSeparatedItems(json: any): {
  items: MovieCardItem[];
  maxPage: number;
  activeMirror?: string;
} {
  const mbItemsRaw = Array.isArray(json?.moviebox?.items) ? json.moviebox.items : [];
  const mlbdItemsRaw = Array.isArray(json?.movielinkbd?.items) ? json.movielinkbd.items : [];
  const flatRaw = Array.isArray(json?.items) ? json.items : [];

  const merged: MovieCardItem[] = [];
  const seen = new Set<string>();
  const pushAll = (arr: any[]) => {
    for (const r of arr) {
      const card = normalizeEdgeCard(r);
      if (card && !seen.has(card.path)) {
        seen.add(card.path);
        merged.push(card);
      }
    }
  };

  // Interleave MovieLinkBD and MovieBox when both exist so both sources shine
  const maxLen = Math.max(mlbdItemsRaw.length, mbItemsRaw.length);
  for (let i = 0; i < maxLen; i++) {
    if (mlbdItemsRaw[i]) pushAll([mlbdItemsRaw[i]]);
    if (mbItemsRaw[i]) pushAll([mbItemsRaw[i]]);
  }
  pushAll(flatRaw);

  const mbMax = Number(json?.moviebox?.maxPage) || 0;
  const mlbdMax = Number(json?.movielinkbd?.maxPage) || 0;
  const maxPage = Math.max(mbMax, mlbdMax, 520);
  const activeMirror =
    typeof json?.movielinkbd?.activeMirror === 'string'
      ? json.movielinkbd.activeMirror
      : undefined;

  return { items: merged, maxPage, activeMirror };
}

export async function fetchEdgeCatalog(params: {
  category: string;
  page: number;
  query?: string;
}): Promise<{ items: MovieCardItem[]; maxPage: number; activeMirror?: string } | null> {
  const { category, page, query } = params;
  const cleanQ = (query || '').trim();
  const apiPath = cleanQ
    ? `/api/v1/search?q=${encodeURIComponent(cleanQ)}&page=${page}&source=all`
    : `/api/v1/catalog?category=${encodeURIComponent(category || '/')}&page=${page}&source=all`;

  const json = await fetchEdgeJson(apiPath);
  if (!json?.ok) return null;
  return mergeSeparatedItems(json);
}

export async function fetchEdgeSuggest(query: string): Promise<MovieCardItem[]> {
  const cleanQ = query.trim();
  if (!cleanQ) return [];
  const json = await fetchEdgeJson(
    `/api/v1/search?q=${encodeURIComponent(cleanQ)}&page=1&source=all`,
    6000
  );
  if (!json?.ok) return [];
  return mergeSeparatedItems(json).items.slice(0, 8);
}

export async function fetchEdgeDetails(params: {
  path?: string;
  title?: string;
}): Promise<MovieDetailData | null> {
  const rawPath = (params.path || '').trim();
  const rawTitle = (params.title || '').trim();
  if (!rawPath && !rawTitle) return null;

  const qs = new URLSearchParams();
  if (rawPath && rawPath.startsWith('/mb/')) {
    qs.set('path', rawPath);
  } else if (rawPath && !rawTitle) {
    qs.set('path', rawPath);
  }
  if (rawTitle) {
    qs.set('title', rawTitle);
  }

  let json = await fetchEdgeJson(`/api/v1/details?${qs.toString()}`, 10_000);
  if ((!json?.ok || !json?.detail?.episodes?.length) && rawPath && !rawPath.startsWith('/mb/') && rawTitle) {
    // Retry purely by title on MovieBox if MovieLinkBD path had no active match
    const titleOnlyQs = new URLSearchParams({ title: rawTitle, source: 'moviebox' });
    json = await fetchEdgeJson(`/api/v1/details?${titleOnlyQs.toString()}`, 9000);
  }

  if (!json?.ok || !json?.detail) return null;

  const d = json.detail;
  const episodes: EpisodeItem[] = Array.isArray(d.episodes)
    ? d.episodes.map((ep: any, idx: number) => ({
        id: String(ep.id || `ep-${idx}`),
        label: String(ep.label || `Episode ${idx + 1}`),
        number: ep.number ?? idx + 1,
        rangeStart: ep.rangeStart ?? ep.number ?? idx + 1,
        rangeEnd: ep.rangeEnd ?? ep.number ?? idx + 1,
        season: ep.season ?? 1,
        kind: String(ep.kind || 'episode'),
        sources: normalizeEdgeStreamSources(ep.sources),
      }))
    : [];

  return {
    title: String(d.title || rawTitle || 'Featured Stream'),
    url: String(d.url || rawPath || ''),
    poster: String(d.poster || ''),
    backdrop: d.backdrop ? String(d.backdrop) : undefined,
    qualityNote: String(d.qualityNote || '1080p / 720p / 480p Direct MP4'),
    typeBadge: String(d.typeBadge || 'MOVIE'),
    language: String(d.language || 'Multi Audio'),
    quality: String(d.quality || '1080p FHD'),
    genre: String(d.genre || 'Cinema, Entertainment'),
    resolution: String(d.resolution || '1080p | 720p | 480p'),
    releaseDate: String(d.releaseDate || '2026'),
    storyline: String(d.storyline || ''),
    youtubeTrailerId: String(d.youtubeTrailerId || ''),
    screenshots: Array.isArray(d.screenshots) ? d.screenshots : [],
    episodes,
    downloadButtons: Array.isArray(d.downloadButtons) ? d.downloadButtons : [],
    cast: Array.isArray(d.cast) ? d.cast : [],
    relatedSeasons: Array.isArray(d.relatedSeasons) ? d.relatedSeasons : undefined,
    communityScore: d.communityScore,
  };
}

export async function fetchEdgeUpdates24h(): Promise<MovieCardItem[]> {
  const json = await fetchEdgeJson('/api/v1/updates-24h?source=all', 8000);
  if (!json?.ok) return [];
  return mergeSeparatedItems(json).items;
}
