"use client";

import { useState } from "react";

export interface SearchBarFilters {
  query: string;
  category: string;
  date: string;
}

export interface SearchBarProps {
  onSearch?: (filters: SearchBarFilters) => void;
}

export function SearchBar({ onSearch }: SearchBarProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("SEMUA");
  const [date, setDate] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearch) {
      onSearch({ query, category, date });
    } else {
      const target = document.getElementById("paket-wisata");
      if (target) {
        target.scrollIntoView({ behavior: "smooth" });
      }
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto -mt-8 sm:-mt-10 relative z-20 px-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white/95 backdrop-blur-md rounded-2xl p-1.5 sm:p-2 shadow-xl shadow-sky-950/5 border border-slate-200/80 focus-within:ring-2 focus-within:ring-primary-400 text-slate-800 transition-all text-left"
      >
        {/* Desktop & Tablet View: 1 baris ramping dan lurus teratur */}
        <div className="hidden sm:flex items-center gap-1.5 sm:gap-2 h-12">
          {/* 1. Input Destinasi / Kata Kunci */}
          <div className="flex items-center flex-1 min-w-0 pl-3 h-full">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 text-slate-400 shrink-0 mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            <input
              id="desktop-search-query"
              type="text"
              aria-label="Cari destinasi atau paket wisata"
              placeholder="Cari paket wisata, destinasi, atau rute..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent font-medium text-slate-800 text-xs sm:text-sm py-2 focus:outline-none placeholder:text-slate-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus kata kunci pencarian"
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer mr-1"
                title="Hapus kata kunci"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Divider */}
          <div className="w-px h-6 bg-slate-200 shrink-0" />

          {/* 2. Kategori Wisata */}
          <div className="flex items-center shrink-0 min-w-[155px] max-w-[185px] h-full px-1">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-1.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9.568 3H5.25A2.25 2.25 0 0 0 3 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 0 0 5.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 0 0 9.568 3Z"
              />
              <path strokeLinecap="round" strokeLinejoin="round" d="M6 6h.008v.008H6V6Z" />
            </svg>
            <select
              id="desktop-search-category"
              aria-label="Kategori paket wisata"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full bg-transparent font-medium text-slate-700 text-xs sm:text-sm py-2 focus:outline-none cursor-pointer"
            >
              <option value="SEMUA">Semua Kategori</option>
              <option value="Gunung & Petualangan">Gunung & Ijen</option>
              <option value="Safari & Alam">Safari & Baluran</option>
              <option value="Pantai & Bahari">Pantai & Pulau</option>
            </select>
          </div>

          {/* Divider */}
          <div className="w-px h-6 bg-slate-200 shrink-0" />

          {/* 3. Tanggal Keberangkatan */}
          <div className="flex items-center shrink-0 w-[145px] h-full px-1">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-3.5 h-3.5 text-slate-400 shrink-0 mr-1.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M6.75 3v2.25M17.25 3v2.253M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 9v7.5"
              />
            </svg>
            <input
              id="desktop-search-date"
              type="date"
              aria-label="Tanggal keberangkatan"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full bg-transparent font-medium text-slate-700 text-xs py-2 focus:outline-none cursor-pointer"
            />
          </div>

          {/* 4. Tombol Cari */}
          <button
            type="submit"
            aria-label="Cari paket wisata"
            className="h-full px-5 bg-gradient-to-r from-primary-600 to-primary-700 hover:from-primary-700 hover:to-primary-800 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 active:scale-98"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            <span>Cari</span>
          </button>
        </div>

        {/* Mobile View: Form teratur, tinggi seragam, ramah sentuhan */}
        <div className="flex flex-col gap-2 sm:hidden">
          {/* Baris 1: Kata Kunci */}
          <div className="flex items-center h-10 bg-slate-50/90 rounded-xl px-2.5 border border-slate-200/80">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4 text-slate-400 shrink-0 mr-2"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            <input
              id="mobile-search-query"
              type="text"
              aria-label="Cari destinasi atau paket wisata"
              placeholder="Cari paket wisata, destinasi..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full bg-transparent font-medium text-slate-800 text-xs py-2 focus:outline-none placeholder:text-slate-400"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Hapus kata kunci pencarian"
                className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
                </svg>
              </button>
            )}
          </div>

          {/* Baris 2: Kategori & Tanggal (2 kolom sejajar) */}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex items-center h-10 bg-slate-50/90 rounded-xl px-2.5 border border-slate-200/80">
              <select
                id="mobile-search-category"
                aria-label="Kategori wisata"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
              >
                <option value="SEMUA">Semua Kategori</option>
                <option value="Gunung & Petualangan">Gunung & Ijen</option>
                <option value="Safari & Alam">Safari & Baluran</option>
                <option value="Pantai & Bahari">Pantai & Pulau</option>
              </select>
            </div>

            <div className="flex items-center h-10 bg-slate-50/90 rounded-xl px-2 border border-slate-200/80">
              <input
                id="mobile-search-date"
                type="date"
                aria-label="Tanggal keberangkatan"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full bg-transparent text-xs font-medium text-slate-700 focus:outline-none cursor-pointer"
              />
            </div>
          </div>

          {/* Baris 3: Tombol Cari Full Width */}
          <button
            type="submit"
            aria-label="Cari paket wisata"
            className="h-10 w-full bg-gradient-to-r from-primary-600 to-primary-700 hover:from-primary-700 hover:to-primary-800 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer active:scale-98"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="m21 21-5.197-5.197m0 0A7.5 7.5 0 1 0 5.196 5.196a7.5 7.5 0 0 0 10.607 10.607Z"
              />
            </svg>
            <span>Cari Paket Wisata</span>
          </button>
        </div>
      </form>
    </div>
  );
}
