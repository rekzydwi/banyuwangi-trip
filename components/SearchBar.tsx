"use client";

import { useState } from "react";

interface SearchBarProps {
  onSearch?: (filters: { query: string; category: string; date: string }) => void;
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
    <div className="w-full max-w-4xl mx-auto -mt-10 sm:-mt-12 relative z-20 px-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl shadow-xl shadow-emerald-950/10 p-3 sm:p-4 border border-emerald-50 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center"
      >
        {/* Destinasi Input */}
        <div className="sm:col-span-5 px-3 py-2 bg-gray-50/80 hover:bg-gray-50 rounded-xl transition-colors">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Destinasi / Paket
          </label>
          <div className="flex items-center gap-2 mt-0.5">
            <svg
              className="w-4 h-4 text-emerald-600 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Kawah Ijen, Baluran, Pulau Merah..."
              className="w-full bg-transparent text-sm text-gray-900 placeholder-gray-400 focus:outline-none"
            />
          </div>
        </div>

        {/* Kategori Selector */}
        <div className="sm:col-span-3 px-3 py-2 bg-gray-50/80 hover:bg-gray-50 rounded-xl transition-colors">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Kategori Wisata
          </label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full mt-0.5 bg-transparent text-sm text-gray-800 font-medium focus:outline-none cursor-pointer"
          >
            <option value="SEMUA">Semua Kategori</option>
            <option value="Gunung & Petualangan">Gunung & Ijen</option>
            <option value="Safari & Alam">Safari & Baluran</option>
            <option value="Pantai & Bahari">Pantai & Pulau</option>
          </select>
        </div>

        {/* Tanggal Input */}
        <div className="sm:col-span-2 px-3 py-2 bg-gray-50/80 hover:bg-gray-50 rounded-xl transition-colors">
          <label className="block text-[11px] font-bold uppercase tracking-wider text-emerald-800">
            Keberangkatan
          </label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="w-full mt-0.5 bg-transparent text-xs text-gray-800 font-medium focus:outline-none cursor-pointer"
          />
        </div>

        {/* Search CTA Button */}
        <div className="sm:col-span-2">
          <button
            type="submit"
            className="w-full h-full min-h-[46px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/25 transition-all hover:scale-[1.02] flex items-center justify-center gap-2 cursor-pointer"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2.5}
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              />
            </svg>
            <span>Cari</span>
          </button>
        </div>
      </form>
    </div>
  );
}
