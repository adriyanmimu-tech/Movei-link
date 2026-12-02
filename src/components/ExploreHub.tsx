import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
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
    <main className="px-3.5 sm:px-8 pt-3 space-y-6">
      <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold text-white">
              Explore Categories &amp; Franchises
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              যেকোনো ক্যাটাগরি বা ফ্র্যাঞ্চাইজি কালেকশনে ট্যাপ করে পুরো ক্যাটালগ দেখুন
            </p>
          </div>
          <button
            type="button"
            onClick={onBackHome}
            className="px-4 py-2 rounded-full bg-[#e11d48] hover:bg-[#be123c] text-white text-xs font-extrabold transition-colors shrink-0"
          >
            Back Home
          </button>
        </div>

        {/* Curated Poster Mosaic Collections */}
        <div className="space-y-3">
          <h2 className="text-sm font-extrabold text-rose-400">Popular Franchise Collections</h2>
          <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar pb-1">
            {CURATED_COLLECTION_CARDS.map((coll) => (
              <button
                key={coll.path}
                type="button"
                onClick={() =>
                  onSelectCategory({
                    label: coll.title,
                    bnLabel: coll.bnTitle,
                    path: coll.path,
                    group: 'collection',
                  })
                }
                className="w-[215px] sm:w-[240px] shrink-0 rounded-2xl glass-card hover:border-[#e11d48]/60 p-2.5 text-left flex flex-col justify-between transition-all group cursor-pointer"
              >
                <div className="grid grid-cols-2 gap-1.5 aspect-[16/10] w-full rounded-xl overflow-hidden bg-[#07080c] mb-2">
                  {coll.posters.map((posterUrl, pIdx) => (
                    <div key={pIdx} className="w-full h-full overflow-hidden bg-[#11141d]">
                      <img
                        src={optimizePosterUrl(posterUrl)}
                        alt=""
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                  ))}
                </div>
                <div>
                  <h3 className="text-xs sm:text-sm font-extrabold text-white line-clamp-1 group-hover:text-rose-400">
                    {coll.title}
                  </h3>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 gap-2">
                    <span className="truncate">{coll.bnTitle}</span>
                    <span className="font-mono text-rose-400 font-bold shrink-0">
                      {coll.countLabel}
                    </span>
                  </div>
                </div>
              </button>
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
              <h2 className="text-sm font-extrabold text-rose-400">{section.title}</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                {groupItems.map((cat) => (
                  <button
                    key={cat.path}
                    type="button"
                    onClick={() => handleCatClick(cat)}
                    className={`min-h-[54px] px-3.5 py-2.5 rounded-2xl text-left transition-colors border flex flex-col justify-center ${
                      currentCategory.path === cat.path
                        ? 'bg-[#e11d48]/20 text-white border-[#e11d48]'
                        : 'bg-[#12151f] text-slate-200 border-white/5 hover:border-[#e11d48]/50'
                    }`}
                  >
                    <span className="text-xs font-bold truncate flex items-center gap-1.5">
                      {cat.isAdult && !adultUnlocked && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                      <span className="truncate">{cat.label}</span>
                    </span>
                    <span className="text-[11px] text-slate-400 truncate mt-0.5">
                      {cat.bnLabel}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* 18+ Age Gate Confirmation */}
      {confirmAdultCat && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setConfirmAdultCat(null)}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#0e1017] border border-white/15 p-6 space-y-4 text-center shadow-2xl"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#e11d48]/15 border border-[#e11d48]/40 text-rose-400 flex items-center justify-center mx-auto">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h3 className="text-base font-extrabold text-white">18+ বয়স নিশ্চিতকরণ</h3>
              <p className="text-xs text-slate-400 leading-relaxed">
                এই ক্যাটাগরিতে প্রাপ্তবয়স্ক (18+) কনটেন্ট রয়েছে। আপনার বয়স ১৮ বছর বা তার বেশি হলে তবেই প্রবেশ করুন।
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setConfirmAdultCat(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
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
                className="flex-1 min-h-[44px] rounded-xl bg-[#e11d48] hover:bg-[#be123c] text-xs font-extrabold text-white"
              >
                আমি ১৮+ (প্রবেশ করুন)
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
