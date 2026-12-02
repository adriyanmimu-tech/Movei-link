import fs from 'fs';
import net from 'net';
import path from 'path';
import type express from 'express';

/**
 * Bounded LRU-like Map to prevent unbounded memory growth on long-running servers.
 */
export class BoundedCache<K, V> {
  private map = new Map<K, V>();
  private readonly maxEntries: number;

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get(key: K): V | undefined {
    const val = this.map.get(key);
    if (val === undefined) return undefined;
    // Refresh recency
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  set(key: K, val: V): this {
    if (this.map.has(key)) {
      this.map.delete(key);
    }
    this.map.set(key, val);
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) {
        this.map.delete(oldest);
      } else {
        break;
      }
    }
    return this;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  delete(key: K): boolean {
    return this.map.delete(key);
  }

  values(): IterableIterator<V> {
    return this.map.values();
  }

  entries(): IterableIterator<[K, V]> {
    return this.map.entries();
  }

  get size(): number {
    return this.map.size;
  }
}

/**
 * Validates that an external URL is public HTTP(S) and blocks loopback/private/link-local SSRF targets.
 */
export function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!host) return false;

    if (
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      host === 'metadata.google.internal'
    ) {
      return false;
    }

    const ipType = net.isIP(host);
    if (ipType === 4) {
      const parts = host.split('.').map(Number);
      if (parts.length !== 4 || parts.some((n) => isNaN(n) || n < 0 || n > 255)) return false;
      const [a, b] = parts;
      if (a === 0 || a === 10 || a === 127) return false;
      if (a === 169 && b === 254) return false; // Cloud metadata & link-local
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && b === 168) return false;
      if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
      if (a >= 224) return false; // Multicast/reserved
    } else if (ipType === 6) {
      const lower = host.toLowerCase();
      if (
        lower === '::' ||
        lower === '::1' ||
        lower.startsWith('fc') ||
        lower.startsWith('fd') ||
        lower.startsWith('fe80') ||
        lower.startsWith('::ffff:127.') ||
        lower.startsWith('::ffff:10.') ||
        lower.startsWith('::ffff:169.254.') ||
        lower.startsWith('::ffff:192.168.')
      ) {
        return false;
      }
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Lightweight per-IP sliding-window rate limiter with bounded bucket storage.
 */
export function createRateLimiter(options: { windowMs: number; max: number }) {
  const buckets = new Map<string, { count: number; resetAt: number }>();

  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const now = Date.now();
    const rawIp = String(
      req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown'
    )
      .split(',')[0]
      .trim();

    if (buckets.size > 2000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAt <= now) buckets.delete(k);
      }
    }

    const bucket = buckets.get(rawIp);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(rawIp, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (bucket.count >= options.max) {
      res.status(429).json({ ok: false, error: 'Too many requests, please slow down.' });
      return;
    }

    bucket.count++;
    next();
  };
}

let cachedFfmpegPath: string | null | undefined;

/**
 * Resolves the ffmpeg binary path across Docker Alpine, Linux, macOS, and Termux.
 */
export function resolveFfmpegPath(): string | null {
  if (cachedFfmpegPath !== undefined) return cachedFfmpegPath;

  const candidates = [
    process.env.FFMPEG_PATH,
    '/usr/bin/ffmpeg',
    '/usr/local/bin/ffmpeg',
    '/data/data/com.termux/files/usr/bin/ffmpeg',
    '/data/user/0/ai.antigem/files/usr/bin/ffmpeg',
  ].filter(Boolean) as string[];

  for (const p of candidates) {
    try {
      if (fs.existsSync(p)) {
        cachedFfmpegPath = p;
        return p;
      }
    } catch {
      // ignore
    }
  }

  const pathDirs = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const full = path.join(dir, 'ffmpeg');
    try {
      if (fs.existsSync(full)) {
        cachedFfmpegPath = full;
        return full;
      }
    } catch {
      // ignore
    }
  }

  cachedFfmpegPath = null;
  return null;
}

/**
 * Extracts a JSON array starting at `[` after `anchorRegex` using bracket balancing
 * so nested `}]` inside strings/objects never truncates JSON parsing.
 */
export function extractBalancedJsonArray(html: string, anchorRegex: RegExp): any[] {
  const idx = html.search(anchorRegex);
  if (idx === -1) return [];
  const arrStart = html.indexOf('[', idx);
  if (arrStart === -1) return [];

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

  if (arrEnd === -1) return [];
  try {
    const parsed = JSON.parse(html.slice(arrStart, arrEnd + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
