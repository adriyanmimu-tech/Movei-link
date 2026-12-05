import React from 'react';
import { motion } from 'motion/react';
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
  const tabs: Array<{
    id: AppTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    onClick: () => void;
    badge?: number;
  }> = [
    { id: 'browse', label: 'Home', icon: Home, onClick: onSelectHome },
    { id: 'categories', label: 'Explore', icon: Compass, onClick: onSelectExplore },
    {
      id: 'watchlist',
      label: 'My List',
      icon: Bookmark,
      onClick: onSelectWatchlist,
      badge: watchlistCount,
    },
    { id: 'me', label: 'Hub', icon: SlidersHorizontal, onClick: onSelectHub },
  ];

  return (
    <nav
      aria-label="Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-40 pointer-events-none px-4 pb-safe"
    >
      <div className="pointer-events-auto max-w-[390px] mx-auto mb-2.5 rounded-full liquid-glass-strong p-1.5 grid grid-cols-4 items-center gap-1 border border-white/[0.12]">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.icon;
          return (
            <motion.button
              key={tab.id}
              whileTap={{ scale: 0.92 }}
              type="button"
              onClick={tab.onClick}
              className={`relative flex flex-col items-center justify-center py-2 rounded-full transition-colors cursor-pointer ${
                isActive ? 'text-[#050507]' : 'text-[#A4A0AE] hover:text-[#F5F2EB]'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="bottomDockActivePill"
                  transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                  className="absolute inset-0 rounded-full gold-gradient-bg shadow-[0_6px_22px_rgba(229,193,122,0.42)]"
                />
              )}
              <div className="relative z-10">
                <Icon className="w-[18px] h-[18px] stroke-[2.2]" />
                {tab.badge !== undefined && tab.badge > 0 && (
                  <span
                    className={`absolute -top-1.5 -right-3 px-1.5 py-0.5 rounded-full text-[9px] font-black leading-none tabular-nums ${
                      isActive
                        ? 'bg-[#050507] text-[#F8E2B4]'
                        : 'gold-gradient-bg text-[#050507]'
                    }`}
                  >
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </div>
              <span
                className={`relative z-10 text-[10px] mt-0.5 tracking-wide ${
                  isActive ? 'font-extrabold' : 'font-semibold'
                }`}
              >
                {tab.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
};
