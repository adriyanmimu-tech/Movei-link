import React, { useState } from 'react';
import { Bookmark, Film, Play, Star } from 'lucide-react';
import type { MovieCardItem } from '../types/cinema';
import { isUploadedWithinMinutes } from '../utils/timeAgo';
import { optimizePosterUrl } from '../shared/mlbdUtils';

export function formatShortLanguage(lang: string): string {
  const up = (lang || '').toUpperCase();
  if (up.includes('BANGLA') || up.includes('BENGALI')) return 'Bengali';
  if (up.includes('HINDI')) return 'Hindi';
  if (up.includes('TAMIL')) return 'Tamil';
  if (up.includes('TELUGU')) return 'Telugu';
  if (up.includes('JAP')) return 'Anime';
  if (up.includes('KOR')) return 'Korean';
  if (up.includes('DUAL') || up.includes('MULTI')) return 'Dual Audio';
  return 'English';
}

interface MovieCardProps {
  item: MovieCardItem;
  isSaved: boolean;
  rankBadge?: number;
  onSelect: (movie: MovieCardItem) => void;
  onToggleWatchlist: (movie: MovieCardItem) => void;
  onPrefetch?: (movie: MovieCardItem) => void;
}

export const MovieCard: React.FC<MovieCardProps> = ({
  item,
  isSaved,
  rankBadge,
  onSelect,
  onToggleWatchlist,
  onPrefetch,
}) => {
  const [imgBroken, setImgBroken] = useState(false);
  const posterUrl = optimizePosterUrl(item.poster);
  const hasBrokenImg = imgBroken || !posterUrl;
  const isJustUploaded = isUploadedWithinMinutes(item.timeAgo);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(item);
    }
  };

  return (
    <article
      role="button"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => onPrefetch?.(item)}
      onTouchStart={() => onPrefetch?.(item)}
      onClick={() => onSelect(item)}
      className="group relative rounded-2xl overflow-hidden glass-card hover:border-[#e11d48]/60 hover:shadow-[0_12px_32px_rgba(225,29,72,0.18)] transition-all duration-300 flex flex-col cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d48]"
    >
      <div className="relative aspect-[2/3] w-full bg-[#090b10] overflow-hidden">
        {!hasBrokenImg ? (
          <img
            src={posterUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={() => setImgBroken(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-[#19111a] to-[#090b10]">
            <Film className="w-7 h-7 text-[#e11d48] mb-2 opacity-80" />
            <span className="text-[11px] font-bold text-slate-300 line-clamp-3">
              {item.title}
            </span>
          </div>
        )}

        {/* Center Play Reveal on Desktop Hover */}
        <div className="pointer-events-none absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <div className="w-11 h-11 rounded-full bg-[#e11d48]/95 text-white flex items-center justify-center shadow-[0_0_24px_rgba(225,29,72,0.65)] scale-90 group-hover:scale-100 transition-transform duration-300">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>

        {/* Top-Left: Rank or Bookmark */}
        {rankBadge !== undefined ? (
          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-[#e11d48] text-white text-[10px] font-black shadow-[0_4px_12px_rgba(225,29,72,0.5)]">
            #{rankBadge}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(item);
            }}
            aria-label={isSaved ? 'Remove from watchlist' : 'Save to watchlist'}
            className={`absolute top-1.5 left-1.5 w-8 h-8 rounded-xl backdrop-blur-md flex items-center justify-center transition-all ${
              isSaved
                ? 'bg-[#e11d48] text-white shadow-[0_4px_12px_rgba(225,29,72,0.5)]'
                : 'bg-black/60 text-white/85 hover:bg-black/80 hover:text-white border border-white/10'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        )}

        {/* Top-Right Language Tag */}
        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/70 backdrop-blur-md text-[9px] sm:text-[10px] font-bold text-slate-100 border border-white/10">
          {formatShortLanguage(item.language)}
        </span>

        {/* Bottom Scrim: Episode/Quality + Star Rating */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#07080c] via-[#07080c]/75 to-transparent px-2.5 pt-6 pb-2 flex items-center justify-between gap-1.5 text-[10px]">
          <span className="font-bold text-rose-400 truncate">
            {item.episodePill || item.quality}
          </span>
          <span className="text-amber-400 font-bold flex items-center gap-0.5 shrink-0">
            <Star className="w-2.5 h-2.5 fill-current" />
            <span>{item.rating || '9.0'}</span>
          </span>
        </div>
      </div>

      <div className="p-2.5 flex-1 flex flex-col justify-between gap-1">
        <h3 className="text-xs sm:text-sm font-bold text-slate-100 line-clamp-1 group-hover:text-rose-400 transition-colors">
          {item.title}
        </h3>
        <div className="flex items-center justify-between text-[10px] text-slate-400">
          <span
            className={`font-semibold truncate ${
              isJustUploaded ? 'text-rose-400' : 'text-amber-300/90'
            }`}
          >
            {item.timeAgo}
          </span>
          <span className="font-mono tabular-nums text-slate-400 shrink-0 hidden sm:inline">
            {item.views}
          </span>
        </div>
      </div>
    </article>
  );
};

export const MovieCardSkeleton: React.FC = () => (
  <div className="rounded-2xl overflow-hidden glass-card flex flex-col">
    <div className="aspect-[2/3] w-full skeleton-shimmer" />
    <div className="p-2.5 space-y-2">
      <div className="h-3.5 w-4/5 rounded skeleton-shimmer" />
      <div className="h-2.5 w-1/2 rounded skeleton-shimmer" />
    </div>
  </div>
);
