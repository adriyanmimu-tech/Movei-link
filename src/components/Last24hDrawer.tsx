import React, { useEffect, useState } from 'react';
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
      <div className="w-full h-full flex items-center justify-center bg-[#141722]">
        <Film className="w-5 h-5 text-rose-400/80" />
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

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="last-24h-title"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88dvh] rounded-t-3xl sm:rounded-3xl bg-[#0e1017] border border-white/12 flex flex-col overflow-hidden shadow-2xl"
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#e11d48]/15 border border-[#e11d48]/40 flex items-center justify-center text-rose-400">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 id="last-24h-title" className="text-base sm:text-lg font-extrabold text-white">
                Last 24 Hours · নতুন আপলোড
              </h2>
              <p className="text-xs text-slate-400">
                গত ২৪ ঘণ্টায় আপলোড হওয়া নতুন মুভি, সিরিজ ও এপিসোড ({items.length})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close 24h updates"
            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-2.5 bg-[#07080c] border-b border-white/5 flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'ALL', label: 'All Updates' },
              { id: 'MOVIE', label: 'Movies' },
              { id: 'SERIES', label: 'Web Series & Drama' },
              { id: 'ANIME', label: 'Anime' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeFilter(t.id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                filter === t.id
                  ? 'bg-[#e11d48] text-white'
                  : 'bg-[#161923] text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto divide-y divide-white/5 space-y-1 flex-1">
          {items.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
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
                className="w-full py-2.5 px-2.5 hover:bg-white/5 rounded-2xl flex items-center gap-3.5 text-left transition-colors"
              >
                <span className="w-6 text-xs font-mono font-bold text-slate-500 text-center shrink-0">
                  {idx + 1}
                </span>
                <div className="w-12 h-16 rounded-xl overflow-hidden bg-[#07080c] shrink-0 border border-white/10">
                  <DrawerThumb poster={item.poster} title={item.title} />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-xs sm:text-sm font-bold text-white truncate">
                    {item.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-400">
                    <span className="text-rose-400 font-semibold">
                      {formatShortLanguage(item.language)}
                    </span>
                    <span>·</span>
                    <span>{item.episodePill || item.quality}</span>
                    <span>·</span>
                    <span className="text-amber-300 font-medium">{item.timeAgo}</span>
                  </div>
                </div>
                <div className="w-9 h-9 rounded-full bg-[#e11d48]/15 text-rose-400 flex items-center justify-center shrink-0">
                  <Play className="w-4 h-4 fill-current ml-0.5" />
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
