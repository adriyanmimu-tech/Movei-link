import React from 'react';
import { Calendar, Flame, SlidersHorizontal } from 'lucide-react';
import type { CategoryOption } from '../types/cinema';

export type AudioFilterOption = 'ALL' | 'BANGLA' | 'HINDI' | 'DUAL' | 'SUB';
export type QualityFilterOption = 'ALL' | '4K' | '1080P' | 'WEBDL' | 'HDTC';
export type YearFilterOption = 'ALL' | '2026' | '2025' | 'OLDER';
export type SortByOption = 'HOT_HYPE' | 'LATEST' | 'RATING' | 'VIEWS' | 'TITLE';

interface FilterBarProps {
  submittedSearch: string;
  currentCategory: CategoryOption;
  currentPage: number;
  maxPage: number;
  audioFilter: AudioFilterOption;
  qualityFilter: QualityFilterOption;
  yearFilter: YearFilterOption;
  sortBy: SortByOption;
  onChangeAudio: (val: AudioFilterOption) => void;
  onChangeQuality: (val: QualityFilterOption) => void;
  onChangeYear: (val: YearFilterOption) => void;
  onChangeSort: (val: SortByOption) => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  submittedSearch,
  currentCategory,
  currentPage,
  maxPage,
  audioFilter,
  qualityFilter,
  yearFilter,
  sortBy,
  onChangeAudio,
  onChangeQuality,
  onChangeYear,
  onChangeSort,
}) => {
  return (
    <div className="rounded-2xl glass-panel p-3.5 sm:p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <Flame className="w-5 h-5 text-rose-500 shrink-0" />
          <h2 className="text-base sm:text-xl font-extrabold text-white tracking-tight truncate">
            {submittedSearch
              ? `সার্চ ফলাফল: "${submittedSearch}"`
              : `${currentCategory.label} · ${currentCategory.bnLabel}`}
          </h2>
        </div>
        <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0 px-2.5 py-1 rounded-lg bg-[#161923] border border-white/5">
          Page {currentPage}/{maxPage}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { label: 'All Audio', id: 'ALL' },
              { label: 'Bengali', id: 'BANGLA' },
              { label: 'Hindi', id: 'HINDI' },
              { label: 'Dual Audio', id: 'DUAL' },
              { label: 'Anime / Sub', id: 'SUB' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onChangeAudio(f.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all ${
                audioFilter === f.id
                  ? 'bg-[#e11d48] text-white shadow-[0_4px_12px_rgba(225,29,72,0.4)]'
                  : 'bg-[#161923] text-slate-300 hover:text-white border border-white/5'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-[#161923] border border-white/10 rounded-xl px-2.5 py-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-rose-400" />
            <select
              value={qualityFilter}
              onChange={(e) => onChangeQuality(e.target.value as QualityFilterOption)}
              aria-label="Filter quality"
              className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none"
            >
              <option value="ALL" className="bg-[#0e1017]">All Quality</option>
              <option value="4K" className="bg-[#0e1017]">4K UHD</option>
              <option value="1080P" className="bg-[#0e1017]">1080p FHD</option>
              <option value="WEBDL" className="bg-[#0e1017]">WEB-DL</option>
              <option value="HDTC" className="bg-[#0e1017]">HDTC</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-[#161923] border border-white/10 rounded-xl px-2.5 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-rose-400" />
            <select
              value={yearFilter}
              onChange={(e) => onChangeYear(e.target.value as YearFilterOption)}
              aria-label="Filter release year"
              className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none"
            >
              <option value="ALL" className="bg-[#0e1017]">All Years</option>
              <option value="2026" className="bg-[#0e1017]">2026</option>
              <option value="2025" className="bg-[#0e1017]">2025</option>
              <option value="OLDER" className="bg-[#0e1017]">Older</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-[#161923] border border-white/10 rounded-xl px-2.5 py-1.5">
            <select
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as SortByOption)}
              aria-label="Sort order"
              className="bg-transparent text-xs font-semibold text-slate-200 focus:outline-none"
            >
              <option value="HOT_HYPE" className="bg-[#0e1017]">Hot &amp; New</option>
              <option value="LATEST" className="bg-[#0e1017]">Latest Upload</option>
              <option value="RATING" className="bg-[#0e1017]">Top Rated</option>
              <option value="VIEWS" className="bg-[#0e1017]">Most Popular</option>
              <option value="TITLE" className="bg-[#0e1017]">A–Z</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
