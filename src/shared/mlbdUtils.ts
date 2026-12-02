import type { StreamSource } from '../types/cinema.ts';

/**
 * Shared pure utilities usable across Browser Client, Express Server, and Static DB Generator.
 */

export function sanitizeBrandText(input: string): string {
  if (!input) return '';
  return String(input)
    .replace(/https?:\/\/[^\s"'<>]*movielinkbd[^\s"'<>]*/gi, '')
    .replace(/\b[a-z0-9-]*\.?movielinkbd\.[a-z]{2,6}\b/gi, 'CinePulse')
    .replace(/movielinkbd/gi, 'CinePulse')
    .replace(/\bmlbd\b/gi, 'CP')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

export function decodeHtmlEntities(str: string): string {
  const cleaned = (str || '')
    .replace(/&#(\d+);/g, (_, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return sanitizeBrandText(cleaned);
}

/**
 * Decodes XOR-LCG cipher strings from inline player metadata.
 * Works identically in both Node.js and Browser (atob + TextDecoder).
 */
export function decodeMlbdCipher(base64Str: string, hexSeed: string, rounds: number): string {
  try {
    let x = parseInt(hexSeed, 16) >>> 0;
    for (let i = 0; i < rounds; i++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
    }

    let raw: Uint8Array;
    if (typeof Buffer !== 'undefined') {
      raw = Buffer.from(base64Str.trim(), 'base64');
    } else {
      const bin = atob(base64Str.trim());
      raw = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
    }

    const out = new Uint8Array(raw.length);
    for (let j = 0; j < raw.length; j++) {
      x = (Math.imul(x, 1103515245) + 12345) >>> 0;
      out[j] = raw[j] ^ ((x >>> 16) & 255);
    }

    if (typeof TextDecoder !== 'undefined') {
      return new TextDecoder('utf-8').decode(out);
    }
    return typeof Buffer !== 'undefined' ? Buffer.from(out).toString('utf8') : '';
  } catch {
    return '';
  }
}

export function computeShardHex(str: string): string {
  const s = String(str || '').toLowerCase().trim();
  let h = 2166136261 >>> 0;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return (h & 0x0f).toString(16);
}

export function extractBaseSeriesTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .replace(/\[.*?\]|\(.*?\)/g, ' ')
    .replace(/\b(?:S\d+|Season\s*\d+(?:\s*-\s*\d+)?|Ep(?:isode)?\s*\d+(?:\s*-\s*\d+)?|Completed|Complete|Added|Hindi|Bangla|Bengali|English|Dual|Multi|Audio|Dubbed|1080p|720p|480p|4K|HD|WEB-?DL|WEBRip|BluRay)\b/gi, ' ')
    .replace(/[-–:|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function scoreStreamSourceForFastStart(src: StreamSource): number {
  const isHevc = /\b(hevc|h\.?265|x265|10bit|av1)\b/i.test(`${src.name} ${src.qualityLabel}`);
  const isBestHeavy = /best\s*quality/i.test(src.qualityLabel || '');
  let s = isHevc ? 200 : 1000;
  if (isBestHeavy) s -= 250;
  if (src.type !== 'embed') s += 500;
  if (src.type === 'mp4') s += 420;
  else if (src.type === 'hls') s += 380;
  if (src.quality >= 360 && src.quality <= 576) s += 650;
  else if (src.quality === 720) s += 500;
  else if (src.quality === 1080) s += 350;
  else s += 150;
  return s;
}

export function sortSourcesFastestFirst(sources?: StreamSource[]): StreamSource[] {
  if (!Array.isArray(sources) || sources.length <= 1) return sources || [];
  return [...sources].sort((a, b) => scoreStreamSourceForFastStart(b) - scoreStreamSourceForFastStart(a));
}

/**
 * Normalizes TMDB poster URLs to `w500` instead of multi-megabyte `original` for fast mobile loading.
 */
export function optimizePosterUrl(url?: string): string {
  if (!url) return '';
  if (url.includes('image.tmdb.org/t/p/original/')) {
    return url.replace('image.tmdb.org/t/p/original/', 'image.tmdb.org/t/p/w500/');
  }
  return url;
}
