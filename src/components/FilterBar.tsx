import React from 'react';
import { motion } from 'motion/react';
import { ArrowUpDown, Calendar, Sparkles, SlidersHorizontal } from 'lucide-react';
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
    <div className="rounded-[24px] liquid-glass p-4 sm:p-5 space-y-3.5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-[#E5C17A]/14 border border-[#E5C17A]/35 flex items-center justify-center text-[#E5C17A] shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-xl font-extrabold text-[#F5F2EB] tracking-tight truncate">
              {submittedSearch
                ? `সার্চ ফলাফল: "${submittedSearch}"`
                : `${currentCategory.label} · ${currentCategory.bnLabel}`}
            </h2>
          </div>
        </div>
        <span className="text-[11px] sm:text-xs text-[#E5C17A] font-mono tabular-nums shrink-0 px-3 py-1 rounded-full bg-white/[0.04] border border-[#E5C17A]/25">
          Page {currentPage}/{maxPage}
        </span>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          {(
            [
              { label: 'All Audio', id: 'ALL' },
              { label: 'Bengali', id: 'BANGLA' },
              { label: 'Hindi', id: 'HINDI' },
              { label: 'Dual Audio', id: 'DUAL' },
              { label: 'Anime / Sub', id: 'SUB' },
            ] as const
          ).map((f) => {
            const active = audioFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => onChangeAudio(f.id)}
                className={`relative px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active ? 'text-[#050507]' : 'text-[#B5B0BE] hover:text-[#F5F2EB]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="audioFilterPill"
                    transition={{ type: 'spring', stiffness: 450, damping: 32 }}
                    className="absolute inset-0 rounded-full gold-gradient-bg shadow-[0_6px_18px_rgba(229,193,122,0.36)]"
                  />
                )}
                {!active && (
                  <span className="absolute inset-0 rounded-full bg-white/[0.045] border border-white/[0.07]" />
                )}
                <span className="relative z-10">{f.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-white/[0.045] hover:bg-white/[0.07] border border-white/[0.09] hover:border-[#E5C17A]/35 rounded-full px-3 py-1.5 transition-colors">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#E5C17A]" />
            <select
              value={qualityFilter}
              onChange={(e) => onChangeQuality(e.target.value as QualityFilterOption)}
              aria-label="Filter quality"
              className="bg-transparent text-xs font-semibold text-[#F5F2EB] focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-[#0b0c10]">All Quality</option>
              <option value="4K" className="bg-[#0b0c10]">4K UHD</option>
              <option value="1080P" className="bg-[#0b0c10]">1080p FHD</option>
              <option value="WEBDL" className="bg-[#0b0c10]">WEB-DL</option>
              <option value="HDTC" className="bg-[#0b0c10]">HDTC</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-white/[0.045] hover:bg-white/[0.07] border border-white/[0.09] hover:border-[#E5C17A]/35 rounded-full px-3 py-1.5 transition-colors">
            <Calendar className="w-3.5 h-3.5 text-[#E5C17A]" />
            <select
              value={yearFilter}
              onChange={(e) => onChangeYear(e.target.value as YearFilterOption)}
              aria-label="Filter release year"
              className="bg-transparent text-xs font-semibold text-[#F5F2EB] focus:outline-none cursor-pointer"
            >
              <option value="ALL" className="bg-[#0b0c10]">All Years</option>
              <option value="2026" className="bg-[#0b0c10]">2026</option>
              <option value="2025" className="bg-[#0b0c10]">2025</option>
              <option value="OLDER" className="bg-[#0b0c10]">Older</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-white/[0.045] hover:bg-white/[0.07] border border-white/[0.09] hover:border-[#E5C17A]/35 rounded-full px-3 py-1.5 transition-colors">
            <ArrowUpDown className="w-3.5 h-3.5 text-[#E5C17A]" />
            <select
              value={sortBy}
              onChange={(e) => onChangeSort(e.target.value as SortByOption)}
              aria-label="Sort order"
              className="bg-transparent text-xs font-semibold text-[#F5F2EB] focus:outline-none cursor-pointer"
            >
              <option value="HOT_HYPE" className="bg-[#0b0c10]">Hot &amp; New</option>
              <option value="LATEST" className="bg-[#0b0c10]">Latest Upload</option>
              <option value="RATING" className="bg-[#0b0c10]">Top Rated</option>
              <option value="VIEWS" className="bg-[#0b0c10]">Most Popular</option>
              <option value="TITLE" className="bg-[#0b0c10]">A–Z</option>
            </select>
          </div>
        </div>
      </div>
    </div>
  );
};
