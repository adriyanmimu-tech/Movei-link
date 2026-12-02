import React, { useState } from 'react';
import { Clock, Download, Film, Loader2, Play, Search, Star, X } from 'lucide-react';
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
      <div className="w-full h-full flex items-center justify-center bg-[#141722]">
        <Film className="w-4 h-4 text-rose-400/80" />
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
  return (
    <header className="sticky top-0 z-30 bg-[#07080c]/90 backdrop-blur-2xl border-b border-white/[0.07] px-3 sm:px-8 pt-2.5 pb-2.5 space-y-2.5 shadow-[0_8px_30px_rgba(0,0,0,0.45)]">
      {/* Row 1: Brand Emblem + Search Pill + 24h & App Buttons */}
      <div className="flex items-center gap-2 sm:gap-3 w-full">
        <button
          type="button"
          onClick={onGoHome}
          aria-label="CinePulse Home"
          className="h-10 px-2.5 sm:px-3.5 rounded-xl bg-[#11141d] border border-white/10 hover:border-[#e11d48]/60 shrink-0 flex items-center gap-2 transition-colors"
        >
          <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#fb7185] to-[#e11d48] flex items-center justify-center text-white shadow-[0_0_14px_rgba(225,29,72,0.55)]">
            <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
          </div>
          <span className="hidden md:inline text-sm font-black tracking-wider text-white font-display">
            CINE<span className="text-rose-500">PULSE</span>
          </span>
        </button>

        {/* Search Pill */}
        <div ref={searchContainerRef} className="relative flex-1 min-w-0">
          <form
            onSubmit={onSearchSubmit}
            className="flex items-center w-full h-10 rounded-full bg-[#11141d] border border-white/12 focus-within:border-[#e11d48] pl-3 pr-1 overflow-hidden transition-colors"
          >
            <Search className="w-4 h-4 text-rose-400 shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onFocus={onSearchFocus}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="মুভি, সিরিজ বা অ্যানিমে খুঁজুন..."
              className="flex-1 w-full min-w-0 bg-transparent px-2 text-xs sm:text-sm font-medium text-white placeholder:text-slate-400 focus:outline-none truncate"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear search"
                className="w-7 h-7 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center mr-1 shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              className="h-8 px-3.5 rounded-full bg-[#e11d48] hover:bg-[#be123c] text-white text-xs font-extrabold whitespace-nowrap shrink-0 shadow-[0_0_14px_rgba(225,29,72,0.45)] transition-colors"
            >
              খুঁজুন
            </button>
          </form>

          {/* Instant Live Suggestions & Recent Search Dropdown */}
          {showSearchDropdown && (searchQuery.trim().length >= 1 || recentSearches.length > 0) && (
            <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 rounded-2xl bg-[#0e1017]/98 backdrop-blur-2xl border border-[#e11d48]/35 shadow-2xl overflow-hidden">
              {searchQuery.trim().length >= 1 ? (
                <div className="p-3 space-y-2">
                  <div className="flex items-center justify-between px-1 text-[11px] text-slate-300 font-semibold">
                    <span>
                      সার্চ ফলাফল: <strong className="text-rose-400">"{searchQuery}"</strong>
                    </span>
                    {loadingSuggestions && <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" />}
                  </div>
                  {suggestions.length === 0 && !loadingSuggestions ? (
                    <button
                      type="button"
                      onClick={() => onSearchSubmit({ preventDefault: () => {} } as React.FormEvent)}
                      className="w-full py-3 px-3 rounded-xl bg-[#161923] hover:bg-[#1e2230] text-center text-xs font-bold text-rose-400"
                    >
                      "{searchQuery}" লিখে পুরো ক্যাটালগে সার্চ করুন ➔
                    </button>
                  ) : (
                    <div className="divide-y divide-white/5 max-h-80 overflow-y-auto">
                      {suggestions.map((rawSug) => {
                        const sug = normalizeMovieCardItem(rawSug);
                        return (
                          <button
                            key={sug.path}
                            type="button"
                            onClick={() => onSelectSuggestion(sug)}
                            className="w-full py-2 px-2 hover:bg-white/5 flex items-center gap-3 text-left transition-colors rounded-xl"
                          >
                            <div className="relative w-10 h-14 rounded-lg overflow-hidden bg-[#07080c] shrink-0 border border-white/10">
                              <SuggestionThumb poster={sug.poster} title={sug.title} />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-xs sm:text-sm font-bold text-white truncate">
                                {sug.title}
                              </div>
                              <div className="text-[11px] text-slate-300 truncate mt-0.5 flex items-center gap-1.5">
                                <span className="text-amber-400 font-bold flex items-center gap-0.5">
                                  <Star className="w-2.5 h-2.5 fill-current" />
                                  {sug.rating || '9.1'}
                                </span>
                                <span>·</span>
                                <span className="text-rose-400 font-semibold">
                                  {formatShortLanguage(sug.language)}
                                </span>
                                <span>·</span>
                                <span className="text-amber-300 font-medium">{sug.timeAgo}</span>
                              </div>
                            </div>
                            <Play className="w-4 h-4 text-rose-500 fill-current shrink-0" />
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              ) : (
                <div className="p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                      <Clock className="w-3.5 h-3.5 text-rose-400" />
                      <span>সাম্প্রতিক সার্চ</span>
                    </span>
                    <button
                      type="button"
                      onClick={onClearRecentSearches}
                      className="text-[11px] text-slate-400 hover:text-rose-400"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentSearches.map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => onSelectRecentSearch(term)}
                        className="px-3 py-1.5 rounded-full bg-[#161923] hover:bg-[#1e2330] text-xs font-semibold text-white transition-colors"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Last 24 Hours Live Updates */}
        <button
          type="button"
          onClick={onOpenLast24h}
          title="Last 24 Hours Uploaded Movies & Episodes"
          className="h-10 px-2.5 sm:px-3 rounded-xl bg-[#11141d] hover:bg-[#181c28] border border-white/10 hover:border-[#e11d48]/50 text-white font-extrabold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Clock className="w-3.5 h-3.5 text-rose-400" />
          <span className="hidden sm:inline">24h</span>
          <span className="px-1.5 py-0.5 rounded-full bg-[#e11d48] text-white text-[10px] font-black tabular-nums leading-none">
            {last24hCount}
          </span>
        </button>

        {/* Install App & Share */}
        <button
          type="button"
          onClick={onOpenInstallModal}
          title="Install App or Share Live Link"
          className="h-10 px-2.5 sm:px-3 rounded-xl bg-[#e11d48]/15 hover:bg-[#e11d48]/25 border border-[#e11d48]/40 text-rose-400 font-extrabold text-xs flex items-center gap-1.5 shrink-0 transition-colors"
        >
          <Download className="w-4 h-4 stroke-[2.4]" />
          <span className="hidden sm:inline">{isIOS ? 'iOS App' : 'App'}</span>
        </button>
      </div>

      {/* Row 2: Pill Category Strip */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-0.5">
        {topNavTabs.map((t) => {
          const isActive =
            activeTab === 'browse' && currentCategory.path === t.cat.path && !submittedSearch;
          return (
            <button
              key={t.cat.path}
              type="button"
              onClick={() => onSelectCategory(t.cat)}
              className={`px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all ${
                isActive
                  ? 'bg-[#e11d48] text-white shadow-[0_4px_14px_rgba(225,29,72,0.45)]'
                  : 'bg-[#11141d] text-slate-300 hover:text-white border border-white/[0.07]'
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </header>
  );
};
