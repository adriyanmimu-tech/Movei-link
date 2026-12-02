import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  apiKeyManager,
  escapeHtml,
  formatClientCardHtml,
  formatClientDeliveryMessageHtml,
  formatRemainingBn,
  type ApiKeyRecord,
} from './apiKeyManager.ts';

interface TelegramBotOptions {
  getBaseOrigin: () => string;
  getActiveUpstreamOrigin: () => string;
}

interface PendingCreateFlow {
  plan: string;
  durationDays: number;
  limit: number;
  startedAt: number;
}

const PLAN_PRESETS: Record<
  string,
  { label: string; buttonText: string; durationDays: number; limit: number }
> = {
  '24H': {
    label: '24H',
    buttonText: '⚡ 24H Trial (২৫০ রিকোয়েস্ট)',
    durationDays: 1,
    limit: 250,
  },
  '7D': {
    label: '7 DAYS',
    buttonText: '🗓️ 7 Days (৫,০০০ রিকোয়েস্ট)',
    durationDays: 7,
    limit: 5000,
  },
  '30D': {
    label: '30 DAYS',
    buttonText: '📅 30 Days (৫০,০০০ রিকোয়েস্ট)',
    durationDays: 30,
    limit: 50000,
  },
  '30D_UNL': {
    label: '30D UNLIMITED',
    buttonText: '♾️ 30 Days (আনলিমিটেড)',
    durationDays: 30,
    limit: 0,
  },
  LIFETIME: {
    label: 'LIFETIME',
    buttonText: '👑 Lifetime (৩৬৫ দিন আনলিমিটেড)',
    durationDays: 365,
    limit: 0,
  },
};

export function createTelegramAdminBot(options: TelegramBotOptions) {
  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const configuredAdmins = new Set(
    String(process.env.TELEGRAM_ADMIN_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );

  // Persist dynamicAdmins to disk so a server restart never re-opens admin auto-claim to strangers
  const adminStoreDir = path.join(process.cwd(), '.runtime-store');
  const adminStorePath = path.join(adminStoreDir, 'telegram-admins.json');
  const dynamicAdmins = new Set<string>();
  try {
    if (fs.existsSync(adminStorePath)) {
      const savedAdmins = JSON.parse(fs.readFileSync(adminStorePath, 'utf8'));
      if (Array.isArray(savedAdmins)) {
        for (const id of savedAdmins) {
          if (typeof id === 'string' && id.trim()) dynamicAdmins.add(id.trim());
        }
      }
    }
  } catch {
    // ignore
  }

  const pendingCreate = new Map<string, PendingCreateFlow>();
  let pollingRunning = false;
  let lastUpdateId = 0;

  const isEnabled = () => Boolean(token);

  const getWebhookSecretToken = (): string => {
    const explicit = String(process.env.TELEGRAM_WEBHOOK_SECRET || '').trim();
    if (explicit) return explicit;
    if (!token) return '';
    return crypto.createHash('sha256').update(`cp-wh:${token}`).digest('hex').slice(0, 32);
  };

  const isAdminUser = (userId: string | number): boolean => {
    const uid = String(userId);
    if (configuredAdmins.size > 0) return configuredAdmins.has(uid);
    if (dynamicAdmins.size === 0) {
      dynamicAdmins.add(uid);
      try {
        if (!fs.existsSync(adminStoreDir)) fs.mkdirSync(adminStoreDir, { recursive: true });
        fs.writeFileSync(adminStorePath, JSON.stringify([...dynamicAdmins]), { encoding: 'utf8', mode: 0o600 });
      } catch {
        // ignore
      }
      console.log(`[TelegramBot] Auto-registered first admin Telegram ID: ${uid}`);
      return true;
    }
    return dynamicAdmins.has(uid);
  };

  async function tgCall(method: string, body: Record<string, any>): Promise<any> {
    if (!token) return null;
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(25_000),
      });
      return await res.json();
    } catch {
      return null;
    }
  }

  function mainMenuKeyboard() {
    return {
      inline_keyboard: [
        [{ text: '➕ নতুন API Key তৈরি করুন', callback_data: 'menu:create' }],
        [
          { text: '📋 ক্লায়েন্ট লিস্ট', callback_data: 'menu:list:0' },
          { text: '📊 সার্ভার স্ট্যাটাস', callback_data: 'menu:stats' },
        ],
        [{ text: '📖 API ডকুমেন্টেশন', callback_data: 'menu:docs' }],
      ],
    };
  }

  function mainMenuText(): string {
    const st = apiKeyManager.getStats();
    const base = options.getBaseOrigin().replace(/\/+$/, '');
    return [
      `🎬 <b>CinePulse HD — API Key Manager Bot</b>`,
      ``,
      `🌐 <b>API Base:</b> <code>${escapeHtml(base)}/api/v1</code>`,
      `👥 <b>মোট ক্লায়েন্ট:</b> ${st.totalKeys} (🟢 চালু: ${st.activeKeys} | ⏸️ বন্ধ: ${st.pausedKeys})`,
      `📈 <b>মোট API রিকোয়েস্ট:</b> ${st.totalRequests}`,
      ``,
      `নিচের মেনু থেকে অপশন সিলেক্ট করুন:`,
    ].join('\n');
  }

  function clientCardKeyboard(rec: ApiKeyRecord) {
    const pauseBtn = rec.active
      ? { text: '⏸️ বন্ধ করুন', callback_data: `key:toggle:${rec.id}` }
      : { text: '▶️ চালু করুন', callback_data: `key:toggle:${rec.id}` };
    const unlBtn =
      rec.limit === 0
        ? { text: '🔢 লিমিট সেট করুন', callback_data: `key:unl:${rec.id}` }
        : { text: '♾️ আনলিমিটেড করুন', callback_data: `key:unl:${rec.id}` };

    return {
      inline_keyboard: [
        [
          pauseBtn,
          { text: '➕ ৭ দিন', callback_data: `key:ext7:${rec.id}` },
          { text: '➕ ৩০ দিন', callback_data: `key:ext30:${rec.id}` },
        ],
        [
          unlBtn,
          { text: '📋 ক্লায়েন্ট মেসেজ', callback_data: `key:msg:${rec.id}` },
        ],
        [
          { text: '🔄 রিফ্রেশ', callback_data: `key:view:${rec.id}` },
          { text: '🗑️ ডিলিট', callback_data: `key:delask:${rec.id}` },
        ],
        [
          { text: '⬅️ ক্লায়েন্ট লিস্ট', callback_data: 'menu:list:0' },
          { text: '🏠 মেইন মেনু', callback_data: 'menu:home' },
        ],
      ],
    };
  }

  function clientListView(page = 0): { text: string; reply_markup: any } {
    const all = apiKeyManager.listKeys();
    const pageSize = 8;
    const maxPage = Math.max(0, Math.ceil(all.length / pageSize) - 1);
    const safePage = Math.min(Math.max(0, page), maxPage);
    const slice = all.slice(safePage * pageSize, safePage * pageSize + pageSize);

    if (all.length === 0) {
      return {
        text: `📋 <b>ক্লায়েন্ট লিস্ট</b>\n\nএখনো কোনো API Key তৈরি করা হয়নি।`,
        reply_markup: {
          inline_keyboard: [
            [{ text: '➕ নতুন API Key তৈরি করুন', callback_data: 'menu:create' }],
            [{ text: '🏠 মেইন মেনু', callback_data: 'menu:home' }],
          ],
        },
      };
    }

    const rows: any[][] = slice.map((rec) => {
      const icon = Date.now() > rec.expiresAt ? '🔴' : rec.active ? '🟢' : '⏸️';
      const quota = rec.limit === 0 ? '∞' : `${rec.used}/${rec.limit}`;
      return [
        {
          text: `${icon} ${rec.name} (#${rec.id}) • ${rec.plan} • ${quota}`,
          callback_data: `key:view:${rec.id}`,
        },
      ];
    });

    const navRow: any[] = [];
    if (safePage > 0) {
      navRow.push({ text: '⬅️ আগের পেজ', callback_data: `menu:list:${safePage - 1}` });
    }
    if (safePage < maxPage) {
      navRow.push({ text: 'পরের পেজ ➡️', callback_data: `menu:list:${safePage + 1}` });
    }
    if (navRow.length > 0) rows.push(navRow);

    rows.push([
      { text: '➕ নতুন তৈরি করুন', callback_data: 'menu:create' },
      { text: '🏠 মেইন মেনু', callback_data: 'menu:home' },
    ]);

    return {
      text: `📋 <b>ক্লায়েন্ট লিস্ট</b> (মোট: ${all.length} • পেজ ${safePage + 1}/${maxPage + 1})\n\nযেকোনো ক্লায়েন্টের উপর ট্যাপ করে কন্ট্রোল করুন:`,
      reply_markup: { inline_keyboard: rows },
    };
  }

  async function sendOrEdit(
    chatId: number | string,
    messageId: number | undefined,
    text: string,
    replyMarkup?: any
  ) {
    if (messageId) {
      const edited = await tgCall('editMessageText', {
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: replyMarkup,
      });
      if (edited?.ok) return edited;
    }
    return tgCall('sendMessage', {
      chat_id: chatId,
      text,
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      reply_markup: replyMarkup,
    });
  }

  async function handleUpdate(update: any): Promise<void> {
    if (!update || typeof update !== 'object') return;

    // 1. Handle Text Commands & Pending Client Name Input
    if (update.message) {
      const msg = update.message;
      const chatId = msg.chat?.id;
      const fromId = msg.from?.id;
      const text = String(msg.text || '').trim();
      if (!chatId || !fromId) return;

      if (!isAdminUser(fromId)) {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: `⛔ এই বটটি শুধুমাত্র অ্যাডমিনের জন্য।\nআপনার Telegram ID: <code>${escapeHtml(String(fromId))}</code>`,
          parse_mode: 'HTML',
        });
        return;
      }

      if (text === '/start' || text === '/menu') {
        pendingCreate.delete(String(chatId));
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: mainMenuText(),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          reply_markup: mainMenuKeyboard(),
        });
        return;
      }

      if (text === '/list') {
        const view = clientListView(0);
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: view.text,
          parse_mode: 'HTML',
          reply_markup: view.reply_markup,
        });
        return;
      }

      // Quick command: /new Name 30D
      if (text.startsWith('/new ')) {
        const parts = text.slice(5).trim().split(/\s+/);
        const maybePlan = (parts[parts.length - 1] || '').toUpperCase();
        const preset = PLAN_PRESETS[maybePlan] || PLAN_PRESETS['30D'];
        const clientName =
          PLAN_PRESETS[maybePlan] && parts.length > 1
            ? parts.slice(0, -1).join(' ')
            : parts.join(' ');
        const rec = apiKeyManager.createKey({
          name: clientName || 'Client',
          plan: preset.label,
          durationDays: preset.durationDays,
          limit: preset.limit,
        });
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: formatClientDeliveryMessageHtml(rec, options.getBaseOrigin()),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        });
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: formatClientCardHtml(rec),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          reply_markup: clientCardKeyboard(rec),
        });
        return;
      }

      const pending = pendingCreate.get(String(chatId));
      if (pending && text && !text.startsWith('/')) {
        pendingCreate.delete(String(chatId));
        const rec = apiKeyManager.createKey({
          name: text,
          plan: pending.plan,
          durationDays: pending.durationDays,
          limit: pending.limit,
        });
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: formatClientDeliveryMessageHtml(rec, options.getBaseOrigin()),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
        });
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: formatClientCardHtml(rec),
          parse_mode: 'HTML',
          disable_web_page_preview: true,
          reply_markup: clientCardKeyboard(rec),
        });
        return;
      }

      // Default helper reply
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: mainMenuText(),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
        reply_markup: mainMenuKeyboard(),
      });
      return;
    }

    // 2. Handle Inline Keyboard Callbacks
    if (update.callback_query) {
      const cq = update.callback_query;
      const fromId = cq.from?.id;
      const chatId = cq.message?.chat?.id;
      const msgId = cq.message?.message_id;
      const data = String(cq.data || '');

      if (!fromId || !chatId) return;
      if (!isAdminUser(fromId)) {
        await tgCall('answerCallbackQuery', {
          callback_query_id: cq.id,
          text: '⛔ অ্যাডমিন পারমিশন নেই',
          show_alert: true,
        });
        return;
      }

      await tgCall('answerCallbackQuery', { callback_query_id: cq.id });

      if (data === 'menu:home') {
        pendingCreate.delete(String(chatId));
        await sendOrEdit(chatId, msgId, mainMenuText(), mainMenuKeyboard());
        return;
      }

      if (data === 'menu:create') {
        const rows = Object.entries(PLAN_PRESETS).map(([code, p]) => [
          { text: p.buttonText, callback_data: `plan:${code}` },
        ]);
        rows.push([{ text: '🏠 মেইন মেনু', callback_data: 'menu:home' }]);
        await sendOrEdit(
          chatId,
          msgId,
          `➕ <b>নতুন API Key তৈরি করুন</b>\n\nপ্রথমে একটি প্ল্যান সিলেক্ট করুন:`,
          { inline_keyboard: rows }
        );
        return;
      }

      if (data.startsWith('plan:')) {
        const code = data.slice(5);
        const preset = PLAN_PRESETS[code];
        if (!preset) return;
        pendingCreate.set(String(chatId), {
          plan: preset.label,
          durationDays: preset.durationDays,
          limit: preset.limit,
          startedAt: Date.now(),
        });
        await sendOrEdit(
          chatId,
          msgId,
          `✍️ <b>প্ল্যান সিলেক্টেড:</b> ${escapeHtml(preset.label)} (${preset.durationDays} দিন • ${preset.limit === 0 ? 'আনলিমিটেড' : `${preset.limit} রিকোয়েস্ট`})\n\nএখন ক্লায়েন্টের নাম লিখে পাঠান (যেমন: <code>Shehab</code>):`,
          { inline_keyboard: [[{ text: '❌ বাতিল করুন', callback_data: 'menu:home' }]] }
        );
        return;
      }

      if (data.startsWith('menu:list:')) {
        const page = parseInt(data.slice('menu:list:'.length), 10) || 0;
        const view = clientListView(page);
        await sendOrEdit(chatId, msgId, view.text, view.reply_markup);
        return;
      }

      if (data === 'menu:stats') {
        const st = apiKeyManager.getStats();
        const base = options.getBaseOrigin().replace(/\/+$/, '');
        const text = [
          `📊 <b>সার্ভার ও API স্ট্যাটাস</b>`,
          ``,
          `🟢 <b>সার্ভার অবস্থা:</b> অনলাইন (Auto-Domain Active)`,
          `🌐 <b>API Base:</b> <code>${escapeHtml(base)}/api/v1</code>`,
          `🔄 <b>অটো-রিজলভড সোর্স:</b> <code>${escapeHtml(options.getActiveUpstreamOrigin())}</code>`,
          `👥 <b>মোট ক্লায়েন্ট:</b> ${st.totalKeys}`,
          `🟢 <b>চালু (Active):</b> ${st.activeKeys}`,
          `⏸️ <b>বন্ধ (Paused):</b> ${st.pausedKeys}`,
          `🔴 <b>মেয়াদ শেষ:</b> ${st.expiredKeys}`,
          `📈 <b>মোট API কল:</b> ${st.totalRequests}`,
        ].join('\n');
        await sendOrEdit(chatId, msgId, text, {
          inline_keyboard: [
            [{ text: '🔄 রিফ্রেশ', callback_data: 'menu:stats' }],
            [{ text: '🏠 মেইন মেনু', callback_data: 'menu:home' }],
          ],
        });
        return;
      }

      if (data === 'menu:docs') {
        const base = options.getBaseOrigin().replace(/\/+$/, '');
        const docText = [
          `📖 <b>API ডকুমেন্টেশন (All 12 Endpoints)</b>`,
          ``,
          `Base URL: <code>${escapeHtml(base)}/api/v1</code>`,
          `Auth: Header <code>X-API-Key</code> অথবা <code>?apiKey=YOUR_KEY</code>`,
          ``,
          `• <code>GET /home</code>`,
          `• <code>GET /categories</code>`,
          `• <code>GET /catalog?path=/anime&amp;page=1</code>`,
          `• <code>GET /search?q=Pushpa</code>`,
          `• <code>GET /suggest?q=Pushpa</code>`,
          `• <code>GET /hot-search</code>`,
          `• <code>GET /upcoming?page=1</code>`,
          `• <code>GET /details?title=Pushpa</code>`,
          `• <code>GET /stream?title=Pushpa&amp;se=1&amp;ep=1</code>`,
          `• <code>GET /related?title=Pushpa</code>`,
          `• <code>GET /notifications</code>`,
          `• <code>GET /me</code>`,
        ].join('\n');
        await sendOrEdit(chatId, msgId, docText, {
          inline_keyboard: [[{ text: '🏠 মেইন মেনু', callback_data: 'menu:home' }]],
        });
        return;
      }

      // Key actions: key:<action>:<id>
      if (data.startsWith('key:')) {
        const [, action, id] = data.split(':');
        if (!id) return;

        if (action === 'delconfirm') {
          apiKeyManager.deleteKey(id);
          const view = clientListView(0);
          await sendOrEdit(
            chatId,
            msgId,
            `🗑️ API Key (<code>#${escapeHtml(id)}</code>) স্থায়ীভাবে ডিলিট করা হয়েছে।\n\n${view.text}`,
            view.reply_markup
          );
          return;
        }

        let rec = apiKeyManager.getKeyById(id);
        if (!rec) {
          await sendOrEdit(chatId, msgId, `⚠️ এই API Key-টি পাওয়া যায়নি বা ডিলিট হয়ে গেছে।`, {
            inline_keyboard: [[{ text: '⬅️ ক্লায়েন্ট লিস্ট', callback_data: 'menu:list:0' }]],
          });
          return;
        }

        if (action === 'toggle') {
          rec = apiKeyManager.toggleActive(id) || rec;
        } else if (action === 'ext7') {
          rec = apiKeyManager.extendDays(id, 7) || rec;
        } else if (action === 'ext30') {
          rec = apiKeyManager.extendDays(id, 30) || rec;
        } else if (action === 'unl') {
          rec = apiKeyManager.toggleUnlimited(id) || rec;
        } else if (action === 'msg') {
          await tgCall('sendMessage', {
            chat_id: chatId,
            text: formatClientDeliveryMessageHtml(rec, options.getBaseOrigin()),
            parse_mode: 'HTML',
            disable_web_page_preview: true,
          });
          return;
        } else if (action === 'delask') {
          await sendOrEdit(
            chatId,
            msgId,
            `⚠️ আপনি কি নিশ্চিত <b>${escapeHtml(rec.name)}</b> (<code>#${escapeHtml(rec.id)}</code>) এর API Key ডিলিট করতে চান?\n\n⏳ সময় বাকি: ${formatRemainingBn(rec.expiresAt)}`,
            {
              inline_keyboard: [
                [
                  { text: '✅ হ্যাঁ, ডিলিট করুন', callback_data: `key:delconfirm:${rec.id}` },
                  { text: '❌ না, ফিরে যান', callback_data: `key:view:${rec.id}` },
                ],
              ],
            }
          );
          return;
        }

        await sendOrEdit(chatId, msgId, formatClientCardHtml(rec), clientCardKeyboard(rec));
      }
    }
  }

  async function startPolling(): Promise<void> {
    if (!token || pollingRunning) return;
    pollingRunning = true;

    // Clear any stale webhook so getUpdates works seamlessly
    await tgCall('deleteWebhook', { drop_pending_updates: false });
    await tgCall('setMyCommands', {
      commands: [
        { command: 'start', description: 'মেইন মেনু খুলুন' },
        { command: 'list', description: 'সব ক্লায়েন্টের API Key দেখুন' },
        { command: 'new', description: 'দ্রুত Key তৈরি (/new Name 30D)' },
      ],
    });
    console.log('[TelegramBot] Admin API Key Bot started (Long Polling active)');

    const loop = async () => {
      while (pollingRunning) {
        try {
          const res = await fetch(
            `https://api.telegram.org/bot${token}/getUpdates?timeout=25&offset=${lastUpdateId + 1}`,
            { signal: AbortSignal.timeout(35_000) }
          );
          if (res.ok) {
            const json = (await res.json()) as { ok?: boolean; result?: any[] };
            if (json?.ok && Array.isArray(json.result)) {
              for (const upd of json.result) {
                if (typeof upd.update_id === 'number' && upd.update_id > lastUpdateId) {
                  lastUpdateId = upd.update_id;
                }
                await handleUpdate(upd);
              }
            }
          } else {
            await new Promise((r) => setTimeout(r, 4000));
          }
        } catch {
          await new Promise((r) => setTimeout(r, 3500));
        }
      }
    };
    void loop();
  }

  return {
    isEnabled,
    startPolling,
    handleUpdate,
    getWebhookSecretToken,
  };
}
