"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { type PrevNextArticles } from "@/lib/article-db";

const FALLBACK_COVER =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=80";

export function ArticlePrevNext({ prev, next }: PrevNextArticles) {
  if (!prev && !next) return null;

  return (
    <nav
      aria-label="Navigasi Artikel Sebelumnya dan Berikutnya"
      className="my-10 pt-8 border-t border-slate-200/80 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6"
    >
      {/* ─── Artikel Sebelumnya (Prev) ─── */}
      {prev ? (
        <PrevNextCard
          article={prev}
          direction="prev"
        />
      ) : (
        <div className="hidden sm:block" />
      )}

      {/* ─── Artikel Berikutnya (Next) ─── */}
      {next && (
        <PrevNextCard
          article={next}
          direction="next"
        />
      )}
    </nav>
  );
}

function PrevNextCard({
  article,
  direction,
}: {
  article: { title: string; slug: string; coverImage: string; category: string };
  direction: "prev" | "next";
}) {
  const [imgSrc, setImgSrc] = useState(
    article.coverImage?.trim() ? article.coverImage : FALLBACK_COVER
  );

  const isPrev = direction === "prev";

  return (
    <Link
      href={`/artikel/${encodeURIComponent(article.slug)}`}
      className={`group flex items-center gap-3.5 p-3.5 sm:p-4 rounded-2xl bg-white border border-slate-200/80 hover:border-sky-300 shadow-2xs hover:shadow-md transition-all duration-300 hover:-translate-y-0.5 ${
        isPrev ? "sm:flex-row" : "sm:flex-row-reverse text-right"
      }`}
    >
      {/* Thumbnail Cover */}
      <div className="relative w-16 h-16 sm:w-18 sm:h-18 rounded-xl overflow-hidden bg-slate-100 shrink-0">
        <Image
          src={imgSrc}
          alt={article.title}
          fill
          sizes="72px"
          className="object-cover group-hover:scale-105 transition-transform duration-300"
          onError={() => setImgSrc(FALLBACK_COVER)}
        />
      </div>

      {/* Detail Label */}
      <div className="min-w-0 flex-1">
        <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-sky-600 mb-0.5">
          {isPrev ? <span>← Sebelumnya</span> : <span>Berikutnya →</span>}
        </span>
        <h4 className="text-xs sm:text-sm font-bold text-slate-800 group-hover:text-sky-600 transition-colors line-clamp-2 leading-snug">
          {article.title}
        </h4>
        <span className="text-[10px] text-slate-400 font-medium mt-1 inline-block">
          {article.category}
        </span>
      </div>
    </Link>
  );
}

