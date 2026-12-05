import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Film, Play, X } from 'lucide-react';
import type { MovieCardItem } from '../types/cinema';
import { optimizePosterUrl } from '../shared/mlbdUtils';
import { formatShortLanguage } from './MovieCard';

export type Last24hFilter = 'ALL' | 'MOVIE' | 'SERIES' | 'ANIME';

interface Last24hDrawerProps {
  isOpen: boolean;
  items: MovieCardItem[];
  filter: Last24hFilter;
  onChangeFilter: (f: Last24hFilter) => void;
  onSelectMovie: (movie: MovieCardItem) => void;
  onPrefetch?: (movie: MovieCardItem) => void;
  onClose: () => void;
}

const DrawerThumb: React.FC<{ poster?: string; title: string }> = ({ poster, title }) => {
  const [broken, setBroken] = useState(false);
  const src = optimizePosterUrl(poster);
  if (!src || broken) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#101219]">
        <Film className="w-5 h-5 text-[#E5C17A]/70" />
      </div>
    );
  }
  return (
    <img
      src={src}
      alt={title}
      referrerPolicy="no-referrer"
      loading="lazy"
      decoding="async"
      onError={() => setBroken(true)}
      className="w-full h-full object-cover"
    />
  );
};

export const Last24hDrawer: React.FC<Last24hDrawerProps> = ({
  isOpen,
  items,
  filter,
  onChangeFilter,
  onSelectMovie,
  onPrefetch,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="last-24h-title"
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <motion.div
            initial={{ opacity: 0, y: 36, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.97 }}
            transition={{ type: 'spring', stiffness: 400, damping: 34 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[88dvh] rounded-t-[30px] sm:rounded-[30px] liquid-glass-strong border border-[#E5C17A]/25 flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-white/[0.08] flex items-center justify-between">
              <div className="flex items-center gap-3.5">
                <div className="w-11 h-11 rounded-2xl gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_6px_20px_rgba(229,193,122,0.38)] shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <h2 id="last-24h-title" className="text-base sm:text-lg font-black text-[#F5F2EB]">
                    Last 24 Hours · নতুন আপলোড
                  </h2>
                  <p className="text-xs text-[#9E9AA6]">
                    গত ২৪ ঘণ্টায় আপলোড হওয়া নতুন মুভি, সিরিজ ও এপিসোড ({items.length})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close 24h updates"
                className="min-w-[42px] min-h-[42px] rounded-full liquid-pill hover:bg-white/10 flex items-center justify-center text-[#D6D1C7] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-5 py-3 bg-[#050507]/60 border-b border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar">
              {(
                [
                  { id: 'ALL', label: 'All Updates' },
                  { id: 'MOVIE', label: 'Movies' },
                  { id: 'SERIES', label: 'Web Series & Drama' },
                  { id: 'ANIME', label: 'Anime' },
                ] as const
              ).map((t) => {
                const active = filter === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onChangeFilter(t.id)}
                    className={`relative px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                      active ? 'text-[#050507]' : 'text-[#B5B0BE] hover:text-[#F5F2EB]'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="last24hFilterPill"
                        transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                        className="absolute inset-0 rounded-full gold-gradient-bg shadow-[0_4px_14px_rgba(229,193,122,0.35)]"
                      />
                    )}
                    {!active && (
                      <span className="absolute inset-0 rounded-full bg-white/[0.05] border border-white/[0.07]" />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-4 overflow-y-auto divide-y divide-white/[0.05] space-y-1 flex-1">
              {items.length === 0 ? (
                <div className="py-12 text-center text-sm text-[#9E9AA6]">
                  এই ক্যাটাগরিতে সাম্প্রতিক কোনো আপলোড পাওয়া যায়নি।
                </div>
              ) : (
                items.map((item, idx) => (
                  <button
                    key={item.path + idx}
                    type="button"
                    onMouseEnter={() => onPrefetch?.(item)}
                    onTouchStart={() => onPrefetch?.(item)}
                    onClick={() => {
                      onClose();
                      onSelectMovie(item);
                    }}
                    className="w-full py-2.5 px-2.5 hover:bg-white/[0.05] rounded-2xl flex items-center gap-3.5 text-left transition-colors group cursor-pointer"
                  >
                    <span className="w-6 text-xs font-mono font-bold text-[#E5C17A]/70 text-center shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="w-12 h-16 rounded-xl overflow-hidden bg-[#050507] shrink-0 border border-white/10">
                      <DrawerThumb poster={item.poster} title={item.title} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="text-xs sm:text-sm font-bold text-[#F5F2EB] group-hover:text-[#F8E2B4] transition-colors truncate">
                        {item.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-[#9E9AA6]">
                        <span className="text-[#E5C17A] font-semibold">
                          {formatShortLanguage(item.language)}
                        </span>
                        <span className="opacity-40">·</span>
                        <span>{item.episodePill || item.quality}</span>
                        <span className="opacity-40">·</span>
                        <span className="text-[#D6D1C7] font-medium">{item.timeAgo}</span>
                      </div>
                    </div>
                    <div className="w-9 h-9 rounded-full bg-[#E5C17A]/14 group-hover:bg-[#E5C17A] text-[#E5C17A] group-hover:text-[#050507] flex items-center justify-center shrink-0 transition-all">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </div>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
