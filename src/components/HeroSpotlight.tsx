import React, { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Play,
  Sparkles,
  Star,
} from 'lucide-react';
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
    <section className="select-none relative">
      {/* Subtle Ambient Gold Aura Behind Theater Stage */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-x-6 -top-8 -bottom-4 rounded-[44px] opacity-35 blur-3xl"
        style={{
          background:
            'radial-gradient(ellipse 65% 55% at 50% 40%, rgba(229, 193, 122, 0.16), transparent 72%)',
        }}
      />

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
        className="relative aspect-[16/11] sm:aspect-[21/9] lg:aspect-[24/9.5] min-h-[260px] sm:min-h-[380px] lg:min-h-[460px] max-h-[580px] w-full rounded-[26px] sm:rounded-[34px] bg-[#08090d] border border-white/[0.11] cursor-pointer overflow-hidden shadow-[0_32px_80px_-20px_rgba(0,0,0,0.92),inset_0_1px_0_rgba(255,255,255,0.16)] group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C17A]"
      >
        {/* Crossfading Theatrical Backdrop with Slow Ken Burns Drift */}
        <AnimatePresence mode="wait">
          <motion.div
            key={spotlightItem.id + safeIdx}
            initial={{ opacity: 0, scale: 1.06 }}
            animate={{ opacity: 1, scale: 1.0 }}
            exit={{ opacity: 0, scale: 1.02 }}
            transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0"
          >
            {posterUrl && !brokenIds[spotlightItem.id] ? (
              <>
                {/* Soft blurred ambient fill so portrait/landscape posters never feel cramped */}
                <img
                  src={posterUrl}
                  alt=""
                  aria-hidden="true"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-35"
                />
                <img
                  src={posterUrl}
                  alt={spotlightItem.title}
                  referrerPolicy="no-referrer"
                  decoding="async"
                  onError={() =>
                    setBrokenIds((prev) => ({ ...prev, [spotlightItem.id]: true }))
                  }
                  className="relative w-full h-full object-cover object-top group-hover:scale-[1.03] transition-transform duration-1000 ease-out"
                />
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1b1710] via-[#0b0c12] to-[#050507]">
                <Film className="w-16 h-16 text-[#E5C17A]/35" />
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Multi-Layered Apple TV+ Obsidian Vignette Scrims */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#050507] via-[#050507]/58 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050507]/92 via-[#050507]/38 to-transparent" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#050507]/55 via-transparent to-transparent h-28" />

        {/* Delicate Top Specular Highlight Line */}
        <div className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-[#F8E2B4]/45 to-transparent z-20" />

        {/* Top Bar: Premiere Pill & Frosted Glass Arrows */}
        <div className="absolute top-3.5 sm:top-5 left-3.5 sm:left-6 right-3.5 sm:right-6 z-20 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 rounded-full bg-[#050507]/65 backdrop-blur-xl border border-[#E5C17A]/45 text-[#F8E2B4] text-[10px] sm:text-[11px] font-bold tracking-[0.14em] uppercase shadow-[0_8px_24px_rgba(0,0,0,0.5)] flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-[#E5C17A]" />
              <span>PREMIERE #{safeIdx + 1}</span>
            </span>
            <span className="px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-xl border border-white/12 text-[10px] sm:text-[11px] font-semibold text-[#D6D1C7] flex items-center gap-1">
              <Clock className="w-3 h-3 text-[#E5C17A]" />
              <span>{spotlightItem.timeAgo}</span>
            </span>
          </div>

          {slides.length > 1 && (
            <div onClick={(e) => e.stopPropagation()} className="flex items-center gap-2">
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={() => onChangeSlide((safeIdx - 1 + slides.length) % slides.length)}
                aria-label="Previous Slide"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full liquid-pill hover:border-[#E5C17A]/50 text-[#F5F2EB] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </motion.button>
              <motion.button
                whileHover={{ scale: 1.08 }}
                whileTap={{ scale: 0.9 }}
                type="button"
                onClick={() => onChangeSlide((safeIdx + 1) % slides.length)}
                aria-label="Next Slide"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full liquid-pill hover:border-[#E5C17A]/50 text-[#F5F2EB] flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </motion.button>
            </div>
          )}
        </div>

        {/* Bottom Theatrical Typography & Action Dock */}
        <div className="absolute inset-x-0 bottom-0 z-20 p-4 sm:p-7 lg:p-9 flex flex-col sm:flex-row sm:items-end justify-between gap-4 sm:gap-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={spotlightItem.id + '-meta'}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="space-y-2.5 max-w-2xl min-w-0"
            >
              {/* Luxury Micro Metadata Chips */}
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-semibold">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#E5C17A]/18 border border-[#E5C17A]/40 text-[#F8E2B4] font-bold">
                  <Star className="w-3 h-3 fill-current text-[#E5C17A]" />
                  <span>{spotlightItem.rating || '9.4'}</span>
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] backdrop-blur-md border border-white/[0.12] text-[#F5F2EB]">
                  {formatShortLanguage(spotlightItem.language)}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-white/[0.08] backdrop-blur-md border border-white/[0.12] text-[#E5C17A] font-mono">
                  {spotlightItem.episodePill || spotlightItem.quality}
                </span>
                <span className="hidden xs:inline font-mono tabular-nums text-[#B5B0BE] text-[11px]">
                  {spotlightItem.views} views
                </span>
              </div>

              <h1 className="text-xl sm:text-3xl lg:text-4xl font-black text-[#F5F2EB] tracking-tight leading-[1.12] line-clamp-2 drop-shadow-[0_6px_22px_rgba(0,0,0,0.85)]">
                {spotlightItem.title}
              </h1>
            </motion.div>
          </AnimatePresence>

          {/* Primary Play + Watchlist + Sleek Apple TV+ Progress Indicators */}
          <div className="flex flex-col sm:items-end gap-3 shrink-0">
            <div className="flex items-center gap-2.5">
              <motion.button
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.96 }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectMovie(spotlightItem);
                }}
                className="h-11 sm:h-12 px-6 sm:px-7 rounded-full gold-btn hover-sheen text-xs sm:text-sm font-black tracking-wide flex items-center gap-2 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>এখনই দেখুন</span>
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.06 }}
                whileTap={{ scale: 0.92 }}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleWatchlist(spotlightItem);
                }}
                aria-label={saved ? 'Remove from Watchlist' : 'Save to Watchlist'}
                className={`h-11 sm:h-12 px-4 rounded-full border backdrop-blur-xl flex items-center justify-center gap-2 text-xs font-bold transition-all cursor-pointer ${
                  saved
                    ? 'bg-[#E5C17A]/20 border-[#E5C17A]/70 text-[#F8E2B4] shadow-[0_0_24px_rgba(229,193,122,0.28)]'
                    : 'liquid-pill text-[#F5F2EB] hover:border-[#E5C17A]/45'
                }`}
              >
                <Bookmark className={`w-4 h-4 ${saved ? 'fill-current text-[#E5C17A]' : ''}`} />
                <span className="hidden md:inline">{saved ? 'Saved' : 'My List'}</span>
              </motion.button>
            </div>

            {slides.length > 1 && (
              <div
                onClick={(e) => e.stopPropagation()}
                className="flex items-center gap-1.5"
              >
                {slides.map((slide, idx) => {
                  const active = idx === safeIdx;
                  return (
                    <button
                      key={slide.id + idx}
                      type="button"
                      aria-label={`Slide ${idx + 1}`}
                      onClick={() => onChangeSlide(idx)}
                      className={`h-1.5 rounded-full transition-all duration-400 cursor-pointer ${
                        active
                          ? 'w-7 gold-gradient-bg shadow-[0_0_12px_rgba(229,193,122,0.6)]'
                          : 'w-2 bg-white/25 hover:bg-white/55'
                      }`}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
