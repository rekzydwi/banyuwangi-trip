"use client";

import React from "react";
import Link from "next/link";
import { type ArticleBlock, buildHeadingIdMap } from "@/lib/article-cms";

/**
 * Merender teks dengan format markdown dasar:
 * - Bold: **teks**
 * - Italic: *teks*
 * - Code: `kode`
 * - Link: [label](url) atau <a href="url">label</a>
 */
export function ArticleTextRenderer({ text }: { text?: string }) {
  if (!text) return null;

  const tokenRegex =
    /\[([^\]]+)\]\(((?:https?:\/\/|\/|mailto:|tel:|#)[^\s)]+)\)|<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>|\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`/gi;

  const elements: React.ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      elements.push(text.substring(lastIndex, match.index));
    }

    const key = `token-${match.index}`;

    if (match[1] && match[2]) {
      // Markdown link [text](url)
      const linkLabel = match[1];
      const linkHref = match[2];
      const isExternal =
        linkHref.startsWith("http://") ||
        linkHref.startsWith("https://") ||
        linkHref.startsWith("mailto:") ||
        linkHref.startsWith("tel:");

      elements.push(
        isExternal ? (
          <a
            key={key}
            href={linkHref}
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-emerald-700 hover:text-emerald-800 underline decoration-emerald-400 hover:decoration-emerald-600 underline-offset-4 transition-colors"
          >
            {linkLabel}
          </a>
        ) : (
          <Link
            key={key}
            href={linkHref}
            className="font-medium text-emerald-700 hover:text-emerald-800 underline decoration-emerald-400 hover:decoration-emerald-600 underline-offset-4 transition-colors"
          >
            {linkLabel}
          </Link>
        )
      );
    } else if (match[3] && match[4]) {
      // HTML link dengan validasi skema aman
      const linkHref = match[3]?.trim() || "";
      const linkLabel = match[4];
      const isSafe = /^(https?:\/\/|\/|mailto:|tel:|#)/i.test(linkHref);

      if (!isSafe) {
        // Blokir skema berbahaya seperti javascript:, data:, atau vbscript:
        elements.push(
          <span key={key} className="text-slate-700">
            {linkLabel}
          </span>
        );
      } else {
        const isExternal = linkHref.startsWith("http://") || linkHref.startsWith("https://");
        elements.push(
          isExternal ? (
            <a
              key={key}
              href={linkHref}
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-emerald-700 hover:text-emerald-800 underline decoration-emerald-400 hover:decoration-emerald-600 underline-offset-4 transition-colors"
            >
              {linkLabel}
            </a>
          ) : (
            <Link
              key={key}
              href={linkHref}
              className="font-medium text-emerald-700 hover:text-emerald-800 underline decoration-emerald-400 hover:decoration-emerald-600 underline-offset-4 transition-colors"
            >
              {linkLabel}
            </Link>
          )
        );
      }
    } else if (match[5]) {
      // **bold**
      elements.push(
        <strong key={key} className="font-bold text-slate-900">
          {match[5]}
        </strong>
      );
    } else if (match[6]) {
      // *italic*
      elements.push(
        <em key={key} className="italic text-slate-800">
          {match[6]}
        </em>
      );
    } else if (match[7]) {
      // `code`
      elements.push(
        <code
          key={key}
          className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-800 text-[0.85em] font-mono font-medium"
        >
          {match[7]}
        </code>
      );
    }

    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < text.length) {
    elements.push(text.substring(lastIndex));
  }

  return <>{elements}</>;
}

/**
 * Merender satu blok konten (ArticleBlock)
 */
export function ArticleBlockRenderer({
  block,
  preview = false,
  headingId,
}: {
  block: ArticleBlock;
  preview?: boolean;
  headingId?: string;
}) {
  switch (block.type) {
    case "heading": {
      const level = block.level || 2;
      const text = block.text || "";

      if (level === 1) {
        return (
          <h2
            id={headingId}
            className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-8 mb-3 scroll-mt-28"
          >
            <ArticleTextRenderer text={text} />
          </h2>
        );
      }
      if (level === 3) {
        return (
          <h3
            id={headingId}
            className="text-lg sm:text-xl font-bold text-slate-800 tracking-tight mt-6 mb-2 scroll-mt-28"
          >
            <ArticleTextRenderer text={text} />
          </h3>
        );
      }
      if (level === 4) {
        return (
          <h4
            id={headingId}
            className="text-base sm:text-lg font-semibold text-slate-800 mt-5 mb-2 scroll-mt-28"
          >
            <ArticleTextRenderer text={text} />
          </h4>
        );
      }
      // Default: H2
      return (
        <h2
          id={headingId}
          className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mt-7 mb-2.5 scroll-mt-28"
        >
          <ArticleTextRenderer text={text} />
        </h2>
      );
    }

    case "paragraph": {
      const alignClass =
        block.align === "center"
          ? "text-center"
          : block.align === "right"
          ? "text-right"
          : block.align === "justify"
          ? "text-justify"
          : "text-left";

      return (
        <p className={`text-slate-700 leading-relaxed text-sm sm:text-base my-4 ${alignClass}`}>
          <ArticleTextRenderer text={block.text} />
        </p>
      );
    }

    case "image": {
      if (!block.src) return null;
      return (
        <figure className={preview ? "my-4" : "my-7"}>
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-50 shadow-xs">
            <img
              src={block.src}
              alt={block.alt || "Gambar artikel"}
              className="w-full object-cover max-h-[520px]"
              loading="lazy"
              decoding="async"
            />
          </div>
          {(block.caption || block.alt) && (
            <figcaption className="mt-2 text-center text-xs sm:text-sm text-slate-500 italic">
              {block.caption || block.alt}
            </figcaption>
          )}
        </figure>
      );
    }

    case "quote": {
      return (
        <figure className="my-6 pl-5 border-l-4 border-emerald-600 bg-emerald-50/40 p-4 rounded-r-xl">
          <blockquote className="italic text-slate-800 text-sm sm:text-base leading-relaxed">
            &ldquo;<ArticleTextRenderer text={block.text} />&rdquo;
          </blockquote>
          {block.citation && (
            <figcaption className="mt-2 text-xs font-semibold text-emerald-800">
              — {block.citation}
            </figcaption>
          )}
        </figure>
      );
    }

    case "list": {
      const isOrdered = block.listType === "ordered";
      const items = block.items || [];

      if (isOrdered) {
        return (
          <ol className="list-decimal list-outside pl-6 space-y-1.5 text-slate-700 my-4 text-sm sm:text-base leading-relaxed">
            {items.map((item, idx) => (
              <li key={idx}>
                <ArticleTextRenderer text={item} />
              </li>
            ))}
          </ol>
        );
      }

      return (
        <ul className="list-disc list-outside pl-6 space-y-1.5 text-slate-700 my-4 text-sm sm:text-base leading-relaxed">
          {items.map((item, idx) => (
            <li key={idx}>
              <ArticleTextRenderer text={item} />
            </li>
          ))}
        </ul>
      );
    }

    case "callout": {
      const type = block.calloutType || "info";
      const config = {
        info: {
          bg: "bg-sky-50",
          border: "border-sky-300",
          text: "text-sky-900",
          titleColor: "text-sky-950",
          icon: "ℹ️",
        },
        tip: {
          bg: "bg-emerald-50",
          border: "border-emerald-300",
          text: "text-emerald-900",
          titleColor: "text-emerald-950",
          icon: "💡",
        },
        warning: {
          bg: "bg-amber-50",
          border: "border-amber-300",
          text: "text-amber-900",
          titleColor: "text-amber-950",
          icon: "⚠️",
        },
        danger: {
          bg: "bg-rose-50",
          border: "border-rose-300",
          text: "text-rose-900",
          titleColor: "text-rose-950",
          icon: "🚨",
        },
      }[type];

      return (
        <aside className={`my-5 p-4 sm:p-5 rounded-2xl border ${config.bg} ${config.border} shadow-xs`}>
          <div className="flex items-start gap-3">
            <span className="text-xl shrink-0 leading-none">{config.icon}</span>
            <div className="min-w-0 flex-1">
              {block.title && (
                <h4 className={`font-bold text-sm sm:text-base mb-1 ${config.titleColor}`}>
                  {block.title}
                </h4>
              )}
              <div className={`text-xs sm:text-sm leading-relaxed ${config.text}`}>
                <ArticleTextRenderer text={block.text} />
              </div>
            </div>
          </div>
        </aside>
      );
    }

    case "divider": {
      return <hr className="my-8 border-t border-slate-200" />;
    }

    default:
      return null;
  }
}

/**
 * Merender daftar seluruh blok konten artikel secara berurutan
 */
export function ArticleContentRenderer({
  blocks,
  preview = false,
}: {
  blocks: ArticleBlock[];
  preview?: boolean;
}) {
  if (!blocks || blocks.length === 0) {
    return (
      <div className="py-8 text-center text-xs text-slate-400 italic">
        Belum ada konten pada artikel ini.
      </div>
    );
  }

  // Pre-calculate unique heading IDs to match TOC exactly using shared helper
  const headingIdMap = buildHeadingIdMap(blocks);

  return (
    <article className="prose prose-slate max-w-none">
      {blocks.map((block) => (
        <ArticleBlockRenderer
          key={block.id}
          block={block}
          preview={preview}
          headingId={headingIdMap.get(block.id)}
        />
      ))}
    </article>
  );
}

