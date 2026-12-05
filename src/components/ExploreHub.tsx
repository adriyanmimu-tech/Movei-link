import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, Compass, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { ALL_CATEGORIES, CURATED_COLLECTION_CARDS } from '../config/catalogData';
import type { CategoryOption } from '../types/cinema';
import { optimizePosterUrl } from '../shared/mlbdUtils';

interface ExploreHubProps {
  currentCategory: CategoryOption;
  adultUnlocked: boolean;
  onUnlockAdult: () => void;
  onSelectCategory: (cat: CategoryOption) => void;
  onBackHome: () => void;
}

export const ExploreHub: React.FC<ExploreHubProps> = ({
  currentCategory,
  adultUnlocked,
  onUnlockAdult,
  onSelectCategory,
  onBackHome,
}) => {
  const [confirmAdultCat, setConfirmAdultCat] = useState<CategoryOption | null>(null);

  const handleCatClick = (cat: CategoryOption) => {
    if (cat.isAdult && !adultUnlocked) {
      setConfirmAdultCat(cat);
      return;
    }
    onSelectCategory(cat);
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="px-3.5 sm:px-6 lg:px-10 pt-4 space-y-6"
    >
      <div className="rounded-[28px] liquid-glass p-5 sm:p-7 space-y-7">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.08] pb-5">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_8px_24px_rgba(229,193,122,0.35)] shrink-0">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg sm:text-2xl font-black text-[#F5F2EB] tracking-tight">
                Explore Categories &amp; Franchises
              </h1>
              <p className="text-xs text-[#9E9AA6] mt-0.5">
                যেকোনো ক্যাটাগরি বা ফ্র্যাঞ্চাইজি কালেকশনে ট্যাপ করে পুরো ক্যাটালগ দেখুন
              </p>
            </div>
          </div>
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onBackHome}
            className="px-4 py-2 rounded-full gold-btn text-xs font-extrabold flex items-center gap-1.5 shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back Home</span>
          </motion.button>
        </div>

        {/* Curated Poster Mosaic Collections */}
        <div className="space-y-3.5">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#E5C17A]" />
            <h2 className="text-sm sm:text-base font-extrabold text-[#F8E2B4] tracking-wide">
              Popular Franchise Collections
            </h2>
          </div>
          <div className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-1.5">
            {CURATED_COLLECTION_CARDS.map((coll) => (
              <motion.button
                key={coll.path}
                whileHover={{ y: -3 }}
                whileTap={{ scale: 0.97 }}
                type="button"
                onClick={() =>
                  onSelectCategory({
                    label: coll.title,
                    bnLabel: coll.bnTitle,
                    path: coll.path,
                    group: 'collection',
                  })
                }
                className="w-[220px] sm:w-[250px] shrink-0 rounded-[22px] liquid-card hover-sheen hover:border-[#E5C17A]/50 p-3 text-left flex flex-col justify-between transition-colors group cursor-pointer"
              >
                <div className="grid grid-cols-2 gap-1.5 aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#050507] mb-2.5 border border-white/[0.06]">
                  {coll.posters.map((posterUrl, pIdx) => (
                    <div key={pIdx} className="w-full h-full overflow-hidden bg-[#101219]">
                      <img
                        src={optimizePosterUrl(posterUrl)}
                        alt=""
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-[#F5F2EB] line-clamp-1 group-hover:text-[#F8E2B4] transition-colors">
                    {coll.title}
                  </h3>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-[#9E9AA6] gap-2">
                    <span className="truncate">{coll.bnTitle}</span>
                    <span className="font-mono text-[#E5C17A] font-bold shrink-0">
                      {coll.countLabel}
                    </span>
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </div>

        {(
          [
            { group: 'zone', title: 'Featured Zones' },
            { group: 'language', title: 'Languages & Audio Dubs' },
            { group: 'genre', title: 'Movie & Anime Genres' },
            { group: 'collection', title: 'All Curated Collections' },
          ] as const
        ).map((section) => {
          const groupItems = ALL_CATEGORIES.filter((c) => c.group === section.group);
          if (groupItems.length === 0) return null;
          return (
            <div key={section.group} className="space-y-3">
              <h2 className="text-xs sm:text-sm font-extrabold uppercase tracking-[0.12em] text-[#E5C17A]/90">
                {section.title}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5 sm:gap-3">
                {groupItems.map((cat) => {
                  const active = currentCategory.path === cat.path;
                  return (
                    <motion.button
                      key={cat.path}
                      whileHover={{ y: -2 }}
                      whileTap={{ scale: 0.97 }}
                      type="button"
                      onClick={() => handleCatClick(cat)}
                      className={`min-h-[58px] px-4 py-2.5 rounded-2xl text-left transition-all border flex flex-col justify-center cursor-pointer ${
                        active
                          ? 'bg-[#E5C17A]/16 text-[#F8E2B4] border-[#E5C17A]/65 shadow-[0_8px_24px_-8px_rgba(229,193,122,0.35)]'
                          : 'bg-white/[0.035] text-[#F5F2EB] border-white/[0.07] hover:bg-white/[0.06] hover:border-[#E5C17A]/40'
                      }`}
                    >
                      <span className="text-xs sm:text-[13px] font-bold truncate flex items-center gap-1.5">
                        {cat.isAdult && !adultUnlocked && (
                          <Lock className="w-3 h-3 text-[#E5C17A] shrink-0" />
                        )}
                        <span className="truncate">{cat.label}</span>
                      </span>
                      <span className="text-[11px] text-[#9E9AA6] truncate mt-0.5">
                        {cat.bnLabel}
                      </span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* 18+ Age Gate Confirmation */}
      <AnimatePresence>
        {confirmAdultCat && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            role="dialog"
            aria-modal="true"
            onClick={() => setConfirmAdultCat(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-[28px] liquid-glass-strong border border-[#E5C17A]/30 p-6 space-y-5 text-center"
            >
              <div className="w-13 h-13 rounded-2xl bg-[#E5C17A]/15 border border-[#E5C17A]/40 text-[#E5C17A] flex items-center justify-center mx-auto">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-extrabold text-[#F5F2EB]">18+ বয়স নিশ্চিতকরণ</h3>
                <p className="text-xs text-[#A4A0AE] leading-relaxed">
                  এই ক্যাটাগরিতে প্রাপ্তবয়স্ক (18+) কনটেন্ট রয়েছে। আপনার বয়স ১৮ বছর বা তার বেশি হলে তবেই প্রবেশ করুন।
                </p>
              </div>
              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmAdultCat(null)}
                  className="flex-1 min-h-[44px] rounded-full liquid-pill hover:bg-white/10 text-xs font-bold text-[#F5F2EB] transition-colors cursor-pointer"
                >
                  ফিরে যান
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = confirmAdultCat;
                    setConfirmAdultCat(null);
                    onUnlockAdult();
                    onSelectCategory(target);
                  }}
                  className="flex-1 min-h-[44px] rounded-full gold-btn text-xs font-extrabold cursor-pointer"
                >
                  আমি ১৮+ (প্রবেশ করুন)
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.main>
  );
};
