"use client";

import { useState, useEffect } from "react";
import { type ArticleTocItem } from "@/lib/article-cms";

interface ArticleTableOfContentsProps {
  items: ArticleTocItem[];
}

export function ArticleTableOfContents({ items }: ArticleTableOfContentsProps) {
  const [isOpen, setIsOpen] = useState(true);
  const [activeId, setActiveId] = useState<string>("");

  useEffect(() => {
    if (!items || items.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            setActiveId(entry.target.id);
          }
        });
      },
      {
        rootMargin: "-80px 0% -60% 0%",
        threshold: 0,
      }
    );

    items.forEach((item) => {
      const el = document.getElementById(item.id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [items]);

  if (!items || items.length === 0) {
    return null;
  }

  const handleScrollTo = (e: React.MouseEvent<HTMLAnchorElement>, id: string) => {
    e.preventDefault();
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      history.pushState(null, "", `#${id}`);
      setActiveId(id);
    }
  };

  return (
    <nav
      aria-label="Daftar Isi Artikel"
      className="my-8 rounded-2xl border border-sky-100 bg-gradient-to-br from-sky-50/70 via-slate-50 to-white p-5 sm:p-6 shadow-xs transition-all"
    >
      <div className="flex items-center justify-between border-b border-sky-100/80 pb-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 text-sm font-bold">
            <svg
              className="h-4 w-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 6h16M4 12h16M4 18h7"
              />
            </svg>
          </span>
          <span className="text-sm font-bold text-slate-900 tracking-tight">
            Daftar Isi
          </span>
          <span className="text-[11px] font-medium text-slate-400">
            ({items.length} bagian)
          </span>
        </div>

        <button
          type="button"
          onClick={() => setIsOpen(!isOpen)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition text-xs font-medium flex items-center gap-1 cursor-pointer"
          aria-expanded={isOpen}
        >
          <span>{isOpen ? "Tutup" : "Buka"}</span>
          <svg
            className={`h-4 w-4 transform transition-transform duration-200 ${
              isOpen ? "rotate-180" : ""
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </button>
      </div>

      {isOpen && (
        <ul className="mt-3.5 space-y-1.5 text-xs sm:text-sm">
          {items.map((item, idx) => {
            const isActive = activeId === item.id;
            const isSub = item.level === 3;

            return (
              <li
                key={item.id}
                className={`${isSub ? "pl-5 sm:pl-6" : "pl-0"}`}
              >
                <a
                  href={`#${item.id}`}
                  onClick={(e) => handleScrollTo(e, item.id)}
                  className={`group flex items-start gap-2 py-1 transition-colors leading-relaxed ${
                    isActive
                      ? "font-semibold text-sky-600"
                      : "text-slate-600 hover:text-sky-600"
                  }`}
                >
                  <span
                    className={`shrink-0 text-[10px] mt-0.5 ${
                      isActive
                        ? "text-sky-500 font-bold"
                        : "text-slate-400 group-hover:text-sky-500"
                    }`}
                  >
                    {isSub ? "•" : `${idx + 1}.`}
                  </span>
                  <span className="hover:underline underline-offset-4 line-clamp-2">
                    {item.text}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </nav>
  );
}

