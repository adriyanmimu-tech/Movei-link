import React, { useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Globe,
  PlusSquare,
  Share,
  Share2,
  Smartphone,
  X,
} from 'lucide-react';

interface PWAInstallModalProps {
  isOpen: boolean;
  onClose: () => void;
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onTriggerInstall: () => Promise<boolean>;
}

export const PWAInstallModal: React.FC<PWAInstallModalProps> = ({
  isOpen,
  onClose,
  isInstallable,
  isInstalled,
  isIOS,
  onTriggerInstall,
}) => {
  const [copiedLink, setCopiedLink] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const liveUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : '';

  const handleCopyLiveLink = async () => {
    try {
      await navigator.clipboard.writeText(liveUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'CinePulse HD — Movie, Series & Anime App',
          text: 'Ad-free HD Movie, Web Series & Anime Streaming App (iPhone & Android)',
          url: liveUrl,
        });
        return;
      } catch (err: any) {
        if (err?.name === 'AbortError') return;
      }
    }
    handleCopyLiveLink();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pwa-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#0e1017] border-t sm:border border-white/12 rounded-t-3xl sm:rounded-3xl w-full max-w-md p-5 sm:p-6 space-y-4 shadow-2xl max-h-[90dvh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#e11d48]/15 border border-[#e11d48]/40 text-rose-400 flex items-center justify-center shrink-0">
              <Smartphone className="w-6 h-6" />
            </div>
            <div>
              <h3 id="pwa-modal-title" className="text-base font-extrabold text-white">
                Install &amp; Share Live App
              </h3>
              <p className="text-xs text-slate-400">
                iPhone, Android ও সব ডিভাইসের জন্য ফুল-স্ক্রিন অ্যাপ
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 flex items-center justify-center transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Share Public Live App Link */}
        <div className="rounded-2xl bg-[#07080c] border border-[#e11d48]/25 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-rose-400 flex items-center gap-1.5">
              <Globe className="w-3.5 h-3.5" />
              <span>সবার জন্য লাইভ অ্যাপ লিংক (Share Link)</span>
            </span>
            <span className="px-2 py-0.5 rounded-full bg-[#e11d48]/15 text-rose-400 text-[10px] font-bold">
              LIVE
            </span>
          </div>

          <div className="flex items-center gap-2 bg-[#161923] border border-white/10 rounded-xl px-3 py-1.5">
            <input
              type="text"
              readOnly
              value={liveUrl}
              className="flex-1 bg-transparent text-xs text-slate-200 font-mono focus:outline-none truncate"
            />
            <button
              type="button"
              onClick={handleCopyLiveLink}
              className="min-h-[32px] px-3 py-1 rounded-lg bg-[#e11d48] hover:bg-[#be123c] text-white font-extrabold text-[11px] flex items-center gap-1 shrink-0"
            >
              {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedLink ? 'Copied' : 'Copy'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleNativeShare}
            className="w-full min-h-[42px] py-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 transition-colors"
          >
            <Share2 className="w-4 h-4 text-rose-400" />
            <span>বন্ধুদের সাথে অ্যাপ লিংক শেয়ার করুন</span>
          </button>
        </div>

        {/* Install Status */}
        {isInstalled ? (
          <div className="rounded-2xl bg-emerald-950/50 border border-emerald-500/35 p-4 flex items-center gap-3 text-emerald-200 text-xs">
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>অ্যাপটি ইতিমধ্যে আপনার ডিভাইসের হোম স্ক্রিনে ইনস্টল করা আছে!</span>
          </div>
        ) : (
          <div className="space-y-3.5">
            {isInstallable && (
              <button
                type="button"
                onClick={async () => {
                  const ok = await onTriggerInstall();
                  if (ok) onClose();
                }}
                className="w-full min-h-[48px] px-4 py-3 rounded-2xl bg-[#e11d48] hover:bg-[#be123c] text-white font-extrabold text-sm flex items-center justify-center gap-2 shadow-[0_8px_25px_rgba(225,29,72,0.35)] transition-all"
              >
                <Download className="w-4 h-4 stroke-[2.5]" />
                <span>1-Tap Install App (Android / Chrome)</span>
              </button>
            )}

            {isIOS ? (
              <div className="rounded-2xl bg-[#07080c] border border-white/10 p-4 space-y-3">
                <div className="text-xs font-extrabold text-white flex items-center justify-between">
                  <span>iPhone / iPad (Safari) হোম স্ক্রিনে অ্যাপ করার নিয়ম:</span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-slate-300">
                    iOS Safari
                  </span>
                </div>

                <div className="flex items-start gap-3 text-xs text-slate-300">
                  <div className="w-6 h-6 rounded-lg bg-[#161923] border border-[#e11d48]/40 flex items-center justify-center text-rose-400 shrink-0 font-extrabold">
                    1
                  </div>
                  <div className="leading-relaxed">
                    আইফোনের <strong className="text-white">Safari</strong> ব্রাউজারে এই লিংকটি ওপেন করে নিচে থাকা{' '}
                    <strong className="text-white">Share</strong> বাটনে ট্যাপ করুন।
                    <span className="inline-flex items-center ml-1.5 px-1.5 py-0.5 rounded bg-white/10 text-rose-400">
                      <Share className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3 text-xs text-slate-300">
                  <div className="w-6 h-6 rounded-lg bg-[#161923] border border-[#e11d48]/40 flex items-center justify-center text-rose-400 shrink-0 font-extrabold">
                    2
                  </div>
                  <div className="leading-relaxed">
                    নিচে স্ক্রল করে <strong className="text-white">Add to Home Screen</strong> অপশনে ট্যাপ করুন।
                    <span className="inline-flex items-center ml-1.5 px-1.5 py-0.5 rounded bg-white/10 text-amber-300">
                      <PlusSquare className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3 text-xs text-slate-300">
                  <div className="w-6 h-6 rounded-lg bg-[#161923] border border-[#e11d48]/40 flex items-center justify-center text-rose-400 shrink-0 font-extrabold">
                    3
                  </div>
                  <div className="leading-relaxed">
                    উপরে ডান কোণায় <strong className="text-white">Add</strong> বাটনে ট্যাপ করলেই আপনার আইফোনে{' '}
                    <strong className="text-rose-400">CinePulse</strong> নেটিভ অ্যাপ হিসেবে যুক্ত হবে!
                  </div>
                </div>
              </div>
            ) : !isInstallable ? (
              <div className="rounded-2xl bg-[#07080c] border border-white/10 p-4 space-y-2 text-xs text-slate-300 leading-relaxed">
                <div className="font-extrabold text-white">Android / Chrome ইনস্টল গাইড:</div>
                <p>
                  ব্রাউজারের উপরে ডান দিকের মেনু (⋮) থেকে <strong className="text-white">Add to Home screen</strong> বা{' '}
                  <strong className="text-white">Install app</strong> অপশনে ট্যাপ করুন।
                </p>
              </div>
            ) : null}
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold transition-colors"
        >
          বন্ধ করুন
        </button>
      </div>
    </div>
  );
};
