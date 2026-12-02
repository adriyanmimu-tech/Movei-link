import React, { useRef, useState } from 'react';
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
        ? parsed.watchlist.filter((item: any) => item && typeof item.title === 'string' && typeof item.path === 'string')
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
    <main className="px-3.5 sm:px-8 pt-3 space-y-6">
      <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold text-white">
              My List &amp; Saved Collection ({watchlist.length})
            </h1>
            <p className="text-xs text-slate-400">
              আপনার সেভ করা মুভি, অ্যানিমে ও ওয়াচ হিস্ট্রি
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportWatchlist}
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#161923] hover:bg-[#1e2230] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-rose-400" />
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
              className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-[#161923] hover:bg-[#1e2230] border border-white/10 text-xs font-semibold text-slate-200 flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-rose-400" />
              <span>Restore</span>
            </button>
          </div>
        </div>

        {statusMsg && (
          <div
            className={`rounded-xl p-3 text-xs font-semibold flex items-center gap-2 ${
              statusMsg.type === 'ok'
                ? 'bg-emerald-950/60 border border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/60 border border-rose-500/40 text-rose-200'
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
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChangeFolderTab(tab.id)}
              className={`px-4 py-1.5 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                folderTab === tab.id
                  ? 'bg-[#e11d48] text-white'
                  : 'bg-[#161923] text-slate-300 hover:text-white'
              }`}
            >
              <FolderHeart className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {filteredWatchlist.length === 0 ? (
          <div className="py-10 text-center space-y-3">
            <Bookmark className="w-8 h-8 text-slate-500 mx-auto" />
            <p className="text-sm text-slate-300 font-medium">এই ফোল্ডারে এখনো কোনো মুভি সেভ করা হয়নি</p>
            <button
              type="button"
              onClick={onDiscoverMovies}
              className="px-5 py-2.5 rounded-full bg-[#e11d48] hover:bg-[#be123c] text-white text-xs font-extrabold transition-colors"
            >
              মুভি খুঁজুন
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {filteredWatchlist.map((item) => {
              const normItem = normalizeMovieCardItem(item);
              const posterUrl = optimizePosterUrl(item.poster);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onSelectMovie(normItem)}
                  className="group rounded-2xl overflow-hidden glass-card hover:border-[#e11d48]/60 cursor-pointer flex flex-col text-left"
                >
                  <div className="relative aspect-[2/3] w-full bg-[#07080c] overflow-hidden">
                    {posterUrl ? (
                      <img
                        src={posterUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-7 h-7 text-rose-400" />
                      </div>
                    )}
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-black/75 text-[10px] font-semibold text-white">
                      {formatShortLanguage(item.language)}
                    </span>
                  </div>
                  <div className="p-2.5 w-full">
                    <h3 className="text-xs font-bold text-white truncate">{item.title}</h3>
                    <p className="text-[10px] text-amber-300 mt-0.5 truncate">{normItem.timeAgo}</p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {continueWatching.length > 0 && (
        <div className="rounded-3xl glass-panel p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-extrabold text-white">
              Recent Watch History ({continueWatching.length})
            </h2>
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-rose-400 hover:text-rose-300 flex items-center gap-1 font-semibold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
            {continueWatching.map((entry) => {
              const normMovie = normalizeMovieCardItem(entry.movie);
              const posterUrl = optimizePosterUrl(entry.movie.poster);
              return (
                <button
                  key={entry.movie.path}
                  type="button"
                  onClick={() => onSelectMovie(normMovie)}
                  className="rounded-2xl overflow-hidden glass-card hover:border-[#e11d48]/60 cursor-pointer text-left"
                >
                  <div className="relative aspect-[2/3] w-full bg-[#07080c]">
                    {posterUrl ? (
                      <img
                        src={posterUrl}
                        alt={entry.movie.title}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <Film className="w-7 h-7 text-rose-400" />
                      </div>
                    )}
                    <div className="absolute bottom-0 inset-x-0 bg-black/85 px-2.5 py-1 text-[10px] text-rose-400 font-semibold truncate">
                      {entry.episodeLabel || 'Movie'} · {formatResumeTime(entry.progressSeconds)}
                    </div>
                  </div>
                  <div className="p-2.5 w-full">
                    <div className="text-xs font-semibold text-white truncate">
                      {entry.movie.title}
                    </div>
                    <div className="text-[10px] text-amber-300 mt-0.5">{normMovie.timeAgo}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
};
