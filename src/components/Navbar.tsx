import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Clock, Download, Film, Loader2, Play, Search, Sparkles, Star, X } from 'lucide-react';
import type { CategoryOption, MovieCardItem } from '../types/cinema';
import { normalizeMovieCardItem } from '../utils/timeAgo';
import { optimizePosterUrl } from '../shared/mlbdUtils';
import { formatShortLanguage } from './MovieCard';

interface TopNavTab {
  label: string;
  cat: CategoryOption;
}

interface NavbarProps {
  searchQuery: string;
  submittedSearch: string;
  suggestions: MovieCardItem[];
  loadingSuggestions: boolean;
  showSearchDropdown: boolean;
  recentSearches: string[];
  searchContainerRef: React.RefObject<HTMLDivElement | null>;
  last24hCount: number;
  isIOS: boolean;
  topNavTabs: TopNavTab[];
  activeTab: string;
  currentCategory: CategoryOption;
  onGoHome: () => void;
  onSearchQueryChange: (q: string) => void;
  onSearchFocus: () => void;
  onSearchSubmit: (e: React.FormEvent) => void;
  onClearSearch: () => void;
  onSelectSuggestion: (movie: MovieCardItem) => void;
  onSelectRecentSearch: (term: string) => void;
  onClearRecentSearches: () => void;
  onOpenLast24h: () => void;
  onOpenInstallModal: () => void;
  onSelectCategory: (cat: CategoryOption) => void;
}

const SuggestionThumb: React.FC<{ poster?: string; title: string }> = ({ poster, title }) => {
  const [broken, setBroken] = useState(false);
  const src = optimizePosterUrl(poster);
  if (!src || broken) {
    return (
      <div className="w-full h-full flex items-center justify-center bg-[#11131b]">
        <Film className="w-4 h-4 text-[#E5C17A]/70" />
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

export const Navbar: React.FC<NavbarProps> = ({
  searchQuery,
  submittedSearch,
  suggestions,
  loadingSuggestions,
  showSearchDropdown,
  recentSearches,
  searchContainerRef,
  last24hCount,
  isIOS,
  topNavTabs,
  activeTab,
  currentCategory,
  onGoHome,
  onSearchQueryChange,
  onSearchFocus,
  onSearchSubmit,
  onClearSearch,
  onSelectSuggestion,
  onSelectRecentSearch,
  onClearRecentSearches,
  onOpenLast24h,
  onOpenInstallModal,
  onSelectCategory,
}) => {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 14);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <header
      className={`sticky top-0 z-30 transition-all duration-300 pt-safe ${
        scrolled
          ? 'bg-[#050507]/82 backdrop-blur-2xl border-b border-white/[0.08] shadow-[0_14px_40px_rgba(0,0,0,0.68)]'
          : 'bg-gradient-to-b from-[#050507]/95 via-[#050507]/75 to-transparent backdrop-blur-md border-b border-white/[0.04]'
      }`}
    >
      <div className="max-w-[1440px] mx-auto px-3.5 sm:px-6 lg:px-10 py-2.5 sm:py-3 space-y-2.5">
        {/* Row 1: Luxury Brand Prism + Spotlight Liquid Glass Search + 24h & App */}
        <div className="flex items-center gap-2 sm:gap-3.5 w-full">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.96 }}
            type="button"
            onClick={onGoHome}
            aria-label="CinePulse Home"
            className="h-10 sm:h-11 px-2.5 sm:px-3.5 rounded-2xl liquid-pill hover:border-[#E5C17A]/45 shrink-0 flex items-center gap-2.5 transition-colors cursor-pointer"
          >
            <div className="w-7 h-7 rounded-xl gold-gradient-bg flex items-center justify-center text-[#050507] shadow-[0_0_20px_rgba(229,193,122,0.45)]">
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            </div>
            <div className="hidden md:flex flex-col items-start leading-none">
              <span className="text-[15px] font-black tracking-[0.14em] text-[#F5F2EB] font-display">
                CINE<span className="gold-gradient-text">PULSE</span>
              </span>
              <span className="text-[8.5px] font-mono uppercase tracking-[0.26em] text-[#E5C17A]/75 mt-0.5">
                Obsidian Cinema
              </span>
            </div>
          </motion.button>

          {/* Spotlight Liquid Glass Search */}
          <div ref={searchContainerRef} className="relative flex-1 min-w-0 max-w-2xl mx-auto">
            <form
              onSubmit={onSearchSubmit}
              className="flex items-center w-full h-10 sm:h-11 rounded-full bg-white/[0.05] hover:bg-white/[0.07] focus-within:bg-[#0d0e14]/95 border border-white/[0.1] focus-within:border-[#E5C17A]/60 focus-within:shadow-[0_0_28px_rgba(229,193,122,0.16)] backdrop-blur-xl pl-3.5 pr-1.5 overflow-hidden transition-all duration-300"
            >
              <Search className="w-4 h-4 text-[#E5C17A] shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onFocus={onSearchFocus}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="মুভি, সিরিজ, কে-ড্রামা বা অ্যানিমে খুঁজুন..."
                className="flex-1 w-full min-w-0 bg-transparent px-2.5 text-xs sm:text-sm font-medium text-[#F5F2EB] placeholder:text-[#8E8A98] focus:outline-none truncate"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={onClearSearch}
                  aria-label="Clear search"
                  className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-[#F5F2EB] flex items-center justify-center mr-1 shrink-0 transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="submit"
                className="h-7 sm:h-8 px-3.5 sm:px-4 rounded-full gold-btn text-[11px] sm:text-xs font-extrabold whitespace-nowrap shrink-0 cursor-pointer"
              >
                খুঁজুন
              </button>
            </form>

            {/* Animated Spotlight Dropdown */}
            <AnimatePresence>
              {showSearchDropdown &&
                (searchQuery.trim().length >= 1 || recentSearches.length > 0) && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.985 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.985 }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute left-0 right-0 top-[calc(100%+10px)] z-50 rounded-3xl liquid-glass-strong border border-[#E5C17A]/25 overflow-hidden"
                  >
                    {searchQuery.trim().length >= 1 ? (
                      <div className="p-3.5 space-y-2.5">
                        <div className="flex items-center justify-between px-1.5 text-[11px] text-[#A4A0AE] font-semibold">
                          <span className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[#E5C17A]" />
                            <span>
                              সার্চ ফলাফল:{' '}
                              <strong className="text-[#F8E2B4]">"{searchQuery}"</strong>
                            </span>
                          </span>
                          {loadingSuggestions && (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E5C17A]" />
                          )}
                        </div>
                        {suggestions.length === 0 && !loadingSuggestions ? (
                          <button
                            type="button"
                            onClick={() =>
                              onSearchSubmit({ preventDefault: () => {} } as React.FormEvent)
                            }
                            className="w-full py-3.5 px-4 rounded-2xl bg-white/[0.04] hover:bg-[#E5C17A]/12 border border-white/[0.06] hover:border-[#E5C17A]/35 text-center text-xs font-bold text-[#F8E2B4] transition-all cursor-pointer"
                          >
                            "{searchQuery}" লিখে পুরো ক্যাটালগে সার্চ করুন ➔
                          </button>
                        ) : (
                          <div className="divide-y divide-white/[0.05] max-h-80 overflow-y-auto pr-0.5">
                            {suggestions.map((rawSug) => {
                              const sug = normalizeMovieCardItem(rawSug);
                              return (
                                <button
                                  key={sug.path}
                                  type="button"
                                  onClick={() => onSelectSuggestion(sug)}
                                  className="w-full py-2.5 px-2 hover:bg-white/[0.06] flex items-center gap-3 text-left transition-colors rounded-2xl group cursor-pointer"
                                >
                                  <div className="relative w-10 h-14 rounded-xl overflow-hidden bg-[#050507] shrink-0 border border-white/10">
                                    <SuggestionThumb poster={sug.poster} title={sug.title} />
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs sm:text-sm font-bold text-[#F5F2EB] group-hover:text-[#F8E2B4] transition-colors truncate">
                                      {sug.title}
                                    </div>
                                    <div className="text-[11px] text-[#A4A0AE] truncate mt-0.5 flex items-center gap-1.5">
                                      <span className="text-[#E5C17A] font-bold flex items-center gap-0.5">
                                        <Star className="w-2.5 h-2.5 fill-current" />
                                        {sug.rating || '9.1'}
                                      </span>
                                      <span className="opacity-40">·</span>
                                      <span className="text-[#E5C17A]/90 font-semibold">
                                        {formatShortLanguage(sug.language)}
                                      </span>
                                      <span className="opacity-40">·</span>
                                      <span className="text-[#C8C3B8] font-medium">
                                        {sug.timeAgo}
                                      </span>
                                    </div>
                                  </div>
                                  <div className="w-8 h-8 rounded-full bg-[#E5C17A]/12 group-hover:bg-[#E5C17A] text-[#E5C17A] group-hover:text-[#050507] flex items-center justify-center shrink-0 transition-all">
                                    <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs text-[#A4A0AE]">
                          <span className="flex items-center gap-1.5 font-semibold text-[#F5F2EB]">
                            <Clock className="w-3.5 h-3.5 text-[#E5C17A]" />
                            <span>সাম্প্রতিক সার্চ</span>
                          </span>
                          <button
                            type="button"
                            onClick={onClearRecentSearches}
                            className="text-[11px] text-[#8E8A98] hover:text-[#E5C17A] transition-colors cursor-pointer"
                          >
                            Clear all
                          </button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {recentSearches.map((term) => (
                            <button
                              key={term}
                              type="button"
                              onClick={() => onSelectRecentSearch(term)}
                              className="px-3.5 py-1.5 rounded-full bg-white/[0.06] hover:bg-[#E5C17A]/18 border border-white/[0.08] hover:border-[#E5C17A]/40 text-xs font-semibold text-[#F5F2EB] transition-all cursor-pointer"
                            >
                              {term}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
            </AnimatePresence>
          </div>

          {/* Last 24h Live Feed Pill */}
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={onOpenLast24h}
            title="Last 24 Hours Uploaded Movies & Episodes"
            className="h-10 sm:h-11 px-2.5 sm:px-3.5 rounded-2xl liquid-pill hover:border-[#E5C17A]/45 text-[#F5F2EB] font-bold text-xs flex items-center gap-2 shrink-0 transition-colors cursor-pointer"
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E5C17A] opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-[#E5C17A]" />
            </span>
            <span className="hidden sm:inline tracking-wide">24h</span>
            <span className="px-1.5 py-0.5 rounded-full bg-[#E5C17A]/20 border border-[#E5C17A]/40 text-[#F8E2B4] text-[10px] font-mono font-bold tabular-nums leading-none">
              {last24hCount}
            </span>
          </motion.button>

          {/* Install App Button */}
          <motion.button
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.95 }}
            type="button"
            onClick={onOpenInstallModal}
            title="Install App or Share Live Link"
            className="h-10 sm:h-11 px-2.5 sm:px-3.5 rounded-2xl bg-[#E5C17A]/12 hover:bg-[#E5C17A]/22 border border-[#E5C17A]/35 text-[#F8E2B4] font-bold text-xs flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 stroke-[2.2]" />
            <span className="hidden sm:inline">{isIOS ? 'iOS App' : 'Get App'}</span>
          </motion.button>
        </div>

        {/* Row 2: Fluid Animated Category Rail */}
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pt-0.5 pb-0.5">
          {topNavTabs.map((t) => {
            const isActive =
              activeTab === 'browse' && currentCategory.path === t.cat.path && !submittedSearch;
            return (
              <button
                key={t.cat.path}
                type="button"
                onClick={() => onSelectCategory(t.cat)}
                className={`relative px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  isActive ? 'text-[#050507] font-extrabold' : 'text-[#B5B0BE] hover:text-[#F5F2EB]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="navCategoryPill"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                    className="absolute inset-0 rounded-full gold-gradient-bg shadow-[0_6px_22px_rgba(229,193,122,0.38)]"
                  />
                )}
                {!isActive && (
                  <span className="absolute inset-0 rounded-full bg-white/[0.04] border border-white/[0.06] hover:bg-white/[0.08] transition-colors" />
                )}
                <span className="relative z-10">{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
};
