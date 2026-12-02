import React from 'react';
import { Bookmark, Compass, Home, SlidersHorizontal } from 'lucide-react';

export type AppTab = 'browse' | 'categories' | 'watchlist' | 'me';

interface BottomNavProps {
  activeTab: AppTab;
  watchlistCount: number;
  onSelectHome: () => void;
  onSelectExplore: () => void;
  onSelectWatchlist: () => void;
  onSelectHub: () => void;
}

export const BottomNav: React.FC<BottomNavProps> = ({
  activeTab,
  watchlistCount,
  onSelectHome,
  onSelectExplore,
  onSelectWatchlist,
  onSelectHub,
}) => {
  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#07080c]/92 backdrop-blur-2xl border-t border-white/[0.08] pb-safe"
    >
      <div className="max-w-xl mx-auto grid grid-cols-4 items-center h-16 px-2">
        <button
          type="button"
          onClick={onSelectHome}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'browse' ? 'text-rose-500' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-semibold mt-1">Home</span>
        </button>

        <button
          type="button"
          onClick={onSelectExplore}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'categories' ? 'text-rose-500' : 'text-slate-400 hover:text-white'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span className="text-[11px] font-semibold mt-1">Explore</span>
        </button>

        <button
          type="button"
          onClick={onSelectWatchlist}
          className={`relative flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'watchlist' ? 'text-rose-500' : 'text-slate-400 hover:text-white'
          }`}
        >
          <div className="relative">
            <Bookmark className="w-5 h-5" />
            {watchlistCount > 0 && (
              <span className="absolute -top-1.5 -right-3 px-1.5 py-0.5 rounded-full bg-[#e11d48] text-[9px] font-black text-white leading-none">
                {watchlistCount > 99 ? '99+' : watchlistCount}
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold mt-1">My List</span>
        </button>

        <button
          type="button"
          onClick={onSelectHub}
          className={`flex flex-col items-center justify-center py-1 transition-colors ${
            activeTab === 'me' ? 'text-rose-500' : 'text-slate-400 hover:text-white'
          }`}
        >
          <SlidersHorizontal className="w-5 h-5" />
          <span className="text-[11px] font-semibold mt-1">Hub</span>
        </button>
      </div>
    </nav>
  );
};
