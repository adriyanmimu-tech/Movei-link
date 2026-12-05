import React, { useState } from 'react';
import { motion } from 'motion/react';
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
    <motion.article
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.975 }}
      transition={{ type: 'spring', stiffness: 360, damping: 26 }}
      role="button"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => onPrefetch?.(item)}
      onTouchStart={() => onPrefetch?.(item)}
      onClick={() => onSelect(item)}
      className="group relative rounded-[20px] overflow-hidden liquid-card hover-sheen hover:border-[#E5C17A]/45 hover:shadow-[0_20px_44px_-14px_rgba(229,193,122,0.22)] transition-colors duration-300 flex flex-col cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C17A]"
    >
      <div className="relative aspect-[2/3] w-full bg-[#07080c] overflow-hidden">
        {!hasBrokenImg ? (
          <img
            src={posterUrl}
            alt={item.title}
            referrerPolicy="no-referrer"
            loading="lazy"
            decoding="async"
            onError={() => setImgBroken(true)}
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-3 text-center bg-gradient-to-br from-[#17140f] via-[#0c0d13] to-[#050507]">
            <Film className="w-7 h-7 text-[#E5C17A]/70 mb-2" />
            <span className="text-[11px] font-bold text-[#D6D1C7] line-clamp-3">
              {item.title}
            </span>
          </div>
        )}

        {/* Frosted Center Play Medallion on Hover */}
        <div className="pointer-events-none absolute inset-0 bg-[#050507]/35 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
          <div className="w-12 h-12 rounded-full gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_0_30px_rgba(229,193,122,0.65)] scale-90 group-hover:scale-100 transition-transform duration-300">
            <Play className="w-5 h-5 fill-current ml-0.5" />
          </div>
        </div>

        {/* Top-Left: Gold Rank Medallion OR Watchlist Glass Orb */}
        {rankBadge !== undefined ? (
          <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full gold-gradient-bg text-[#050507] text-[10px] font-black tracking-wide shadow-[0_6px_16px_rgba(0,0,0,0.65)]">
            TOP {rankBadge}
          </span>
        ) : (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleWatchlist(item);
            }}
            aria-label={isSaved ? 'Remove from watchlist' : 'Save to watchlist'}
            className={`absolute top-2 left-2 w-8 h-8 rounded-full backdrop-blur-xl flex items-center justify-center transition-all cursor-pointer ${
              isSaved
                ? 'gold-gradient-bg text-[#050507] shadow-[0_6px_18px_rgba(229,193,122,0.5)]'
                : 'bg-[#050507]/60 text-[#F5F2EB]/90 hover:bg-[#050507]/85 hover:text-[#F8E2B4] border border-white/15'
            }`}
          >
            <Bookmark className={`w-3.5 h-3.5 ${isSaved ? 'fill-current' : ''}`} />
          </button>
        )}

        {/* Top-Right Frosted Language Pill */}
        <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#050507]/70 backdrop-blur-xl text-[9px] sm:text-[10px] font-bold text-[#F5F2EB] border border-white/12">
          {formatShortLanguage(item.language)}
        </span>

        {/* Bottom Obsidian Gradient Scrim: Quality/Ep + Gold Star Rating */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#050507] via-[#050507]/82 to-transparent px-2.5 pt-8 pb-2 flex items-center justify-between gap-1.5 text-[10px]">
          <span className="font-bold text-[#F8E2B4] truncate font-mono tracking-tight">
            {item.episodePill || item.quality}
          </span>
          <span className="text-[#E5C17A] font-extrabold flex items-center gap-0.5 shrink-0">
            <Star className="w-2.5 h-2.5 fill-current" />
            <span>{item.rating || '9.0'}</span>
          </span>
        </div>
      </div>

      {/* Quiet Luxury Card Footer */}
      <div className="p-2.5 sm:p-3 flex-1 flex flex-col justify-between gap-1 bg-gradient-to-b from-transparent to-[#050507]/40">
        <h3 className="text-xs sm:text-[13px] font-bold text-[#F5F2EB] line-clamp-1 group-hover:text-[#F8E2B4] transition-colors">
          {item.title}
        </h3>
        <div className="flex items-center justify-between text-[10px] text-[#94909F]">
          <span className="flex items-center gap-1.5 min-w-0">
            {isJustUploaded && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#E5C17A] shrink-0 shadow-[0_0_8px_#E5C17A]" />
            )}
            <span
              className={`font-semibold truncate ${
                isJustUploaded ? 'text-[#F8E2B4]' : 'text-[#A9A4B3]'
              }`}
            >
              {item.timeAgo}
            </span>
          </span>
          <span className="font-mono tabular-nums text-[#837F8F] shrink-0 hidden sm:inline">
            {item.views}
          </span>
        </div>
      </div>
    </motion.article>
  );
};

export const MovieCardSkeleton: React.FC = () => (
  <div className="rounded-[20px] overflow-hidden liquid-card flex flex-col">
    <div className="aspect-[2/3] w-full skeleton-shimmer" />
    <div className="p-3 space-y-2">
      <div className="h-3.5 w-4/5 rounded-full skeleton-shimmer" />
      <div className="h-2.5 w-1/2 rounded-full skeleton-shimmer" />
    </div>
  </div>
);
