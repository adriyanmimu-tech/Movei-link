import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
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
          title: 'CinePulse — Obsidian Cinema, Series & Anime App',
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
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-modal-title"
          className="fixed inset-0 z-50 bg-black/82 backdrop-blur-xl flex items-end sm:items-center justify-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
            className="liquid-glass-strong border-t sm:border border-[#E5C17A]/25 rounded-t-[30px] sm:rounded-[30px] w-full max-w-md p-5 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_8px_22px_rgba(229,193,122,0.38)] shrink-0">
                  <Smartphone className="w-6 h-6" />
                </div>
                <div>
                  <h3 id="pwa-modal-title" className="text-base font-black text-[#F5F2EB]">
                    Install &amp; Share Live App
                  </h3>
                  <p className="text-xs text-[#9E9AA6]">
                    iPhone, Android ও সব ডিভাইসের জন্য ফুল-স্ক্রিন অ্যাপ
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close install guide"
                className="min-h-[42px] min-w-[42px] rounded-full liquid-pill hover:bg-white/10 text-[#D6D1C7] flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Share Public Live App Link */}
            <div className="rounded-2xl bg-[#050507]/65 border border-[#E5C17A]/25 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F8E2B4] flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-[#E5C17A]" />
                  <span>সবার জন্য লাইভ অ্যাপ লিংক (Share Link)</span>
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#E5C17A]/18 border border-[#E5C17A]/35 text-[#F8E2B4] text-[10px] font-bold">
                  LIVE
                </span>
              </div>

              <div className="flex items-center gap-2 bg-white/[0.04] border border-white/10 rounded-full px-3.5 py-1.5">
                <input
                  type="text"
                  readOnly
                  value={liveUrl}
                  className="flex-1 bg-transparent text-xs text-[#D6D1C7] font-mono focus:outline-none truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyLiveLink}
                  className="min-h-[30px] px-3.5 py-1 rounded-full gold-btn font-extrabold text-[11px] flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? 'Copied' : 'Copy'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleNativeShare}
                className="w-full min-h-[42px] py-2.5 rounded-full liquid-pill hover:border-[#E5C17A]/40 text-[#F5F2EB] font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[#E5C17A]" />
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
                    className="w-full min-h-[48px] px-4 py-3 rounded-full gold-btn font-extrabold text-sm flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4 stroke-[2.5]" />
                    <span>1-Tap Install App (Android / Chrome)</span>
                  </button>
                )}

                {isIOS ? (
                  <div className="rounded-2xl bg-[#050507]/65 border border-white/[0.08] p-4 space-y-3">
                    <div className="text-xs font-extrabold text-[#F5F2EB] flex items-center justify-between">
                      <span>iPhone / iPad (Safari) হোম স্ক্রিনে অ্যাপ করার নিয়ম:</span>
                      <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-[#D6D1C7]">
                        iOS Safari
                      </span>
                    </div>

                    <div className="flex items-start gap-3 text-xs text-[#B5B0BE]">
                      <div className="w-6 h-6 rounded-full bg-[#E5C17A]/16 border border-[#E5C17A]/45 flex items-center justify-center text-[#F8E2B4] shrink-0 font-extrabold">
                        1
                      </div>
                      <div className="leading-relaxed">
                        আইফোনের <strong className="text-[#F5F2EB]">Safari</strong> ব্রাউজারে এই লিংকটি ওপেন করে নিচে থাকা{' '}
                        <strong className="text-[#F5F2EB]">Share</strong> বাটনে ট্যাপ করুন।
                        <span className="inline-flex items-center ml-1.5 px-1.5 py-0.5 rounded bg-white/10 text-[#E5C17A]">
                          <Share className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 text-xs text-[#B5B0BE]">
                      <div className="w-6 h-6 rounded-full bg-[#E5C17A]/16 border border-[#E5C17A]/45 flex items-center justify-center text-[#F8E2B4] shrink-0 font-extrabold">
                        2
                      </div>
                      <div className="leading-relaxed">
                        নিচে স্ক্রল করে <strong className="text-[#F5F2EB]">Add to Home Screen</strong> অপশনে ট্যাপ করুন।
                        <span className="inline-flex items-center ml-1.5 px-1.5 py-0.5 rounded bg-white/10 text-[#F8E2B4]">
                          <PlusSquare className="w-3.5 h-3.5" />
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 text-xs text-[#B5B0BE]">
                      <div className="w-6 h-6 rounded-full bg-[#E5C17A]/16 border border-[#E5C17A]/45 flex items-center justify-center text-[#F8E2B4] shrink-0 font-extrabold">
                        3
                      </div>
                      <div className="leading-relaxed">
                        উপরে ডান কোণায় <strong className="text-[#F5F2EB]">Add</strong> বাটনে ট্যাপ করলেই আপনার আইফোনে{' '}
                        <strong className="text-[#F8E2B4]">CinePulse</strong> নেটিভ অ্যাপ হিসেবে যুক্ত হবে!
                      </div>
                    </div>
                  </div>
                ) : !isInstallable ? (
                  <div className="rounded-2xl bg-[#050507]/65 border border-white/[0.08] p-4 space-y-2 text-xs text-[#B5B0BE] leading-relaxed">
                    <div className="font-extrabold text-[#F5F2EB]">Android / Chrome ইনস্টল গাইড:</div>
                    <p>
                      ব্রাউজারের উপরে ডান দিকের মেনু (⋮) থেকে{' '}
                      <strong className="text-[#F5F2EB]">Add to Home screen</strong> বা{' '}
                      <strong className="text-[#F5F2EB]">Install app</strong> অপশনে ট্যাপ করুন।
                    </p>
                  </div>
                ) : null}
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[44px] rounded-full liquid-pill hover:bg-white/10 text-[#F5F2EB] text-xs font-bold transition-colors cursor-pointer"
            >
              বন্ধ করুন
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
