import React, { useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Bookmark, CheckCircle2, Download, Film, FolderHeart, Trash2, Upload } from 'lucide-react';
import type { MovieCardItem, WatchlistFolder, WatchProgressItem } from '../types/cinema';
import { normalizeMovieCardItem } from '../utils/timeAgo';
import { optimizePosterUrl } from '../shared/mlbdUtils';
import { formatShortLanguage } from './MovieCard';

export type WatchlistFolderTab = 'all' | WatchlistFolder;

interface WatchlistViewProps {
  watchlist: MovieCardItem[];
  continueWatching: WatchProgressItem[];
  folderTab: WatchlistFolderTab;
  onChangeFolderTab: (tab: WatchlistFolderTab) => void;
  onSelectMovie: (movie: MovieCardItem) => void;
  onImportData: (watchlist: MovieCardItem[], history: WatchProgressItem[]) => void;
  onClearHistory: () => void;
  onDiscoverMovies: () => void;
}

function formatResumeTime(sec?: number): string {
  if (!sec || sec < 5) return 'Resume';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  watchlist,
  continueWatching,
  folderTab,
  onChangeFolderTab,
  onSelectMovie,
  onImportData,
  onClearHistory,
  onDiscoverMovies,
}) => {
  const backupInputRef = useRef<HTMLInputElement | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filteredWatchlist =
    folderTab === 'all'
      ? watchlist
      : watchlist.filter((item) => (item.folder || 'favorites') === folderTab);

  const handleExportWatchlist = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      watchlist,
      continueWatching,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'CinePulse_Backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setStatusMsg({ type: 'ok', text: 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে!' });
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleImportWatchlist = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validWatchlist = Array.isArray(parsed?.watchlist)
        ? parsed.watchlist.filter(
            (item: any) => item && typeof item.title === 'string' && typeof item.path === 'string'
          )
        : null;
      const validHistory = Array.isArray(parsed?.continueWatching)
        ? parsed.continueWatching.filter((entry: any) => entry?.movie?.title && entry?.movie?.path)
        : null;
      if (!validWatchlist && !validHistory) {
        setStatusMsg({ type: 'err', text: 'সঠিক CinePulse ব্যাকআপ JSON ফাইল নয়।' });
        return;
      }
      onImportData(validWatchlist || watchlist, validHistory || continueWatching);
      setStatusMsg({ type: 'ok', text: 'ওয়াচলিস্ট ও হিস্ট্রি রিস্টোর সম্পন্ন!' });
      setTimeout(() => setStatusMsg(null), 3000);
    } catch {
      setStatusMsg({ type: 'err', text: 'ফাইল পড়তে সমস্যা হয়েছে। বৈধ JSON নির্বাচন করুন।' });
    }
  };

  return (
    <motion.main
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="px-3.5 sm:px-6 lg:px-10 pt-4 space-y-6"
    >
      <div className="rounded-[28px] liquid-glass p-5 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_8px_24px_rgba(229,193,122,0.35)] shrink-0">
              <Bookmark className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-black text-[#F5F2EB]">
                My List &amp; Saved Collection ({watchlist.length})
              </h1>
              <p className="text-xs text-[#9E9AA6]">
                আপনার সেভ করা মুভি, অ্যানিমে ও ওয়াচ হিস্ট্রি
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportWatchlist}
              className="min-h-[38px] px-4 py-1.5 rounded-full liquid-pill hover:border-[#E5C17A]/45 text-xs font-semibold text-[#F5F2EB] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#E5C17A]" />
              <span>Backup</span>
            </button>

            <input
              ref={backupInputRef}
              type="file"
              accept=".json"
              onChange={handleImportWatchlist}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => backupInputRef.current?.click()}
              className="min-h-[38px] px-4 py-1.5 rounded-full liquid-pill hover:border-[#E5C17A]/45 text-xs font-semibold text-[#F5F2EB] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#E5C17A]" />
              <span>Restore</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`rounded-2xl p-3.5 text-xs font-semibold flex items-center gap-2 ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-950/60 border border-emerald-500/35 text-emerald-200'
                : 'bg-red-950/60 border border-red-500/35 text-red-200'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{statusMsg.text}</span>
          </div>
        )}

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {(
            [
              { id: 'all', label: `All (${watchlist.length})` },
              {
                id: 'favorites',
                label: `Favorites (${watchlist.filter((m) => (m.folder || 'favorites') === 'favorites').length})`,
              },
              {
                id: 'watch_later',
                label: `Watch Later (${watchlist.filter((m) => m.folder === 'watch_later').length})`,
              },
              {
                id: 'anime_series',
                label: `Series & Anime (${watchlist.filter((m) => m.folder === 'anime_series').length})`,
              },
            ] as const
          ).map((tab) => {
            const active = folderTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeFolderTab(tab.id)}
                className={`relative px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#050507]' : 'text-[#B5B0BE] hover:text-[#F5F2EB]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="watchlistFolderTab"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-full gold-gradient-bg shadow-[0_6px_18px_rgba(229,193,122,0.38)]"
                  />
                )}
                {!active && (
                  <span className="absolute inset-0 rounded-full bg-white/[0.045] border border-white/[0.07]" />
                )}
                <FolderHeart className="w-3.5 h-3.5 relative z-10" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {filteredWatchlist.length === 0 ? (
          <div className="py-12 text-center space-y-3.5">
            <div className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center mx-auto text-[#E5C17A]/70">
              <Bookmark className="w-6 h-6" />
            </div>
            <p className="text-sm text-[#B5B0BE] font-medium">
              এই ফোল্ডারে এখনো কোনো মুভি সেভ করা হয়নি
            </p>
            <button
              type="button"
              onClick={onDiscoverMovies}
              className="px-6 py-2.5 rounded-full gold-btn text-xs font-extrabold cursor-pointer"
            >
              মুভি খুঁজুন
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {filteredWatchlist.map((item) => {
              const normItem = normalizeMovieCardItem(item);
              const posterUrl = optimizePosterUrl(item.poster);
              return (
                <motion.button
                  key={item.path}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => onSelectMovie(normItem)}
                  className="group rounded-[20px] overflow-hidden liquid-card hover-sheen hover:border-[#E5C17A]/50 cursor-pointer flex flex-col text-left transition-colors"
                >
                  <div className="relative aspect-[2/3] w-full bg-[#050507] overflow-hidden">
                    {posterUrl ? (
                      <img
                        src={posterUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-7 h-7 text-[#E5C17A]/70" />
                      </div>
                    )}
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-[#050507]/75 backdrop-blur-md border border-white/12 text-[10px] font-semibold text-[#F5F2EB]">
                      {formatShortLanguage(item.language)}
                    </span>
                  </div>
                  <div className="p-3 w-full">
                    <h3 className="text-xs font-bold text-[#F5F2EB] group-hover:text-[#F8E2B4] transition-colors truncate">
                      {item.title}
                    </h3>
                    <p className="text-[10px] text-[#E5C17A]/85 mt-0.5 truncate">
                      {normItem.timeAgo}
                    </p>
                  </div>
                </motion.button>
              );
            })}
          </div>
        )}
      </div>

      {continueWatching.length > 0 && (
        <div className="rounded-[28px] liquid-glass p-5 sm:p-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base sm:text-lg font-extrabold text-[#F5F2EB]">
              Recent Watch History ({continueWatching.length})
            </h2>
            <button
              type="button"
              onClick={onClearHistory}
              className="px-3 py-1.5 rounded-full bg-white/[0.04] hover:bg-red-500/15 border border-white/[0.08] hover:border-red-400/35 text-xs text-[#E5C17A] hover:text-red-300 flex items-center gap-1.5 font-semibold transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3.5">
            {continueWatching.map((entry) => {
              const normMovie = normalizeMovieCardItem(entry.movie);
              const posterUrl = optimizePosterUrl(entry.movie.poster);
              const pct =
                entry.durationSeconds && entry.progressSeconds
                  ? Math.min(
                      98,
                      Math.max(8, Math.round((entry.progressSeconds / entry.durationSeconds) * 100))
                    )
                  : 28;
              return (
                <motion.button
                  key={entry.movie.path}
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.97 }}
                  type="button"
                  onClick={() => onSelectMovie(normMovie)}
                  className="group rounded-[20px] overflow-hidden liquid-card hover:border-[#E5C17A]/50 cursor-pointer text-left transition-colors"
                >
                  <div className="relative aspect-[2/3] w-full bg-[#050507] overflow-hidden">
                    {posterUrl ? (
                      <img
                        src={posterUrl}
                        alt={entry.movie.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-7 h-7 text-[#E5C17A]/70" />
                      </div>
                    )}
                    <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-[#050507] via-[#050507]/85 to-transparent pt-6 pb-2 px-2.5">
                      <div className="text-[10px] text-[#F8E2B4] font-semibold truncate mb-1.5">
                        {entry.episodeLabel || 'Movie'} · {formatResumeTime(entry.progressSeconds)}
                      </div>
                      <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
                        <div className="h-full gold-gradient-bg" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                  <div className="p-3 w-full">
                    <div className="text-xs font-bold text-[#F5F2EB] truncate">
                      {entry.movie.title}
                    </div>
                    <div className="text-[10px] text-[#9E9AA6] mt-0.5">{normMovie.timeAgo}</div>
                  </div>
                </motion.button>
              );
            })}
          </div>
        </div>
      )}
    </motion.main>
  );
};
