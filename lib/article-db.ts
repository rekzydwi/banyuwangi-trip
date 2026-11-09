import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import {
  type ArticleBlock,
  type ArticleStatusValue,
  calculateReadingTime,
  formatArticleDateWib,
  normalizeArticleBlocks,
} from "./article-cms";

export interface TransformedArticle {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  readTime: string;
  readingTimeMinutes: number;
  date: string;
  coverImage: string;
  coverImageAlt: string | null;
  coverImagePublicId: string | null;
  featured: boolean;
  status: ArticleStatusValue;
  tags: string[];
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalUrl: string | null;
  authorId: string;
  authorName: string;
  authorRole: string | null;
  authorImage: string | null;
  content: ArticleBlock[];
  scheduledAt: string | null;
  publishedAt: string | null;
  views: number;
  createdAt: string;
  updatedAt: string;
}

export interface ArticleRowInput {
  id: string;
  title: string;
  slug: string;
  category: string;
  excerpt: string;
  content: unknown;
  readingTimeMinutes?: number | null;
  coverImage: string;
  coverImageAlt?: string | null;
  coverImagePublicId?: string | null;
  featured?: boolean | null;
  status: string;
  tags?: unknown;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  authorId: string;
  authorName?: string | null;
  authorRole?: string | null;
  authorImage?: string | null;
  scheduledAt?: Date | string | null;
  publishedAt?: Date | string | null;
  views?: number | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export function transformArticle(row: ArticleRowInput): TransformedArticle {
  const content = normalizeArticleBlocks(row.content);
  const readingTimeMinutes =
    typeof row.readingTimeMinutes === "number" && row.readingTimeMinutes > 0
      ? row.readingTimeMinutes
      : calculateReadingTime(content).minutes;
  const readTime = `${readingTimeMinutes} min read`;

  const publishedDate = row.publishedAt || row.createdAt;
  const dateFormatted = formatArticleDateWib(publishedDate);

  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    category: row.category,
    excerpt: row.excerpt,
    readTime,
    readingTimeMinutes,
    date: dateFormatted,
    coverImage: row.coverImage,
    coverImageAlt: row.coverImageAlt || null,
    coverImagePublicId: row.coverImagePublicId || null,
    featured: Boolean(row.featured),
    status: row.status as ArticleStatusValue,
    tags: Array.isArray(row.tags) ? row.tags : [],
    seoTitle: row.seoTitle || null,
    seoDescription: row.seoDescription || null,
    canonicalUrl: row.canonicalUrl || null,
    authorId: row.authorId,
    authorName: row.authorName || "Tim Trip Banyuwangi",
    authorRole: row.authorRole || "Editorial",
    authorImage: row.authorImage || null,
    content,
    views: typeof row.views === "number" ? row.views : 0,
    scheduledAt: row.scheduledAt ? new Date(row.scheduledAt).toISOString() : null,
    publishedAt: row.publishedAt ? new Date(row.publishedAt).toISOString() : null,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

// ─── 1. Sinkronisasi Artikel Terjadwal (Cron / On-Demand) ─────────────────────
export async function syncScheduledArticles(): Promise<{ count: number }> {
  try {
    const now = new Date();
    const result = await prisma.article.updateMany({
      where: {
        status: "SCHEDULED",
        scheduledAt: { lte: now },
      },
      data: {
        status: "PUBLISHED",
        publishedAt: now,
      },
    });

    if (result.count > 0) {
      console.log(`[Articles Sync] Otomatis memublikasikan ${result.count} artikel terjadwal.`);
    }

    return { count: result.count };
  } catch (err) {
    console.error("[Articles Sync] Gagal menyinkronkan artikel terjadwal:", err);
    return { count: 0 };
  }
}

// ─── 2. Query Publik: Ambil Artikel Tayang (Published Only) ───────────────────
export interface GetPublishedArticlesOptions {
  category?: string;
  tag?: string;
  search?: string;
  sort?: "newest" | "oldest" | "popular" | "title-asc" | "title-desc" | string;
  page?: number;
  perPage?: number;
}

export async function getPublishedArticles(options: GetPublishedArticlesOptions = {}) {
  await syncScheduledArticles();

  const now = new Date();
  const page = Math.max(1, options.page || 1);
  const perPage = Math.min(50, Math.max(1, options.perPage || 12));

  const where: Prisma.ArticleWhereInput = {
    status: "PUBLISHED",
    OR: [
      { publishedAt: { lte: now } },
      { publishedAt: null },
    ],
  };

  if (options.category && options.category.toLowerCase() !== "semua") {
    where.category = { equals: options.category, mode: "insensitive" };
  }

  if (options.tag?.trim()) {
    where.tags = { has: options.tag.trim() };
  }

  if (options.search?.trim()) {
    const q = options.search.trim();
    where.AND = [
      {
        OR: [
          { title: { contains: q, mode: "insensitive" } },
          { slug: { contains: q, mode: "insensitive" } },
          { excerpt: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
          { tags: { has: q } },
        ],
      },
    ];
  }

  let orderBy: Prisma.ArticleOrderByWithRelationInput[] = [
    { featured: "desc" },
    { publishedAt: "desc" },
    { createdAt: "desc" },
  ];

  if (options.sort === "oldest") {
    orderBy = [{ publishedAt: "asc" }, { createdAt: "asc" }];
  } else if (options.sort === "popular") {
    orderBy = [{ views: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }];
  } else if (options.sort === "title-asc") {
    orderBy = [{ title: "asc" }];
  } else if (options.sort === "title-desc") {
    orderBy = [{ title: "desc" }];
  }

  const [total, rows] = await Promise.all([
    prisma.article.count({ where }),
    prisma.article.findMany({
      where,
      orderBy,
      skip: (page - 1) * perPage,
      take: perPage,
    }),
  ]);

  return {
    articles: rows.map(transformArticle),
    pagination: {
      page,
      perPage,
      total,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
    },
  };
}

// ─── 3. Query Publik: Ambil Detail Artikel Berdasarkan Slug ───────────────────
export async function getArticleBySlugFromDb(slug: string): Promise<TransformedArticle | null> {
  if (!slug) return null;
  await syncScheduledArticles();

  const now = new Date();
  const row = await prisma.article.findFirst({
    where: {
      slug,
      status: "PUBLISHED",
      OR: [
        { publishedAt: { lte: now } },
        { publishedAt: null },
      ],
    },
  });

  if (!row) return null;
  return transformArticle(row);
}

// ─── 4. Query Publik: Ambil Artikel Populer / Rekomendasi ─────────────────────
export async function getPopularArticlesFromDb(limit = 4): Promise<TransformedArticle[]> {
  await syncScheduledArticles();
  const now = new Date();

  const rows = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      OR: [
        { publishedAt: { lte: now } },
        { publishedAt: null },
      ],
    },
    orderBy: [{ featured: "desc" }, { publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  return rows.map(transformArticle);
}

// ─── 4b. Query Publik: Ambil Artikel Utama / Featured (dengan Fallback Terbaru) ───
export async function getFeaturedArticleFromDb(): Promise<TransformedArticle | null> {
  await syncScheduledArticles();
  const now = new Date();
  const whereBase: Prisma.ArticleWhereInput = {
    status: "PUBLISHED",
    OR: [
      { publishedAt: { lte: now } },
      { publishedAt: null },
    ],
  };

  // 1. Coba cari artikel dengan featured: true
  const featured = await prisma.article.findFirst({
    where: { ...whereBase, featured: true },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  });
  if (featured) return transformArticle(featured);

  // 2. Fallback: artikel Published terbaru
  const latest = await prisma.article.findFirst({
    where: whereBase,
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
  });
  if (latest) return transformArticle(latest);

  return null;
}

// ─── 4c. Query Publik: Ambil Kategori yang Memiliki Artikel Published ──────────
export async function getPublishedCategories(): Promise<string[]> {
  await syncScheduledArticles();
  const now = new Date();
  const results = await prisma.article.findMany({
    where: {
      status: "PUBLISHED",
      OR: [
        { publishedAt: { lte: now } },
        { publishedAt: null },
      ],
    },
    select: { category: true },
    distinct: ["category"],
    orderBy: { category: "asc" },
  });

  return results.map((r) => r.category).filter(Boolean);
}

// ─── 5. Query Publik: Ambil Artikel Terkait (Related Articles) ────────────────
export async function getRelatedArticlesFromDb(
  currentSlug: string,
  category: string,
  limit = 3
): Promise<TransformedArticle[]> {
  await syncScheduledArticles();
  const now = new Date();

  const whereBase: Prisma.ArticleWhereInput = {
    slug: { not: currentSlug },
    status: "PUBLISHED",
    OR: [
      { publishedAt: { lte: now } },
      { publishedAt: null },
    ],
  };

  const sameCategoryRows = await prisma.article.findMany({
    where: {
      ...whereBase,
      category: { equals: category, mode: "insensitive" },
    },
    orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
    take: limit,
  });

  if (sameCategoryRows.length < limit) {
    const existingSlugs = [currentSlug, ...sameCategoryRows.map((r) => r.slug)];
    const additional = await prisma.article.findMany({
      where: {
        slug: { notIn: existingSlugs },
        status: "PUBLISHED",
        OR: [
          { publishedAt: { lte: now } },
          { publishedAt: null },
        ],
      },
      orderBy: [{ featured: "desc" }, { publishedAt: "desc" }],
      take: limit - sameCategoryRows.length,
    });
    return [...sameCategoryRows, ...additional].map(transformArticle);
  }

  return sameCategoryRows.map(transformArticle);
}

// ─── 5b. Query Publik: Ambil Artikel Sebelumnya & Berikutnya (Navigasi) ────────
export interface PrevNextArticleItem {
  title: string;
  slug: string;
  coverImage: string;
  category: string;
}

export interface PrevNextArticles {
  prev: PrevNextArticleItem | null;
  next: PrevNextArticleItem | null;
}

export async function getPrevNextArticles(
  currentSlug: string,
  currentPublishedAt?: Date | string | null
): Promise<PrevNextArticles> {
  await syncScheduledArticles();
  const now = new Date();
  const baseDate = currentPublishedAt ? new Date(currentPublishedAt) : now;

  const whereBase: Prisma.ArticleWhereInput = {
    slug: { not: currentSlug },
    status: "PUBLISHED",
    OR: [
      { publishedAt: { lte: now } },
      { publishedAt: null },
    ],
  };

  const [prev, next] = await Promise.all([
    // Artikel sebelum (dipublikasikan sebelum baseDate)
    prisma.article.findFirst({
      where: {
        ...whereBase,
        publishedAt: { lt: baseDate },
      },
      orderBy: [{ publishedAt: "desc" }, { createdAt: "desc" }],
      select: {
        title: true,
        slug: true,
        coverImage: true,
        category: true,
      },
    }),
    // Artikel sesudah (dipublikasikan setelah baseDate)
    prisma.article.findFirst({
      where: {
        ...whereBase,
        publishedAt: { gt: baseDate },
      },
      orderBy: [{ publishedAt: "asc" }, { createdAt: "asc" }],
      select: {
        title: true,
        slug: true,
        coverImage: true,
        category: true,
      },
    }),
  ]);

  return { prev, next };
}

// ─── 5c. Mutasi Publik: Catat / Increment View Artikel secara Atomik ───────────
export async function incrementArticleViews(slug: string): Promise<number | null> {
  if (!slug) return null;
  const now = new Date();

  // Pastikan artikel PUBLISHED dan waktu terbit sudah lewat
  const article = await prisma.article.findFirst({
    where: {
      slug,
      status: "PUBLISHED",
      OR: [
        { publishedAt: { lte: now } },
        { publishedAt: null },
      ],
    },
    select: { id: true },
  });

  if (!article) return null;

  const updated = await prisma.article.update({
    where: { id: article.id },
    data: {
      views: { increment: 1 },
    },
    select: { views: true },
  });

  return updated.views;
}

// ─── 6. Query Admin: Ambil Daftar Artikel Lengkap dengan Status Counts ────────
export interface GetAdminArticlesOptions {
  search?: string;
  status?: string;
  category?: string;
  page?: number;
  perPage?: number;
}

export async function getAdminArticles(options: GetAdminArticlesOptions = {}) {
  await syncScheduledArticles();

  const page = Math.max(1, options.page || 1);
  const perPage = Math.min(50, Math.max(1, options.perPage || 15));

  const where: Prisma.ArticleWhereInput = {};

  if (options.status && ["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"].includes(options.status)) {
    where.status = options.status as ArticleStatusValue;
  }

  if (options.category && options.category.toLowerCase() !== "semua") {
    where.category = { equals: options.category, mode: "insensitive" };
  }

  if (options.search?.trim()) {
    const q = options.search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { slug: { contains: q, mode: "insensitive" } },
      { authorName: { contains: q, mode: "insensitive" } },
      { category: { contains: q, mode: "insensitive" } },
    ];
  }

  const [total, rows, statusGroups] = await Promise.all([
    prisma.article.count({ where }),
    prisma.article.findMany({
      where,
      orderBy: [{ updatedAt: "desc" }],
      skip: (page - 1) * perPage,
      take: perPage,
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    }),
    prisma.article.groupBy({
      by: ["status"],
      _count: { status: true },
    }),
  ]);

  const counts: Record<ArticleStatusValue, number> = {
    DRAFT: 0,
    SCHEDULED: 0,
    PUBLISHED: 0,
    ARCHIVED: 0,
  };

  for (const group of statusGroups) {
    counts[group.status as ArticleStatusValue] = group._count.status;
  }

  const allCount = Object.values(counts).reduce((sum, c) => sum + c, 0);

  return {
    articles: rows.map(transformArticle),
    pagination: {
      page,
      perPage,
      total,
      totalPages: Math.max(1, Math.ceil(total / perPage)),
    },
    counts: {
      all: allCount,
      draft: counts.DRAFT,
      scheduled: counts.SCHEDULED,
      published: counts.PUBLISHED,
      archived: counts.ARCHIVED,
      ...counts,
    },
  };
}

// ─── 7. Query Admin: Ambil Detail Artikel (Termasuk Draft & Terjadwal) ────────
export async function getAdminArticleById(id: string): Promise<TransformedArticle | null> {
  const row = await prisma.article.findUnique({
    where: { id },
    include: {
      author: {
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      },
    },
  });

  if (!row) return null;
  return transformArticle(row);
}

