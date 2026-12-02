import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export type ApiKeyPlanId = '24H' | '7D' | '30D' | '30D_UNLIMITED' | 'LIFETIME';

export interface ApiKeyRecord {
  id: string;
  name: string;
  plan: string;
  apiKey: string;
  active: boolean;
  createdAt: number;
  expiresAt: number;
  limit: number; // 0 means unlimited
  used: number;
  lastUsedAt: number | null;
  deleted?: boolean;
}

export interface SignedKeyPayload {
  n: string; // client name
  p: string; // plan label
  i: string; // short hex id
  c: number; // createdAt ms
  e: number; // expiresAt ms
  l: number; // quota limit (0 = unlimited)
}

export interface KeyAuthResult {
  ok: boolean;
  error?: string;
  statusCode?: number;
  record?: ApiKeyRecord;
}

const DATA_DIR = path.join(process.cwd(), '.runtime-store');
const STORE_PATH = path.join(DATA_DIR, 'api-keys.json');
const RUNTIME_SECRET_PATH = path.join(DATA_DIR, 'api-secret.key');
const KEY_PREFIX = 'cp_tr1_';

let cachedSigningSecret: string | null = null;

export function getSigningSecret(): string {
  if (process.env.API_KEY_SECRET && process.env.API_KEY_SECRET.trim().length >= 16) {
    return process.env.API_KEY_SECRET.trim();
  }
  if (cachedSigningSecret) return cachedSigningSecret;

  try {
    if (fs.existsSync(RUNTIME_SECRET_PATH)) {
      const stored = fs.readFileSync(RUNTIME_SECRET_PATH, 'utf8').trim();
      if (stored.length >= 32) {
        cachedSigningSecret = stored;
        return stored;
      }
    }
  } catch {
    // ignore read error
  }

  const generated = crypto.randomBytes(32).toString('hex');
  cachedSigningSecret = generated;
  console.warn(
    '[ApiKeyManager] API_KEY_SECRET env var not set; generated an ephemeral/local CSPRNG secret. Set API_KEY_SECRET in production!'
  );
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(RUNTIME_SECRET_PATH, generated, { encoding: 'utf8', mode: 0o600 });
  } catch {
    // ignore on read-only fs
  }
  return generated;
}

function signPayloadB64(payloadB64: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
    .update(payloadB64)
    .digest('base64url')
    .slice(0, 22);
}

export function generateSignedApiKey(payload: SignedKeyPayload): string {
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = signPayloadB64(payloadB64);
  return `${KEY_PREFIX}${payloadB64}.${sig}`;
}

export function decodeAndVerifySignedKey(rawKey: string): SignedKeyPayload | null {
  if (!rawKey || !rawKey.startsWith(KEY_PREFIX)) return null;
  const body = rawKey.slice(KEY_PREFIX.length).trim();
  const dotIdx = body.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const payloadB64 = body.slice(0, dotIdx);
  const sig = body.slice(dotIdx + 1);
  const expectedSig = signPayloadB64(payloadB64);

  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return null;
    }
    const parsed = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
    if (!parsed || typeof parsed.i !== 'string' || typeof parsed.e !== 'number') {
      return null;
    }
    return parsed as SignedKeyPayload;
  } catch {
    return null;
  }
}

class ApiKeyManager {
  private keys = new Map<string, ApiKeyRecord>();
  private keyByToken = new Map<string, string>(); // apiKey -> id
  private deletedIds = new Set<string>();
  private saveTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(STORE_PATH)) return;
      const raw = fs.readFileSync(STORE_PATH, 'utf8');
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed?.keys)) {
        for (const rec of parsed.keys as ApiKeyRecord[]) {
          if (rec?.id && rec?.apiKey) {
            this.keys.set(rec.id, rec);
            this.keyByToken.set(rec.apiKey, rec.id);
          }
        }
      }
      if (Array.isArray(parsed?.deletedIds)) {
        for (const id of parsed.deletedIds) {
          if (typeof id === 'string') this.deletedIds.add(id);
        }
      }
    } catch {
      // ignore initial disk load issues
    }
  }

  private scheduleSave(): void {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveToDiskNow();
    }, 350);
    this.saveTimer.unref?.();
  }

  private saveToDiskNow(): void {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const payload = {
        keys: Array.from(this.keys.values()),
        deletedIds: Array.from(this.deletedIds.values()),
        updatedAt: Date.now(),
      };
      fs.writeFileSync(STORE_PATH, JSON.stringify(payload, null, 2), 'utf8');
    } catch {
      // ignore disk write issues on read-only FS
    }
  }

  createKey(options: {
    name: string;
    plan: string;
    durationDays: number;
    limit: number;
  }): ApiKeyRecord {
    const now = Date.now();
    const id = crypto.randomBytes(5).toString('hex');
    const cleanName = (options.name || 'Client').trim().slice(0, 40) || 'Client';
    const expiresAt = now + Math.max(1, options.durationDays) * 24 * 3600_000;
    const limit = Math.max(0, Math.floor(options.limit));

    const apiKey = generateSignedApiKey({
      n: cleanName,
      p: options.plan,
      i: id,
      c: now,
      e: expiresAt,
      l: limit,
    });

    const rec: ApiKeyRecord = {
      id,
      name: cleanName,
      plan: options.plan,
      apiKey,
      active: true,
      createdAt: now,
      expiresAt,
      limit,
      used: 0,
      lastUsedAt: null,
    };

    this.keys.set(id, rec);
    this.keyByToken.set(apiKey, id);
    this.deletedIds.delete(id);
    this.saveToDiskNow();
    return rec;
  }

  listKeys(): ApiKeyRecord[] {
    return Array.from(this.keys.values()).sort((a, b) => b.createdAt - a.createdAt);
  }

  getKeyById(id: string): ApiKeyRecord | null {
    return this.keys.get(id) || null;
  }

  toggleActive(id: string): ApiKeyRecord | null {
    const rec = this.keys.get(id);
    if (!rec) return null;
    rec.active = !rec.active;
    this.saveToDiskNow();
    return rec;
  }

  extendDays(id: string, days: number): ApiKeyRecord | null {
    const rec = this.keys.get(id);
    if (!rec) return null;
    const baseTime = Math.max(Date.now(), rec.expiresAt);
    rec.expiresAt = baseTime + days * 24 * 3600_000;
    this.saveToDiskNow();
    return rec;
  }

  toggleUnlimited(id: string): ApiKeyRecord | null {
    const rec = this.keys.get(id);
    if (!rec) return null;
    rec.limit = rec.limit === 0 ? Math.max(250, rec.used + 250) : 0;
    this.saveToDiskNow();
    return rec;
  }

  deleteKey(id: string): boolean {
    const rec = this.keys.get(id);
    if (!rec) return false;
    this.keys.delete(id);
    this.keyByToken.delete(rec.apiKey);
    this.deletedIds.add(id);
    this.saveToDiskNow();
    return true;
  }

  getStats(): {
    totalKeys: number;
    activeKeys: number;
    pausedKeys: number;
    expiredKeys: number;
    totalRequests: number;
  } {
    const now = Date.now();
    let activeKeys = 0;
    let pausedKeys = 0;
    let expiredKeys = 0;
    let totalRequests = 0;
    for (const rec of this.keys.values()) {
      totalRequests += rec.used;
      if (rec.expiresAt <= now) expiredKeys++;
      else if (!rec.active) pausedKeys++;
      else activeKeys++;
    }
    return {
      totalKeys: this.keys.size,
      activeKeys,
      pausedKeys,
      expiredKeys,
      totalRequests,
    };
  }

  authenticate(rawKey: string, consumeQuota = true): KeyAuthResult {
    const trimmed = String(rawKey || '').trim();
    if (!trimmed) {
      return {
        ok: false,
        statusCode: 401,
        error: 'Missing API key. Pass header "X-API-Key" or query "?apiKey=YOUR_KEY".',
      };
    }

    let rec: ApiKeyRecord | undefined;
    const knownId = this.keyByToken.get(trimmed);
    if (knownId) {
      rec = this.keys.get(knownId);
    }

    if (!rec) {
      const signed = decodeAndVerifySignedKey(trimmed);
      if (!signed) {
        return {
          ok: false,
          statusCode: 401,
          error: 'Invalid API key signature.',
        };
      }
      if (this.deletedIds.has(signed.i)) {
        return {
          ok: false,
          statusCode: 403,
          error: 'This API key has been revoked.',
        };
      }
      const existingById = this.keys.get(signed.i);
      if (existingById) {
        rec = existingById;
      } else {
        // Hydrate valid signed key seamlessly even after stateless server restart
        rec = {
          id: signed.i,
          name: signed.n || 'Client',
          plan: signed.p || 'TRIAL',
          apiKey: trimmed,
          active: true,
          createdAt: signed.c || Date.now(),
          expiresAt: signed.e,
          limit: signed.l ?? 250,
          used: 0,
          lastUsedAt: null,
        };
        this.keys.set(rec.id, rec);
        this.keyByToken.set(trimmed, rec.id);
        this.scheduleSave();
      }
    }

    if (!rec.active) {
      return {
        ok: false,
        statusCode: 403,
        error: 'API key is currently paused by admin.',
        record: rec,
      };
    }

    if (Date.now() > rec.expiresAt) {
      return {
        ok: false,
        statusCode: 403,
        error: 'API key has expired. Please renew with admin.',
        record: rec,
      };
    }

    if (rec.limit > 0 && rec.used >= rec.limit) {
      return {
        ok: false,
        statusCode: 429,
        error: `API quota exceeded (${rec.used}/${rec.limit}). Please upgrade or renew.`,
        record: rec,
      };
    }

    if (consumeQuota) {
      rec.used += 1;
      rec.lastUsedAt = Date.now();
      this.scheduleSave();
    }

    return { ok: true, record: rec };
  }
}

export const apiKeyManager = new ApiKeyManager();

export function formatUtcDateTime(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export function formatRemainingBn(expiresAt: number): string {
  const diff = expiresAt - Date.now();
  if (diff <= 0) return 'মেয়াদ শেষ';
  const totalHours = Math.floor(diff / 3600_000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  if (days >= 1) {
    return hours > 0 ? `${days} দিন ${hours} ঘণ্টা` : `${days} দিন`;
  }
  const mins = Math.max(1, Math.floor((diff % 3600_000) / 60_000));
  return totalHours > 0 ? `${totalHours} ঘণ্টা ${mins} মিনিট` : `${mins} মিনিট`;
}

export function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function formatClientCardHtml(rec: ApiKeyRecord): string {
  const isExpired = Date.now() > rec.expiresAt;
  const statusLine = isExpired
    ? '🔴 EXPIRED (মেয়াদ শেষ)'
    : rec.active
      ? '🟢 ACTIVE (চালু)'
      : '⏸️ PAUSED (বন্ধ)';
  const remainingQuota = rec.limit === 0 ? '∞ আনলিমিটেড' : `${Math.max(0, rec.limit - rec.used)} / ${rec.limit} বাকি`;
  const lastUsedText = rec.lastUsedAt ? formatUtcDateTime(rec.lastUsedAt) : 'এখনো ব্যবহার হয়নি';

  return [
    `👤 <b>${escapeHtml(rec.name)}</b> (<code>#${escapeHtml(rec.id)}</code>)`,
    `📌 <b>অবস্থা:</b> ${statusLine}`,
    `📦 <b>প্ল্যান:</b> ${escapeHtml(rec.plan)}`,
    `⏳ <b>সময় বাকি:</b> ${formatRemainingBn(rec.expiresAt)}`,
    `📅 <b>মেয়াদ শেষ:</b> ${formatUtcDateTime(rec.expiresAt)}`,
    `📈 <b>লিমিট/ব্যবহার:</b> ${remainingQuota} (ব্যবহার: ${rec.used})`,
    `🕒 <b>শেষ ব্যবহার:</b> ${lastUsedText}`,
    `🔑 <b>API Key:</b> <code>${escapeHtml(rec.apiKey)}</code>`,
  ].join('\n');
}

export function formatClientDeliveryMessageHtml(rec: ApiKeyRecord, baseOrigin: string): string {
  const cleanOrigin = (baseOrigin || 'https://your-app.onrender.com').replace(/\/+$/, '');
  const apiBase = `${cleanOrigin}/api/v1`;
  const key = rec.apiKey;
  const quotaText = rec.limit === 0 ? 'Unlimited' : `${rec.limit} Requests`;

  const codeBlock = [
    `CinePulse HD API Access`,
    `Client: ${rec.name} (#${rec.id})`,
    `Plan: ${rec.plan} | Quota: ${quotaText}`,
    `Expires: ${formatUtcDateTime(rec.expiresAt)}`,
    ``,
    `Base URL: ${apiBase}`,
    `API Key: ${key}`,
    ``,
    `Quick Test Links:`,
    `- Home: ${apiBase}/home?apiKey=${key}`,
    `- Search: ${apiBase}/search?q=Bachelor&apiKey=${key}`,
    `- Details (+ Episodes & Downloads): ${apiBase}/details?title=Bachelor+Point&apiKey=${key}`,
    `- Stream (Direct MP4 + 1080p/720p HLS): ${apiBase}/stream?title=Bachelor+Point&ep=1&apiKey=${key}`,
    `- Key Status: ${apiBase}/me?apiKey=${key}`,
    ``,
    `All 12 Endpoints (use Base URL + Header X-API-Key or ?apiKey=YOUR_KEY):`,
    `- GET /home (Trending, New Uploads & Banners)`,
    `- GET /categories (All Categories List)`,
    `- GET /catalog?path=/bollywood&page=1 (or /anime, /drama, /southIndian, /language/bangla, /ongoing, /adult18plus)`,
    `- GET /search?q=Pushpa&page=1 (Live Multi-Source Search)`,
    `- GET /suggest?q=Pushpa (Instant Autocomplete)`,
    `- GET /hot-search (Trending & Popular Searches)`,
    `- GET /upcoming?page=1 (Latest 2025/2026 Releases)`,
    `- GET /details?path=/movie/... (or ?title=Pushpa — Full Metadata, Cast, Episodes & Downloads)`,
    `- GET /stream?path=/series/...&se=1&ep=1 (or ?title=... — Direct MP4 + Adaptive 1080p/720p HLS .m3u8)`,
    `- GET /related?title=Pushpa (Related Seasons & Similar Titles)`,
    `- GET /notifications (Live New Upload & High-Rating Feed)`,
    `- GET /me (Check Key Quota, Remaining & Expiry)`,
  ].join('\n');

  return `<pre><code>${escapeHtml(codeBlock)}</code></pre>`;
}
