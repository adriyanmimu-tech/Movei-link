import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Film,
  Layers,
  Play,
  Trophy,
  WifiOff,
} from 'lucide-react';
import {
  ALL_CATEGORIES,
  CURATED_COLLECTION_CARDS,
  INITIAL_FALLBACK_MOVIES,
  TOP_10_THIS_WEEK_ITEMS,
  UPCOMING_RELEASES,
} from './config/catalogData';
import type {
  CategoryOption,
  EpisodeItem,
  GlobalMovieNotification,
  MovieCardItem,
  StreamSource,
  UserMovieRequest,
  WatchlistFolder,
  WatchProgressItem,
} from './types/cinema';
import { usePWAInstall } from './hooks/usePWAInstall';
import { MovieDetailModal } from './components/MovieDetailModal';
import { PWAInstallModal } from './components/PWAInstallModal';
import { MovieRequestModal } from './components/MovieRequestModal';
import { Navbar } from './components/Navbar';
import { HeroSpotlight } from './components/HeroSpotlight';
import { MovieCard, MovieCardSkeleton } from './components/MovieCard';
import {
  FilterBar,
  type AudioFilterOption,
  type QualityFilterOption,
  type SortByOption,
  type YearFilterOption,
} from './components/FilterBar';
import { Last24hDrawer, type Last24hFilter } from './components/Last24hDrawer';
import { ExploreHub } from './components/ExploreHub';
import { WatchlistView, type WatchlistFolderTab } from './components/WatchlistView';
import { ProfileHub } from './components/ProfileHub';
import { BottomNav, type AppTab } from './components/BottomNav';
import { prefetchMovieDetails, universalApiFetch } from './services/liveClientEngine';
import { optimizePosterUrl } from './shared/mlbdUtils';
import {
  getItemMinutesAgo,
  normalizeMovieCardItem,
  normalizeMovieCardList,
  parseViewsToNumber,
  sortItemsByHighRating,
  sortItemsByHotAndHype,
  sortItemsByRecentUpload,
} from './utils/timeAgo';

const WATCHLIST_STORAGE_KEY = 'cp_iphone_watchlist_v2';
const CONTINUE_STORAGE_KEY = 'cp_iphone_continue_v2';
const RECENT_SEARCH_STORAGE_KEY = 'cp_recent_searches_v1';
const ACTIVE_NODE_STORAGE_KEY = 'cp_active_node_v1';
const READ_NOTIFS_STORAGE_KEY = 'cp_read_notifications_v1';
const PUSH_ENABLED_STORAGE_KEY = 'cp_push_alerts_enabled_v1';
const ADULT_UNLOCK_STORAGE_KEY = 'cp_adult_unlocked_v1';

function formatResumeTime(sec?: number): string {
  if (!sec || sec < 5) return 'Resume';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function App() {
  const { isInstallable, isInstalled, isIOS, isOnline, install } = usePWAInstall();

  const [activeTab, setActiveTab] = useState<AppTab>('browse');
  const [currentCategory, setCurrentCategory] = useState<CategoryOption>(ALL_CATEGORIES[0]);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [maxPage, setMaxPage] = useState<number>(520);
  const [jumpPageInput, setJumpPageInput] = useState<string>('');

  // Search & Live Suggestions
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [submittedSearch, setSubmittedSearch] = useState<string>('');
  const [suggestions, setSuggestions] = useState<MovieCardItem[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState<boolean>(false);
  const [showSearchDropdown, setShowSearchDropdown] = useState<boolean>(false);
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(RECENT_SEARCH_STORAGE_KEY);
      return raw ? JSON.parse(raw) : ['Bohurupi', 'Mirzapur', 'One Piece', 'Korean Drama'];
    } catch {
      return ['Bohurupi', 'Mirzapur', 'One Piece', 'Korean Drama'];
    }
  });
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  // Filters & Sorting
  const [audioFilter, setAudioFilter] = useState<AudioFilterOption>('ALL');
  const [qualityFilter, setQualityFilter] = useState<QualityFilterOption>('ALL');
  const [yearFilter, setYearFilter] = useState<YearFilterOption>('ALL');
  const [sortBy, setSortBy] = useState<SortByOption>('HOT_HYPE');

  // Catalog Data & Mirrors
  const [items, setItems] = useState<MovieCardItem[]>(() =>
    sortItemsByHotAndHype(INITIAL_FALLBACK_MOVIES['/'] || [])
  );
  const [loadingCatalog, setLoadingCatalog] = useState<boolean>(false);
  const [activeNodeId, setActiveNodeId] = useState<string>(() => {
    try {
      return localStorage.getItem(ACTIVE_NODE_STORAGE_KEY) || 'node-alpha';
    } catch {
      return 'node-alpha';
    }
  });
  const catalogReqSeqRef = useRef<number>(0);

  // Modals & Player
  const [selectedMovie, setSelectedMovie] = useState<MovieCardItem | null>(null);
  const [isMiniPlayer, setIsMiniPlayer] = useState<boolean>(false);
  const [showInstallModal, setShowInstallModal] = useState<boolean>(false);
  const [showRequestModal, setShowRequestModal] = useState<boolean>(false);
  const [requestPrefillTitle, setRequestPrefillTitle] = useState<string>('');
  const [requestPrefillType, setRequestPrefillType] = useState<UserMovieRequest['type']>('MOVIE');
  const [showLast24hModal, setShowLast24hModal] = useState<boolean>(false);
  const [last24hFilter, setLast24hFilter] = useState<Last24hFilter>('ALL');

  const [adultUnlocked, setAdultUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(ADULT_UNLOCK_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });

  // Notifications (Opt-in, zero auto-ambush)
  const [serverNotifications, setServerNotifications] = useState<GlobalMovieNotification[]>([]);
  const [pushEnabled, setPushEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem(PUSH_ENABLED_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [pushedPhoneNotifIds, setPushedPhoneNotifIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_NOTIFS_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const pushedSetRef = useRef<Set<string>>(new Set(pushedPhoneNotifIds));

  // Watchlist & Continue Watching
  const [watchlist, setWatchlist] = useState<MovieCardItem[]>(() => {
    try {
      const raw = localStorage.getItem(WATCHLIST_STORAGE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [watchlistFolderTab, setWatchlistFolderTab] = useState<WatchlistFolderTab>('all');
  const [continueWatching, setContinueWatching] = useState<WatchProgressItem[]>(() => {
    try {
      const raw = localStorage.getItem(CONTINUE_STORAGE_KEY);
      const parsed: WatchProgressItem[] = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.map((entry) => ({
            ...entry,
            movie: normalizeMovieCardItem(entry.movie),
          }))
        : [];
    } catch {
      return [];
    }
  });

  // Persist local states
  useEffect(() => {
    try {
      localStorage.setItem(WATCHLIST_STORAGE_KEY, JSON.stringify(watchlist));
    } catch {
      // ignore
    }
  }, [watchlist]);

  useEffect(() => {
    try {
      localStorage.setItem(CONTINUE_STORAGE_KEY, JSON.stringify(continueWatching));
    } catch {
      // ignore
    }
  }, [continueWatching]);

  useEffect(() => {
    try {
      localStorage.setItem(RECENT_SEARCH_STORAGE_KEY, JSON.stringify(recentSearches));
    } catch {
      // ignore
    }
  }, [recentSearches]);

  useEffect(() => {
    try {
      localStorage.setItem(ACTIVE_NODE_STORAGE_KEY, activeNodeId);
    } catch {
      // ignore
    }
  }, [activeNodeId]);

  useEffect(() => {
    pushedSetRef.current = new Set(pushedPhoneNotifIds);
    try {
      localStorage.setItem(READ_NOTIFS_STORAGE_KEY, JSON.stringify(pushedPhoneNotifIds.slice(-150)));
    } catch {
      // ignore
    }
  }, [pushedPhoneNotifIds]);

  // Close search dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setShowSearchDropdown(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Debounced live search suggestions
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q || q.length < 1) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setLoadingSuggestions(true);
        const data = await universalApiFetch(
          `/api/suggest?q=${encodeURIComponent(q)}&node=${activeNodeId}`
        );
        if (!cancelled && data && data.ok) {
          setSuggestions(data.suggestions || []);
        }
      } catch {
        // ignore
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 240);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [searchQuery, activeNodeId]);

  // Race-free Catalog Fetch
  const fetchCatalog = useCallback(
    async (
      catPath: string,
      pageNum: number,
      queryStr: string,
      nodeId: string,
      silent = false
    ) => {
      const seq = ++catalogReqSeqRef.current;
      try {
        if (!silent) setLoadingCatalog(true);
        const params = new URLSearchParams({
          category: catPath,
          page: String(pageNum),
          node: nodeId,
        });
        if (queryStr.trim()) params.set('q', queryStr.trim());
        if (silent) params.set('refresh', '1');

        const data = await universalApiFetch(`/api/catalog?${params.toString()}`);
        if (seq !== catalogReqSeqRef.current) return;

        if (data && data.ok && Array.isArray(data.items)) {
          const normalized = normalizeMovieCardList(data.items);
          setItems(normalized);
          if (data.maxPage) setMaxPage(data.maxPage);
        }
      } catch {
        // fallback stays visible
      } finally {
        if (!silent && seq === catalogReqSeqRef.current) {
          setLoadingCatalog(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    fetchCatalog(currentCategory.path, currentPage, submittedSearch, activeNodeId, false);
  }, [currentCategory.path, currentPage, submittedSearch, activeNodeId, fetchCatalog]);

  // Background refresh every 60s when visible on page 1
  useEffect(() => {
    if (activeTab !== 'browse' || currentPage !== 1 || submittedSearch) return;
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchCatalog(currentCategory.path, 1, '', activeNodeId, true);
      }
    }, 60_000);
    return () => clearInterval(interval);
  }, [activeTab, currentCategory.path, currentPage, submittedSearch, activeNodeId, fetchCatalog]);

  // Lock background scrolling when fullscreen modal or player is open
  useEffect(() => {
    if ((selectedMovie && !isMiniPlayer) || showInstallModal || showRequestModal || showLast24hModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [selectedMovie, isMiniPlayer, showInstallModal, showRequestModal, showLast24hModal]);

  // Listen for Service Worker notification tap (VitePWA registers sw.js which imports sw-push.js)
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data?.type === 'CINEPULSE_OPEN_MOVIE' && event.data.movie) {
        setIsMiniPlayer(false);
        setSelectedMovie(normalizeMovieCardItem(event.data.movie));
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => navigator.serviceWorker.removeEventListener('message', handleSwMessage);
  }, []);

  const sendNativePhoneNotification = useCallback((notif: GlobalMovieNotification) => {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;
    if (Notification.permission !== 'granted') return false;

    const deepLinkUrl = `${window.location.origin}${window.location.pathname}?watch=${encodeURIComponent(
      notif.movie.path
    )}&title=${encodeURIComponent(notif.movie.title)}`;

    const options: NotificationOptions & Record<string, any> = {
      body: `${notif.badgeText} • ${notif.subtitleBn}`,
      icon: optimizePosterUrl(notif.movie.poster) || './pwa-192x192.png',
      badge: './pwa-192x192.png',
      tag: notif.id,
      data: { url: deepLinkUrl, movie: notif.movie },
    };

    try {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => reg.showNotification(notif.headlineBn, options))
          .catch(() => {});
      } else {
        const n = new Notification(notif.headlineBn, options);
        n.onclick = () => {
          window.focus();
          setIsMiniPlayer(false);
          setSelectedMovie(notif.movie);
          n.close();
        };
      }
      return true;
    } catch {
      return false;
    }
  }, []);

  const fetchGlobalNotifications = useCallback(async () => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    try {
      const data = await universalApiFetch('/api/notifications');
      if (data && Array.isArray(data.notifications) && data.notifications.length > 0) {
        setServerNotifications(data.notifications);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    fetchGlobalNotifications();
    const timer = window.setInterval(fetchGlobalNotifications, 60_000);
    return () => window.clearInterval(timer);
  }, [fetchGlobalNotifications]);

  // Opt-in notification delivery only when user has enabled push alerts
  useEffect(() => {
    if (!pushEnabled || serverNotifications.length === 0) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const nextUnseen = serverNotifications.find((n) => !pushedSetRef.current.has(n.id));
    if (nextUnseen) {
      pushedSetRef.current.add(nextUnseen.id);
      setPushedPhoneNotifIds((prev) =>
        prev.includes(nextUnseen.id) ? prev : [...prev, nextUnseen.id]
      );
      sendNativePhoneNotification(nextUnseen);
    }
  }, [pushEnabled, serverNotifications, sendNativePhoneNotification]);

  const handleTogglePushAlerts = async () => {
    if (pushEnabled) {
      setPushEnabled(false);
      localStorage.setItem(PUSH_ENABLED_STORAGE_KEY, '0');
      return;
    }
    if (typeof window !== 'undefined' && 'Notification' in window) {
      try {
        const perm =
          Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();
        if (perm === 'granted') {
          setPushEnabled(true);
          localStorage.setItem(PUSH_ENABLED_STORAGE_KEY, '1');
        }
      } catch {
        // ignore
      }
    }
  };

  // Resolve ?watch= deep links on mount and when catalog loads
  const deepLinkHandledRef = useRef(false);
  useEffect(() => {
    if (deepLinkHandledRef.current) return;
    try {
      const params = new URLSearchParams(window.location.search);
      const watchPath = params.get('watch');
      const watchTitle = params.get('title') || 'Featured Stream';
      if (!watchPath) {
        deepLinkHandledRef.current = true;
        return;
      }
      const matched =
        items.find((m) => m.path === watchPath) ||
        TOP_10_THIS_WEEK_ITEMS.find((m) => m.path === watchPath);
      if (matched) {
        deepLinkHandledRef.current = true;
        setSelectedMovie(matched);
      } else if (!loadingCatalog) {
        deepLinkHandledRef.current = true;
        setSelectedMovie({
          id: watchPath.replace(/[^a-zA-Z0-9_-]/g, '_'),
          title: watchTitle,
          url: watchPath,
          path: watchPath,
          poster: '',
          quality: '1080p Full HD',
          views: 'Live',
          language: 'Multi Audio',
          typeBadge: watchPath.includes('/anime') ? 'ANIME' : 'MOVIE',
          timeAgo: 'Shared Link',
          episodePill: '',
          isPinned: false,
          isAdult: false,
        });
      }
    } catch {
      deepLinkHandledRef.current = true;
    }
  }, [items, loadingCatalog]);

  // Hardware back button support without orphaned history states
  const hasPushedModalHistoryRef = useRef(false);
  useEffect(() => {
    const anyModalOpen = Boolean(
      (selectedMovie && !isMiniPlayer) || showInstallModal || showRequestModal || showLast24hModal
    );
    if (anyModalOpen && !hasPushedModalHistoryRef.current) {
      hasPushedModalHistoryRef.current = true;
      window.history.pushState({ cinepulseModal: true }, '');
    } else if (!anyModalOpen && hasPushedModalHistoryRef.current) {
      hasPushedModalHistoryRef.current = false;
      if (window.history.state?.cinepulseModal) {
        window.history.back();
      }
    }
  }, [selectedMovie, isMiniPlayer, showInstallModal, showRequestModal, showLast24hModal]);

  useEffect(() => {
    const handlePopState = () => {
      hasPushedModalHistoryRef.current = false;
      if (showLast24hModal) {
        setShowLast24hModal(false);
      } else if (showRequestModal) {
        setShowRequestModal(false);
      } else if (showInstallModal) {
        setShowInstallModal(false);
      } else if (selectedMovie && !isMiniPlayer) {
        setIsMiniPlayer(true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [selectedMovie, isMiniPlayer, showInstallModal, showRequestModal, showLast24hModal]);

  const saveRecentSearch = (term: string) => {
    const cleaned = term.trim();
    if (!cleaned) return;
    setRecentSearches((prev) =>
      [cleaned, ...prev.filter((s) => s.toLowerCase() !== cleaned.toLowerCase())].slice(0, 8)
    );
  };

  const handleSelectCategory = (cat: CategoryOption) => {
    setCurrentCategory(cat);
    setCurrentPage(1);
    setSubmittedSearch('');
    setSearchQuery('');
    setAudioFilter('ALL');
    setQualityFilter('ALL');
    setYearFilter('ALL');
    setShowSearchDropdown(false);
    setActiveTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = searchQuery.trim();
    setSubmittedSearch(trimmed);
    if (trimmed) saveRecentSearch(trimmed);
    setCurrentPage(1);
    setShowSearchDropdown(false);
    setActiveTab('browse');
  };

  const handleTriggerActorSearch = (actorName: string) => {
    setSearchQuery(actorName);
    setSubmittedSearch(actorName);
    saveRecentSearch(actorName);
    setCurrentPage(1);
    setActiveTab('browse');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePageChange = (newPage: number) => {
    const clamped = Math.max(1, Math.min(maxPage, newPage));
    setCurrentPage(clamped);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseInt(jumpPageInput, 10);
    if (!isNaN(parsed) && parsed >= 1) {
      handlePageChange(parsed);
      setJumpPageInput('');
    }
  };

  const handleToggleWatchlist = useCallback(
    (movie: MovieCardItem, folder: WatchlistFolder = 'favorites') => {
      setWatchlist((prev) => {
        const existing = prev.find((m) => m.path === movie.path || m.title === movie.title);
        if (existing) {
          if (existing.folder !== folder) {
            return prev.map((m) =>
              m.path === movie.path || m.title === movie.title ? { ...m, folder } : m
            );
          }
          return prev.filter((m) => m.path !== movie.path && m.title !== movie.title);
        }
        const defaultFolder: WatchlistFolder =
          movie.typeBadge === 'ANIME' ||
          movie.typeBadge === 'SERIES' ||
          movie.typeBadge === 'DRAMA'
            ? 'anime_series'
            : folder;
        return [{ ...movie, folder: defaultFolder }, ...prev];
      });
    },
    []
  );

  const handleRecordWatchProgress = useCallback(
    (
      movie: MovieCardItem,
      episode?: EpisodeItem,
      episodeIdx?: number,
      source?: StreamSource,
      seconds?: number,
      duration?: number
    ) => {
      setContinueWatching((prev) => {
        const existing = prev.find(
          (p) => p.movie.path === movie.path || p.movie.title === movie.title
        );
        const filtered = prev.filter(
          (p) => p.movie.path !== movie.path && p.movie.title !== movie.title
        );
        const entry: WatchProgressItem = {
          movie,
          episodeId: episode?.id ?? existing?.episodeId,
          episodeIdx: episodeIdx ?? existing?.episodeIdx ?? 0,
          episodeLabel: episode?.label ?? existing?.episodeLabel,
          quality: source?.quality ?? existing?.quality,
          audio: source?.audio ?? existing?.audio,
          updatedAt: Date.now(),
          progressSeconds: seconds && seconds > 0 ? seconds : existing?.progressSeconds || 0,
          durationSeconds: duration && duration > 0 ? duration : existing?.durationSeconds || 0,
        };
        return [entry, ...filtered].slice(0, 18);
      });
    },
    []
  );

  const displayedItems = useMemo(() => {
    let list = [...items];

    if (audioFilter !== 'ALL') {
      list = list.filter((i) => {
        const lang = (i.language + ' ' + i.title).toUpperCase();
        if (audioFilter === 'BANGLA') return lang.includes('BANGLA') || lang.includes('BENGALI');
        if (audioFilter === 'HINDI') return lang.includes('HINDI');
        if (audioFilter === 'DUAL') return lang.includes('DUAL') || lang.includes('MULTI');
        if (audioFilter === 'SUB') return lang.includes('SUB') || lang.includes('JAP') || lang.includes('KOR');
        return true;
      });
    }

    if (qualityFilter !== 'ALL') {
      list = list.filter((i) => {
        const q = (i.quality + ' ' + i.title).toUpperCase();
        if (qualityFilter === '4K') return q.includes('4K') || q.includes('2160P') || q.includes('UHD');
        if (qualityFilter === '1080P') return q.includes('1080P') || q.includes('FULL HD') || q.includes('FHD');
        if (qualityFilter === 'WEBDL') return q.includes('WEB-DL') || q.includes('WEBRIP') || q.includes('BLURAY');
        if (qualityFilter === 'HDTC') return q.includes('HDTC') || q.includes('CAM') || q.includes('HDTS');
        return true;
      });
    }

    if (yearFilter !== 'ALL') {
      list = list.filter((i) => {
        const t = i.title;
        if (yearFilter === '2026') return t.includes('2026');
        if (yearFilter === '2025') return t.includes('2025');
        if (yearFilter === 'OLDER') return !t.includes('2026') && !t.includes('2025');
        return true;
      });
    }

    if (sortBy === 'HOT_HYPE') {
      list = sortItemsByHotAndHype(list);
    } else if (sortBy === 'LATEST') {
      list.sort((a, b) => getItemMinutesAgo(a) - getItemMinutesAgo(b));
    } else if (sortBy === 'RATING') {
      list = sortItemsByHighRating(list);
    } else if (sortBy === 'VIEWS') {
      list.sort((a, b) => parseViewsToNumber(b.views) - parseViewsToNumber(a.views));
    } else if (sortBy === 'TITLE') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    }

    return list;
  }, [items, audioFilter, qualityFilter, yearFilter, sortBy]);

  const heroSlides = useMemo(() => {
    const pool = normalizeMovieCardList(
      currentCategory.path === '/'
        ? [...displayedItems, ...TOP_10_THIS_WEEK_ITEMS]
        : displayedItems
    );
    const seen = new Set<string>();
    const unique: MovieCardItem[] = [];
    for (const item of pool) {
      const tk = item.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seen.has(item.path) && !seen.has(tk) && item.poster) {
        seen.add(item.path);
        seen.add(tk);
        unique.push(item);
      }
    }
    unique.sort((a, b) => (b.hypeScore || 0) - (a.hypeScore || 0));
    return unique.length > 0 ? unique.slice(0, 8) : displayedItems.slice(0, 8);
  }, [displayedItems, currentCategory.path]);

  const [heroSlideIdx, setHeroSlideIdx] = useState(0);

  useEffect(() => {
    setHeroSlideIdx(0);
  }, [currentCategory.path]);

  useEffect(() => {
    if (activeTab !== 'browse' || selectedMovie || submittedSearch || currentPage !== 1) return;
    if (heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setHeroSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [activeTab, selectedMovie, submittedSearch, currentPage, heroSlides.length]);

  const top10ThisWeekItems = useMemo(() => {
    const merged: MovieCardItem[] = [];
    const seen = new Set<string>();
    const combined = normalizeMovieCardList([...displayedItems, ...TOP_10_THIS_WEEK_ITEMS]);
    for (const item of combined) {
      const tk = item.title.toLowerCase().replace(/[^a-z0-9]/g, '');
      if (!seen.has(item.path) && !seen.has(tk) && item.poster) {
        seen.add(item.path);
        seen.add(tk);
        merged.push(item);
        if (merged.length >= 10) break;
      }
    }
    return merged.slice(0, 10);
  }, [displayedItems]);

  const last24hItems = useMemo(() => {
    const recentPool: MovieCardItem[] = [];
    const seen = new Set<string>();
    const liveNotifMovies = serverNotifications.map((n) => n.movie).filter(Boolean);
    const combined = sortItemsByRecentUpload([
      ...liveNotifMovies,
      ...items,
      ...TOP_10_THIS_WEEK_ITEMS,
    ]);
    for (const item of combined) {
      const titleKey = item.title.toLowerCase().trim();
      if (seen.has(item.path) || seen.has(titleKey)) continue;
      const mins = getItemMinutesAgo(item);
      if (mins <= 1440 || item.isPinned) {
        seen.add(item.path);
        seen.add(titleKey);
        recentPool.push(item);
      }
    }
    const baseList = recentPool.length >= 8 ? recentPool : combined.slice(0, 24);
    if (last24hFilter === 'ALL') return baseList;
    if (last24hFilter === 'ANIME') return baseList.filter((i) => i.typeBadge === 'ANIME');
    if (last24hFilter === 'SERIES') {
      return baseList.filter(
        (i) => i.typeBadge === 'SERIES' || i.typeBadge === 'DRAMA' || Boolean(i.episodePill)
      );
    }
    return baseList.filter((i) => i.typeBadge === 'MOVIE' && !i.episodePill);
  }, [items, serverNotifications, last24hFilter]);

  // Light prefetch only for hero + first 4 visible cards (avoid saturating mobile bandwidth)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const toWarm = [heroSlides[0], ...displayedItems.slice(0, 4)].filter(Boolean);
      const seen = new Set<string>();
      toWarm.forEach((m, idx) => {
        if (m?.path && !seen.has(m.path)) {
          seen.add(m.path);
          prefetchMovieDetails(m.path, m.title, activeNodeId, idx === 0);
        }
      });
    }, 350);
    return () => window.clearTimeout(timer);
  }, [heroSlides, displayedItems, activeNodeId]);

  const isMovieInWatchlist = useCallback(
    (movie: MovieCardItem | null) => {
      if (!movie) return false;
      return watchlist.some((m) => m.path === movie.path || m.title === movie.title);
    },
    [watchlist]
  );

  const getMovieWatchlistFolder = useCallback(
    (movie: MovieCardItem | null): WatchlistFolder => {
      if (!movie) return 'favorites';
      const found = watchlist.find((m) => m.path === movie.path || m.title === movie.title);
      return found?.folder || 'favorites';
    },
    [watchlist]
  );

  const selectedMovieProgress = useMemo(() => {
    if (!selectedMovie) return undefined;
    return continueWatching.find(
      (p) => p.movie.path === selectedMovie.path || p.movie.title === selectedMovie.title
    );
  }, [selectedMovie, continueWatching]);

  const findCat = (path: string) =>
    ALL_CATEGORIES.find((c) => c.path === path) || ALL_CATEGORIES[0];

  const topNavTabs = [
    { label: 'Trending', cat: findCat('/') },
    { label: 'Anime', cat: findCat('/anime') },
    { label: 'New Bengali', cat: findCat('/language/bangla') },
    { label: 'Bangla Dub', cat: findCat('/language/bangla-dubbed') },
    { label: 'K-Drama', cat: findCat('/drama') },
    { label: 'South Indian', cat: findCat('/southIndian') },
    { label: 'Bollywood', cat: findCat('/bollywood') },
    { label: 'Series', cat: findCat('/ongoing') },
    { label: 'WWE', cat: findCat('/category/wwe') },
    { label: 'Marvel MCU', cat: findCat('/collection/mcu-marvel-cinematic-universe') },
  ];

  const handlePrefetchMovie = useCallback(
    (movie: MovieCardItem) => {
      prefetchMovieDetails(movie.path, movie.title, activeNodeId, true);
    },
    [activeNodeId]
  );

  return (
    <div className="min-h-screen w-full text-[#F5F2EB] flex flex-col pb-28">
      {/* Offline Banner */}
      {!isOnline && (
        <div className="gold-gradient-bg text-[#050507] px-4 py-2 text-xs font-extrabold flex items-center justify-center gap-2 z-50">
          <WifiOff className="w-4 h-4 shrink-0" />
          <span>Offline Mode — ক্যাশ করা মুভি তালিকা এবং আপনার ওয়াচলিস্ট দেখানো হচ্ছে</span>
        </div>
      )}

      {/* Full-Width Liquid Glass Header */}
      <Navbar
        searchQuery={searchQuery}
        submittedSearch={submittedSearch}
        suggestions={suggestions}
        loadingSuggestions={loadingSuggestions}
        showSearchDropdown={showSearchDropdown}
        recentSearches={recentSearches}
        searchContainerRef={searchContainerRef}
        last24hCount={last24hItems.length}
        isIOS={isIOS}
        topNavTabs={topNavTabs}
        activeTab={activeTab}
        currentCategory={currentCategory}
        onGoHome={() => handleSelectCategory(ALL_CATEGORIES[0])}
        onSearchQueryChange={(val) => {
          setSearchQuery(val);
          setShowSearchDropdown(true);
        }}
        onSearchFocus={() => setShowSearchDropdown(true)}
        onSearchSubmit={handleSearchSubmit}
        onClearSearch={() => {
          setSearchQuery('');
          setSubmittedSearch('');
          setSuggestions([]);
        }}
        onSelectSuggestion={(sug) => {
          saveRecentSearch(sug.title);
          setShowSearchDropdown(false);
          setSelectedMovie(sug);
        }}
        onSelectRecentSearch={(term) => {
          setSearchQuery(term);
          setSubmittedSearch(term);
          setCurrentPage(1);
          setShowSearchDropdown(false);
          setActiveTab('browse');
        }}
        onClearRecentSearches={() => setRecentSearches([])}
        onOpenLast24h={() => setShowLast24hModal(true)}
        onOpenInstallModal={() => setShowInstallModal(true)}
        onSelectCategory={handleSelectCategory}
      />

      <div className="relative w-full max-w-[1440px] mx-auto flex-1">
        {/* TAB 1: HOME & BROWSE */}
        {activeTab === 'browse' && (
          <main className="space-y-8 sm:space-y-10 px-3.5 sm:px-6 lg:px-10 pt-4 sm:pt-5">
            {!submittedSearch && currentPage === 1 && (
              <HeroSpotlight
                slides={heroSlides}
                slideIdx={heroSlideIdx}
                isSaved={isMovieInWatchlist}
                onChangeSlide={setHeroSlideIdx}
                onSelectMovie={setSelectedMovie}
                onToggleWatchlist={(m) => handleToggleWatchlist(m)}
              />
            )}

            {/* Continue Watching Rail */}
            {continueWatching.length > 0 && !submittedSearch && currentPage === 1 && (
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#E5C17A]/14 border border-[#E5C17A]/30 flex items-center justify-center text-[#E5C17A]">
                      <Clock className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-[#F5F2EB] tracking-tight">
                        Continue Watching
                      </h2>
                      <p className="text-[11px] text-[#9E9AA6] hidden sm:block">
                        যেখান থেকে শেষ করেছিলেন, সেখান থেকেই চালু করুন
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('watchlist')}
                    className="px-3 py-1 rounded-full liquid-pill hover:border-[#E5C17A]/40 text-xs text-[#F8E2B4] font-bold flex items-center gap-0.5 transition-colors cursor-pointer"
                  >
                    <span>View All</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-3.5 overflow-x-auto no-scrollbar pb-1.5">
                  {continueWatching.slice(0, 8).map((entry) => {
                    const pct =
                      entry.durationSeconds && entry.progressSeconds
                        ? Math.min(
                            98,
                            Math.max(
                              8,
                              Math.round((entry.progressSeconds / entry.durationSeconds) * 100)
                            )
                          )
                        : 30;
                    const posterUrl = optimizePosterUrl(entry.movie.poster);
                    return (
                      <motion.button
                        key={entry.movie.path}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => setSelectedMovie(entry.movie)}
                        className="w-48 sm:w-56 shrink-0 rounded-[20px] overflow-hidden liquid-card hover-sheen hover:border-[#E5C17A]/50 cursor-pointer group text-left transition-colors"
                      >
                        <div className="relative aspect-[16/10] w-full bg-[#050507] overflow-hidden">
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
                            <div className="w-full h-full flex items-center justify-center bg-[#101219]">
                              <Film className="w-6 h-6 text-[#E5C17A]/70" />
                            </div>
                          )}
                          <div className="absolute inset-0 bg-[#050507]/35 group-hover:bg-[#050507]/20 transition-colors flex items-center justify-center">
                            <div className="w-10 h-10 rounded-full gold-gradient-bg text-[#050507] flex items-center justify-center shadow-[0_0_22px_rgba(229,193,122,0.55)] group-hover:scale-105 transition-transform">
                              <Play className="w-4 h-4 fill-current ml-0.5" />
                            </div>
                          </div>
                          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/15">
                            <div
                              className="h-full gold-gradient-bg"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                        <div className="p-3">
                          <div className="text-xs sm:text-[13px] font-bold text-[#F5F2EB] group-hover:text-[#F8E2B4] transition-colors truncate">
                            {entry.movie.title}
                          </div>
                          <div className="text-[10px] text-[#E5C17A] truncate mt-0.5 font-semibold font-mono">
                            {entry.episodeLabel || 'Movie'} · {formatResumeTime(entry.progressSeconds)}
                          </div>
                        </div>
                      </motion.button>
                    );
                  })}
                </div>
              </motion.section>
            )}

            {/* Top 10 This Week — Apple TV+ / Netflix Sculpted Gold Numerals Rail */}
            {!submittedSearch && currentPage === 1 && top10ThisWeekItems.length > 0 && (
              <motion.section
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3.5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-[#E5C17A]/14 border border-[#E5C17A]/30 flex items-center justify-center text-[#E5C17A]">
                      <Trophy className="w-4 h-4" />
                    </div>
                    <div>
                      <h2 className="text-base sm:text-lg font-black text-[#F5F2EB] tracking-tight">
                        TOP 10 THIS WEEK · সেরা ১০ হিট
                      </h2>
                      <p className="text-[11px] text-[#9E9AA6] hidden sm:block">
                        এই সপ্তাহের সবচেয়ে জনপ্রিয় সিনেমা ও ওয়েব সিরিজ
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSelectCategory(findCat('/mostwatch/7d'))}
                    className="px-3 py-1 rounded-full liquid-pill hover:border-[#E5C17A]/40 text-xs text-[#F8E2B4] font-bold flex items-center gap-0.5 transition-colors cursor-pointer"
                  >
                    <span>Most Watched</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-end gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2 pt-1">
                  {top10ThisWeekItems.map((item, idx) => (
                    <div
                      key={item.path + idx}
                      className="relative flex items-end shrink-0 pl-7 sm:pl-9"
                    >
                      <span
                        aria-hidden="true"
                        className="rank-numeral pointer-events-none absolute -left-0.5 bottom-6 z-0 text-[84px] sm:text-[106px]"
                      >
                        {idx + 1}
                      </span>
                      <div className="relative z-10 w-[144px] sm:w-[168px]">
                        <MovieCard
                          item={item}
                          rankBadge={idx + 1}
                          isSaved={isMovieInWatchlist(item)}
                          onSelect={setSelectedMovie}
                          onToggleWatchlist={(m) => handleToggleWatchlist(m)}
                          onPrefetch={handlePrefetchMovie}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </motion.section>
            )}

            {/* Main Catalog Section */}
            <section className="space-y-5">
              <FilterBar
                submittedSearch={submittedSearch}
                currentCategory={currentCategory}
                currentPage={currentPage}
                maxPage={maxPage}
                audioFilter={audioFilter}
                qualityFilter={qualityFilter}
                yearFilter={yearFilter}
                sortBy={sortBy}
                onChangeAudio={setAudioFilter}
                onChangeQuality={setQualityFilter}
                onChangeYear={setYearFilter}
                onChangeSort={setSortBy}
              />

              {loadingCatalog && items.length === 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                  {Array.from({ length: 12 }).map((_, idx) => (
                    <MovieCardSkeleton key={idx} />
                  ))}
                </div>
              ) : displayedItems.length === 0 ? (
                <div className="rounded-[28px] liquid-glass p-12 text-center space-y-3.5">
                  <div className="w-14 h-14 rounded-2xl liquid-pill flex items-center justify-center mx-auto text-[#E5C17A]/70">
                    <Film className="w-6 h-6" />
                  </div>
                  <h3 className="text-base font-extrabold text-[#F5F2EB]">
                    কোনো মুভি বা সিরিজ পাওয়া যায়নি
                  </h3>
                  <button
                    type="button"
                    onClick={() => {
                      setAudioFilter('ALL');
                      setQualityFilter('ALL');
                      setYearFilter('ALL');
                      setSubmittedSearch('');
                      setSearchQuery('');
                      setCurrentPage(1);
                    }}
                    className="px-6 py-2.5 rounded-full gold-btn text-xs font-extrabold cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                  {displayedItems.map((item) => (
                    <MovieCard
                      key={item.path + item.title}
                      item={item}
                      isSaved={isMovieInWatchlist(item)}
                      onSelect={setSelectedMovie}
                      onToggleWatchlist={(m) => handleToggleWatchlist(m)}
                      onPrefetch={handlePrefetchMovie}
                    />
                  ))}
                </div>
              )}

              {/* Curated Collections Rail */}
              {!submittedSearch && currentPage === 1 && (
                <div className="pt-4 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-[#E5C17A]/14 border border-[#E5C17A]/30 flex items-center justify-center text-[#E5C17A]">
                        <Layers className="w-4 h-4" />
                      </div>
                      <h2 className="text-base sm:text-lg font-black text-[#F5F2EB] tracking-tight">
                        COLLECTIONS · জনপ্রিয় কালেকশন
                      </h2>
                    </div>
                    <button
                      type="button"
                      onClick={() => setActiveTab('categories')}
                      className="px-3 py-1 rounded-full liquid-pill hover:border-[#E5C17A]/40 text-xs text-[#F8E2B4] font-bold flex items-center gap-0.5 transition-colors cursor-pointer"
                    >
                      <span>Explore All</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-1.5">
                    {CURATED_COLLECTION_CARDS.map((coll) => (
                      <motion.button
                        key={coll.path}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() =>
                          handleSelectCategory({
                            label: coll.title,
                            bnLabel: coll.bnTitle,
                            path: coll.path,
                            group: 'collection',
                          })
                        }
                        className="w-[220px] sm:w-[250px] shrink-0 rounded-[22px] liquid-card hover-sheen hover:border-[#E5C17A]/50 p-3 text-left flex flex-col justify-between transition-colors group cursor-pointer"
                      >
                        <div className="grid grid-cols-2 gap-1.5 aspect-[16/10] w-full rounded-2xl overflow-hidden bg-[#050507] mb-2.5 border border-white/[0.06]">
                          {coll.posters.map((posterUrl, pIdx) => (
                            <div key={pIdx} className="w-full h-full overflow-hidden bg-[#101219]">
                              <img
                                src={optimizePosterUrl(posterUrl)}
                                alt=""
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            </div>
                          ))}
                        </div>
                        <div>
                          <h3 className="text-xs sm:text-sm font-extrabold text-[#F5F2EB] line-clamp-1 group-hover:text-[#F8E2B4] transition-colors">
                            {coll.title}
                          </h3>
                          <div className="mt-1 flex items-center justify-between text-[11px] text-[#9E9AA6] gap-2">
                            <span className="truncate">{coll.bnTitle}</span>
                            <span className="font-mono text-[#E5C17A] font-bold shrink-0">
                              {coll.countLabel}
                            </span>
                          </div>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Upcoming Releases */}
              {!submittedSearch && currentPage === 1 && (
                <div className="pt-3 space-y-3.5">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-xl bg-[#E5C17A]/14 border border-[#E5C17A]/30 flex items-center justify-center text-[#E5C17A]">
                        <Calendar className="w-4 h-4" />
                      </div>
                      <h2 className="text-base sm:text-lg font-black text-[#F5F2EB] tracking-tight">
                        UPCOMING RELEASES · আপকামিং রিলিজ
                      </h2>
                    </div>
                  </div>

                  <div className="flex items-stretch gap-3.5 overflow-x-auto no-scrollbar pb-1.5">
                    {UPCOMING_RELEASES.map((up) => (
                      <motion.button
                        key={up.id}
                        whileHover={{ y: -3 }}
                        whileTap={{ scale: 0.97 }}
                        type="button"
                        onClick={() => {
                          setSearchQuery(up.searchQuery);
                          setSubmittedSearch(up.searchQuery);
                          setCurrentPage(1);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className="w-[142px] sm:w-[164px] shrink-0 rounded-[20px] overflow-hidden liquid-card hover-sheen hover:border-[#E5C17A]/50 cursor-pointer group flex flex-col text-left transition-colors"
                      >
                        <div className="relative aspect-[2/3] w-full bg-[#050507] overflow-hidden">
                          <img
                            src={optimizePosterUrl(up.poster)}
                            alt={up.title}
                            referrerPolicy="no-referrer"
                            loading="lazy"
                            decoding="async"
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                          <div
                            title={up.fullDate}
                            className="absolute top-2.5 left-2.5 rounded-xl overflow-hidden shadow-xl border border-[#E5C17A]/35 text-center min-w-[40px]"
                          >
                            <div className="gold-gradient-bg text-[#050507] text-[8px] font-black uppercase py-0.5 px-1.5">
                              {up.month}
                            </div>
                            <div className="bg-[#050507]/90 backdrop-blur-md text-[#F5F2EB] text-xs font-extrabold font-mono py-0.5 px-1.5">
                              {up.day}
                            </div>
                          </div>
                        </div>
                        <div className="p-3 w-full">
                          <h3 className="text-xs font-bold text-[#F5F2EB] truncate group-hover:text-[#F8E2B4] transition-colors">
                            {up.title}
                          </h3>
                          <p className="text-[10px] text-[#9E9AA6] mt-0.5">{up.fullDate}</p>
                        </div>
                      </motion.button>
                    ))}
                  </div>
                </div>
              )}

              {/* Liquid Glass Pagination */}
              <div className="rounded-[24px] liquid-glass p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => handlePageChange(currentPage - 1)}
                    className="min-h-[42px] px-4 py-1.5 rounded-full liquid-pill hover:border-[#E5C17A]/45 disabled:opacity-35 text-xs font-bold text-[#F5F2EB] flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                    <span>Prev</span>
                  </button>

                  {Array.from({ length: 5 }, (_, idx) => {
                    const start = Math.max(1, Math.min(currentPage - 2, maxPage - 4));
                    const pageNum = start + idx;
                    if (pageNum < 1 || pageNum > maxPage) return null;
                    const active = currentPage === pageNum;
                    return (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => handlePageChange(pageNum)}
                        className={`min-h-[42px] min-w-[42px] px-3 py-1.5 rounded-full text-xs font-extrabold font-mono tabular-nums transition-all cursor-pointer ${
                          active
                            ? 'gold-btn'
                            : 'bg-white/[0.045] border border-white/[0.07] text-[#C8C3B8] hover:border-[#E5C17A]/40 hover:text-[#F5F2EB]'
                        }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}

                  <button
                    type="button"
                    disabled={currentPage >= maxPage}
                    onClick={() => handlePageChange(currentPage + 1)}
                    className="min-h-[42px] px-4 py-1.5 rounded-full liquid-pill hover:border-[#E5C17A]/45 disabled:opacity-35 text-xs font-bold text-[#F5F2EB] flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <span>Next</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <form onSubmit={handleJumpPage} className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={maxPage}
                    value={jumpPageInput}
                    onChange={(e) => setJumpPageInput(e.target.value)}
                    placeholder={`Page (1-${maxPage})`}
                    className="w-32 min-h-[42px] px-4 py-1.5 rounded-full bg-white/[0.045] border border-white/10 text-xs text-[#F5F2EB] placeholder-[#8E8A98] font-mono tabular-nums focus:outline-none focus:border-[#E5C17A]"
                  />
                  <button
                    type="submit"
                    className="min-h-[42px] px-5 py-1.5 rounded-full gold-btn text-xs font-extrabold whitespace-nowrap cursor-pointer"
                  >
                    Go
                  </button>
                </form>
              </div>
            </section>
          </main>
        )}

        {/* TAB 2: EXPLORE HUB */}
        {activeTab === 'categories' && (
          <ExploreHub
            currentCategory={currentCategory}
            adultUnlocked={adultUnlocked}
            onUnlockAdult={() => {
              setAdultUnlocked(true);
              try {
                sessionStorage.setItem(ADULT_UNLOCK_STORAGE_KEY, '1');
              } catch {
                // ignore
              }
            }}
            onSelectCategory={handleSelectCategory}
            onBackHome={() => setActiveTab('browse')}
          />
        )}

        {/* TAB 3: WATCHLIST & HISTORY */}
        {activeTab === 'watchlist' && (
          <WatchlistView
            watchlist={watchlist}
            continueWatching={continueWatching}
            folderTab={watchlistFolderTab}
            onChangeFolderTab={setWatchlistFolderTab}
            onSelectMovie={setSelectedMovie}
            onImportData={(newWatchlist, newHistory) => {
              setWatchlist(newWatchlist);
              setContinueWatching(newHistory);
            }}
            onClearHistory={() => setContinueWatching([])}
            onDiscoverMovies={() => setActiveTab('browse')}
          />
        )}

        {/* TAB 4: PROFILE & SERVER HUB */}
        {activeTab === 'me' && (
          <ProfileHub
            activeNodeId={activeNodeId}
            watchlistCount={watchlist.length}
            historyCount={continueWatching.length}
            pushEnabled={pushEnabled}
            adultUnlocked={adultUnlocked}
            onSelectNode={setActiveNodeId}
            onTogglePushAlerts={handleTogglePushAlerts}
            onToggleAdultGate={() => {
              const next = !adultUnlocked;
              setAdultUnlocked(next);
              try {
                sessionStorage.setItem(ADULT_UNLOCK_STORAGE_KEY, next ? '1' : '0');
              } catch {
                // ignore
              }
            }}
            onOpenRequestModal={() => {
              setRequestPrefillTitle('');
              setRequestPrefillType('MOVIE');
              setShowRequestModal(true);
            }}
            onOpenInstallModal={() => setShowInstallModal(true)}
          />
        )}
      </div>

      {/* Bottom Navigation */}
      <BottomNav
        activeTab={activeTab}
        watchlistCount={watchlist.length}
        onSelectHome={() => handleSelectCategory(ALL_CATEGORIES[0])}
        onSelectExplore={() => setActiveTab('categories')}
        onSelectWatchlist={() => setActiveTab('watchlist')}
        onSelectHub={() => setActiveTab('me')}
      />

      {/* Video Player & Movie Detail Modal */}
      <MovieDetailModal
        key={selectedMovie?.path || 'none'}
        movie={selectedMovie}
        relatedMovies={displayedItems}
        activeNodeId={activeNodeId}
        savedProgress={selectedMovieProgress}
        isMiniPlayer={isMiniPlayer}
        onToggleMiniPlayer={(mini) => setIsMiniPlayer(mini)}
        onClose={() => {
          setIsMiniPlayer(false);
          setSelectedMovie(null);
        }}
        onSelectMovie={(m) => {
          setIsMiniPlayer(false);
          setSelectedMovie(m);
        }}
        isInWatchlist={isMovieInWatchlist(selectedMovie)}
        currentFolder={getMovieWatchlistFolder(selectedMovie)}
        onToggleWatchlist={handleToggleWatchlist}
        onRecordWatchProgress={handleRecordWatchProgress}
        onSearchByActor={handleTriggerActorSearch}
        onOpenReportModal={(prefillTitle) => {
          setRequestPrefillTitle(prefillTitle);
          setRequestPrefillType('BROKEN_LINK');
          setShowRequestModal(true);
        }}
      />

      {/* Movie Request & Server Modal */}
      <MovieRequestModal
        isOpen={showRequestModal}
        initialTitle={requestPrefillTitle}
        initialType={requestPrefillType}
        activeNodeId={activeNodeId}
        onSelectNode={setActiveNodeId}
        onClose={() => setShowRequestModal(false)}
      />

      {/* Last 24 Hours Drawer */}
      <Last24hDrawer
        isOpen={showLast24hModal}
        items={last24hItems}
        filter={last24hFilter}
        onChangeFilter={setLast24hFilter}
        onSelectMovie={setSelectedMovie}
        onPrefetch={handlePrefetchMovie}
        onClose={() => setShowLast24hModal(false)}
      />

      {/* PWA Install & Share Modal */}
      <PWAInstallModal
        isOpen={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        isInstallable={isInstallable}
        isInstalled={isInstalled}
        isIOS={isIOS}
        onTriggerInstall={install}
      />
    </div>
  );
}
