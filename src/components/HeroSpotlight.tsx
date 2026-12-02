import React, { useRef, useState } from 'react';
import { Bookmark, ChevronLeft, ChevronRight, Clock, Film, Flame, Play, Star } from 'lucide-react';
import type { MovieCardItem } from '../types/cinema';
import { optimizePosterUrl } from '../shared/mlbdUtils';
import { formatShortLanguage } from './MovieCard';

interface HeroSpotlightProps {
  slides: MovieCardItem[];
  slideIdx: number;
  isSaved: (movie: MovieCardItem) => boolean;
  onChangeSlide: (idx: number) => void;
  onSelectMovie: (movie: MovieCardItem) => void;
  onToggleWatchlist: (movie: MovieCardItem) => void;
}

export const HeroSpotlight: React.FC<HeroSpotlightProps> = ({
  slides,
  slideIdx,
  isSaved,
  onChangeSlide,
  onSelectMovie,
  onToggleWatchlist,
}) => {
  const touchStartXRef = useRef<number | null>(null);
  const [brokenIds, setBrokenIds] = useState<Record<string, boolean>>({});

  if (slides.length === 0) return null;
  const safeIdx = slideIdx % slides.length;
  const spotlightItem = slides[safeIdx];
  if (!spotlightItem) return null;

  const posterUrl = optimizePosterUrl(spotlightItem.poster);
  const saved = isSaved(spotlightItem);

  return (
    <section className="select-none">
      <div
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectMovie(spotlightItem);
          }
        }}
        onClick={() => onSelectMovie(spotlightItem)}
        onTouchStart={(e) => {
          if (e.touches.length === 1) {
            touchStartXRef.current = e.touches[0].clientX;
          }
        }}
        onTouchEnd={(e) => {
          if (touchStartXRef.current !== null && e.changedTouches.length === 1) {
            const deltaX = e.changedTouches[0].clientX - touchStartXRef.current;
            touchStartXRef.current = null;
            if (Math.abs(deltaX) > 45 && slides.length > 1) {
              if (deltaX < 0) {
                onChangeSlide((safeIdx + 1) % slides.length);
              } else {
                onChangeSlide((safeIdx - 1 + slides.length) % slides.length);
              }
            }
          }
        }}
        className="relative aspect-[16/10] sm:aspect-[21/9] w-full rounded-3xl bg-[#0b0d14] border border-white/10 cursor-pointer overflow-hidden shadow-[0_20px_50px_rgba(0,0,0,0.65)] group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#e11d48]"
      >
        {posterUrl && !brokenIds[spotlightItem.id] ? (
          <img
            key={spotlightItem.id}
            src={posterUrl}
            alt={spotlightItem.title}
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setBrokenIds((prev) => ({ ...prev, [spotlightItem.id]: true }))}
            className="w-full h-full object-cover object-top group-hover:scale-105 transition-transform duration-700"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#230b16] to-[#07080c]">
            <Film className="w-14 h-14 text-slate-600" />
          </div>
        )}

        {/* Cinematic Gradient Scrims */}
        <div className="absolute inset-0 bg-gradient-to-t from-[#07080c] via-[#07080c]/55 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07080c]/90 via-[#07080c]/30 to-transparent" />

        {/* Top Bar: Trending Badge & Slide Arrows */}
        <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#e11d48] text-white text-[10px] sm:text-[11px] font-black tracking-wide shadow-[0_0_16px_rgba(225,29,72,0.55)] flex items-center gap-1">
              <Flame className="w-3 h-3 fill-current" />
              <span>SPOTLIGHT #{safeIdx + 1}</span>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-black/65 backdrop-blur-md border border-white/15 text-[11px] font-bold text-amber-300 flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>{spotlightItem.timeAgo}</span>
            </span>
          </div>

          {slides.length > 1 && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeSlide((safeIdx - 1 + slides.length) % slides.length)}
                aria-label="Previous Slide"
                className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 backdrop-blur-md border border-white/15 text-white flex items-center justify-center active:scale-90 transition-transform"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onChangeSlide((safeIdx + 1) % slides.length)}
                aria-label="Next Slide"
                className="w-9 h-9 rounded-full bg-black/60 hover:bg-black/85 backdrop-blur-md border border-white/15 text-white flex items-center justify-center active:scale-90 transition-transform"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        {/* Bottom Content */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-4 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5">
          <div className="space-y-1.5 max-w-xl min-w-0">
            <h1 className="text-lg sm:text-2xl md:text-3xl font-extrabold text-white tracking-tight line-clamp-1 drop-shadow">
              {spotlightItem.title}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-slate-200 font-medium">
              <span className="text-amber-400 font-extrabold flex items-center gap-1">
                <Star className="w-3.5 h-3.5 fill-current" />
                <span>{spotlightItem.rating || '9.4'}</span>
              </span>
              <span className="text-slate-500">·</span>
              <span className="text-rose-400 font-bold">
                {formatShortLanguage(spotlightItem.language)}
              </span>
              <span className="text-slate-500">·</span>
              <span>{spotlightItem.episodePill || spotlightItem.quality}</span>
              <span className="text-slate-500">·</span>
              <span className="font-mono tabular-nums text-slate-300">
                {spotlightItem.views} views
              </span>
            </div>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelectMovie(spotlightItem);
              }}
              className="h-10 px-5 rounded-xl bg-[#e11d48] hover:bg-[#be123c] text-white text-xs sm:text-sm font-extrabold flex items-center gap-2 shadow-[0_6px_20px_rgba(225,29,72,0.5)] transition-transform active:scale-95"
            >
              <Play className="w-4 h-4 fill-current" />
              <span>এখনই দেখুন</span>
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleWatchlist(spotlightItem);
              }}
              aria-label={saved ? 'Remove from Watchlist' : 'Save to Watchlist'}
              className={`h-10 w-10 rounded-xl border flex items-center justify-center transition-colors ${
                saved
                  ? 'bg-[#e11d48]/25 border-[#e11d48] text-rose-400'
                  : 'bg-black/60 border-white/15 text-white hover:bg-black/85'
              }`}
            >
              <Bookmark className={`w-4 h-4 ${saved ? 'fill-current' : ''}`} />
            </button>

            {slides.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5 ml-1"
              >
                {slides.map((slide, idx) => (
                  <button
                    key={slide.id + idx}
                    type="button"
                    aria-label={`Slide ${idx + 1}`}
                    onClick={() => onChangeSlide(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      idx === safeIdx
                        ? 'w-5 bg-[#e11d48]'
                        : 'w-1.5 bg-white/35 hover:bg-white/65'
                    }`}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
