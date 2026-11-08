"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { type TransformedArticle } from "@/lib/article-db";

const FALLBACK_IMAGE =
  "https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80";

interface ArticleRelatedProps {
  articles: TransformedArticle[];
}

function RelatedCard({ article }: { article: TransformedArticle }) {
  const [imgSrc, setImgSrc] = useState<string>(
    article.coverImage?.trim() ? article.coverImage : FALLBACK_IMAGE
  );

  return (
    <article className="group flex flex-col bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs hover:shadow-md transition-all duration-300 hover:-translate-y-1">
      {/* Cover Image */}
      <Link
        href={`/artikel/${article.slug}`}
        className="relative aspect-[16/10] w-full overflow-hidden bg-slate-100 block"
      >
        <Image
          src={imgSrc}
          alt={article.coverImageAlt || article.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          className="object-cover group-hover:scale-105 transition-transform duration-500 ease-out"
          onError={() => setImgSrc(FALLBACK_IMAGE)}
        />
        <div className="absolute top-3 left-3">
          <span className="inline-block text-[11px] font-bold text-sky-800 bg-sky-100/90 backdrop-blur-xs px-2.5 py-0.5 rounded-md border border-sky-200/80 shadow-2xs">
            {article.category}
          </span>
        </div>
      </Link>

      {/* Card Content */}
      <div className="p-4 sm:p-5 flex flex-col flex-1">
        <div className="flex items-center gap-2 text-[11px] text-slate-400 mb-2 font-medium">
          <span>{article.date}</span>
          <span>•</span>
          <span>{article.readTime}</span>
        </div>

        <h3 className="text-sm sm:text-base font-bold text-slate-900 group-hover:text-sky-600 transition-colors line-clamp-2 leading-snug mb-2">
          <Link href={`/artikel/${article.slug}`}>
            {article.title}
          </Link>
        </h3>

        <p className="text-xs text-slate-500 line-clamp-2 leading-relaxed mb-4 flex-1">
          {article.excerpt}
        </p>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
          <span className="text-slate-400 font-medium truncate max-w-[150px]">
            {article.authorName}
          </span>
          <Link
            href={`/artikel/${article.slug}`}
            className="font-bold text-sky-600 hover:text-sky-700 inline-flex items-center gap-1 group-hover:translate-x-0.5 transition-transform"
          >
            <span>Baca</span>
            <span>→</span>
          </Link>
        </div>
      </div>
    </article>
  );
}

export function ArticleRelated({ articles }: ArticleRelatedProps) {
  if (!articles || articles.length === 0) {
    return null;
  }

  return (
    <section className="mt-14 pt-10 border-t border-slate-200/80">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-2">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-sky-600">
            Rekomendasi Terkait
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight mt-1">
            Artikel Terkait Lainnya
          </h2>
        </div>
        <Link
          href="/artikel"
          className="text-xs font-semibold text-slate-600 hover:text-sky-600 transition inline-flex items-center gap-1"
        >
          <span>Lihat Semua Artikel</span>
          <span>→</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6">
        {articles.slice(0, 3).map((article) => (
          <RelatedCard key={article.id} article={article} />
        ))}
      </div>
    </section>
  );
}

