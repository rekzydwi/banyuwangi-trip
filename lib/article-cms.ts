import { z } from "zod";

// ─── Status & Kategori Artikel ───────────────────────────────────────────────
export const ARTICLE_STATUSES = ["DRAFT", "SCHEDULED", "PUBLISHED", "ARCHIVED"] as const;
export type ArticleStatusValue = (typeof ARTICLE_STATUSES)[number];

export const PREDEFINED_CATEGORIES = [
  "Destinasi Wisata",
  "Panduan & Tips",
  "Kuliner & Oleh-oleh",
  "Budaya & Tradisi",
  "Open Trip & Event",
] as const;
export type ArticleCategory = (typeof PREDEFINED_CATEGORIES)[number] | (string & {});

// ─── Tipe Blok Konten (Structured JSON Block Editor) ─────────────────────────
export const ARTICLE_BLOCK_TYPES = [
  "paragraph",
  "heading",
  "quote",
  "list",
  "image",
  "callout",
  "divider",
] as const;
export type ArticleBlockType = (typeof ARTICLE_BLOCK_TYPES)[number];

export interface ArticleParagraphBlock {
  id: string;
  type: "paragraph";
  text: string;
  align?: "left" | "center" | "justify" | "right";
}

export interface ArticleHeadingBlock {
  id: string;
  type: "heading";
  level: 1 | 2 | 3 | 4;
  text: string;
}

export interface ArticleQuoteBlock {
  id: string;
  type: "quote";
  text: string;
  citation?: string;
}

export interface ArticleListBlock {
  id: string;
  type: "list";
  listType?: "unordered" | "ordered";
  items: string[];
}

export interface ArticleImageBlock {
  id: string;
  type: "image";
  src: string;
  alt?: string;
  caption?: string;
  publicId?: string;
  imageSource?: "upload" | "url";
}

export interface ArticleCalloutBlock {
  id: string;
  type: "callout";
  calloutType?: "info" | "warning" | "tip" | "danger";
  title?: string;
  text: string;
}

export interface ArticleDividerBlock {
  id: string;
  type: "divider";
}

export type ArticleBlock =
  | ArticleParagraphBlock
  | ArticleHeadingBlock
  | ArticleQuoteBlock
  | ArticleListBlock
  | ArticleImageBlock
  | ArticleCalloutBlock
  | ArticleDividerBlock;

// ─── Skema Validasi Zod untuk Blok Konten ────────────────────────────────────
export const ParagraphBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("paragraph"),
  text: z.string().min(1, "Teks paragraf tidak boleh kosong"),
  align: z.enum(["left", "center", "justify", "right"]).optional().default("left"),
});

export const HeadingBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("heading"),
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]),
  text: z.string().min(1, "Teks heading tidak boleh kosong"),
});

export const QuoteBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("quote"),
  text: z.string().min(1, "Teks kutipan tidak boleh kosong"),
  citation: z.string().trim().optional(),
});

export const ListBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("list"),
  listType: z.enum(["unordered", "ordered"]).optional().default("unordered"),
  items: z.array(z.string().trim().min(1)).min(1, "Daftar harus memiliki minimal 1 butir item"),
});

export const ImageBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("image"),
  src: z.string().trim().min(1, "URL atau sumber gambar wajib diisi"),
  alt: z.string().trim().optional().default(""),
  caption: z.string().trim().optional().default(""),
  publicId: z.string().trim().optional(),
  imageSource: z.enum(["upload", "url"]).optional().default("url"),
});

export const CalloutBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("callout"),
  calloutType: z.enum(["info", "warning", "tip", "danger"]).optional().default("tip"),
  title: z.string().trim().optional(),
  text: z.string().min(1, "Teks callout tidak boleh kosong"),
});

export const DividerBlockSchema = z.object({
  id: z.string().min(1),
  type: z.literal("divider"),
});

export const ArticleBlockSchema = z.discriminatedUnion("type", [
  ParagraphBlockSchema,
  HeadingBlockSchema,
  QuoteBlockSchema,
  ListBlockSchema,
  ImageBlockSchema,
  CalloutBlockSchema,
  DividerBlockSchema,
]);

// ─── Skema Validasi Pembuatan & Pembaruan Artikel ─────────────────────────────
export const ArticleCreateSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, "Judul artikel minimal 5 karakter")
    .max(200, "Judul artikel maksimal 200 karakter"),
  slug: z
    .string()
    .trim()
    .min(3, "Slug minimal 3 karakter")
    .max(120, "Slug maksimal 120 karakter")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh berisi huruf kecil, angka, dan tanda minus (-)"),
  excerpt: z
    .string()
    .trim()
    .min(20, "Ringkasan artikel minimal 20 karakter")
    .max(500, "Ringkasan artikel maksimal 500 karakter"),
  content: z
    .array(ArticleBlockSchema)
    .min(1, "Konten artikel wajib memiliki minimal 1 blok konten"),
  coverImage: z.string().trim().min(1, "Gambar cover artikel wajib diunggah/diisi"),
  coverImagePublicId: z.string().trim().nullable().optional(),
  coverImageAlt: z.string().trim().nullable().optional(),
  category: z.string().trim().min(2, "Kategori artikel wajib dipilih"),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
  status: z.enum(ARTICLE_STATUSES).optional().default("DRAFT"),
  featured: z.boolean().optional().default(false),
  readingTimeMinutes: z.number().int().min(1).optional(),
  seoTitle: z.string().trim().max(100).nullable().optional(),
  seoDescription: z.string().trim().max(300).nullable().optional(),
  canonicalUrl: z.string().trim().url("Format canonical URL tidak valid").nullable().optional().or(z.literal("")),
  authorName: z.string().trim().optional(),
  authorRole: z.string().trim().optional(),
  authorImage: z.string().trim().nullable().optional(),
  publishedAt: z.union([z.string(), z.date()]).nullable().optional(),
  scheduledAt: z.union([z.string(), z.date()]).nullable().optional(),
});

export const ArticleUpdateSchema = ArticleCreateSchema.partial().extend({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(120)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .optional(),
});

export type ArticleCreateInput = z.infer<typeof ArticleCreateSchema>;
export type ArticleUpdateInput = z.infer<typeof ArticleUpdateSchema>;

// ─── Utility: Slugify ────────────────────────────────────────────────────────
export function slugifyArticle(value: string): string {
  if (!value) return "";
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // Hapus diakritik/aksen
    .replace(/[^a-z0-9]+/g, "-") // Ganti karakter non-alfanumerik dengan strip
    .replace(/^-+|-+$/g, "") // Hapus strip di awal dan akhir
    .slice(0, 120);
}

export function slugifyHeading(text: string, id?: string): string {
  if (!text) return `section-${id || "heading"}`;
  const base = text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || `section-${id || "heading"}`;
}

export interface ArticleTocItem {
  id: string;
  text: string;
  level: number;
}

/**
 * Membangun mapping ID heading yang unik dan stabil untuk seluruh blok konten.
 * Digunakan bersama oleh extractHeadingsFromBlocks dan ArticleContentRenderer
 * agar ID jangkar TOC dan elemen HTML DOM dijamin 100% konsisten.
 */
export function buildHeadingIdMap(blocks: ArticleBlock[]): Map<string, string> {
  const map = new Map<string, string>();
  if (!Array.isArray(blocks)) return map;
  const seenIds = new Set<string>();

  for (const block of blocks) {
    if (block.type === "heading" && block.text?.trim()) {
      const slug = slugifyHeading(block.text, block.id);
      let uniqueId = slug;
      let counter = 1;
      while (seenIds.has(uniqueId)) {
        uniqueId = `${slug}-${counter++}`;
      }
      seenIds.add(uniqueId);
      map.set(block.id, uniqueId);
    }
  }
  return map;
}

export function extractHeadingsFromBlocks(blocks: ArticleBlock[]): ArticleTocItem[] {
  if (!Array.isArray(blocks)) return [];
  const headingIdMap = buildHeadingIdMap(blocks);
  const items: ArticleTocItem[] = [];

  for (const block of blocks) {
    if (block.type === "heading" && block.text?.trim()) {
      const level = [1, 2, 3, 4].includes(block.level) ? block.level : 2;
      // Ambil heading level 2 dan level 3 untuk daftar isi
      if (level === 2 || level === 3) {
        const id = headingIdMap.get(block.id) || slugifyHeading(block.text, block.id);
        items.push({
          id,
          text: block.text.trim(),
          level,
        });
      }
    }
  }
  return items;
}

// ─── Utility: Perhitungan Waktu Baca (Reading Time) ───────────────────────────
export function calculateReadingTime(blocks: ArticleBlock[]): { minutes: number; words: number; readTime: string } {
  if (!Array.isArray(blocks) || blocks.length === 0) {
    return { minutes: 1, words: 0, readTime: "1 min read" };
  }

  let totalWords = 0;

  for (const block of blocks) {
    if (block.type === "paragraph" || block.type === "heading" || block.type === "quote") {
      if (block.text) {
        totalWords += block.text.trim().split(/\s+/).filter(Boolean).length;
      }
    } else if (block.type === "list" && Array.isArray(block.items)) {
      for (const item of block.items) {
        if (typeof item === "string") {
          totalWords += item.trim().split(/\s+/).filter(Boolean).length;
        }
      }
    } else if (block.type === "image") {
      // Bobot gambar ~12 kata (waktu jeda mata)
      totalWords += 12;
    } else if (block.type === "callout" && block.text) {
      totalWords += block.text.trim().split(/\s+/).filter(Boolean).length;
      if (block.title) {
        totalWords += block.title.trim().split(/\s+/).filter(Boolean).length;
      }
    }
  }

  const WORDS_PER_MINUTE = 200;
  const minutes = Math.max(1, Math.ceil(totalWords / WORDS_PER_MINUTE));
  return { minutes, words: totalWords, readTime: `${minutes} min read` };
}

// ─── Utility: Normalisasi & Validasi Blok Konten ──────────────────────────────
export function normalizeArticleBlocks(raw: unknown): ArticleBlock[] {
  if (!Array.isArray(raw)) return [];

  const validBlocks: ArticleBlock[] = [];

  raw.forEach((item, index) => {
    if (!item || typeof item !== "object") return;
    const block = item as Record<string, unknown>;
    const id = typeof block.id === "string" && block.id.trim() ? block.id.trim() : `block-${index + 1}`;
    const rawType = typeof block.type === "string" ? block.type.trim() : "paragraph";

    if (rawType === "heading") {
      const level = [1, 2, 3, 4].includes(Number(block.level)) ? (Number(block.level) as 1 | 2 | 3 | 4) : 2;
      const text = typeof block.text === "string" ? block.text.trim() : "";
      if (text) {
        validBlocks.push({ id, type: "heading", level, text });
      }
    } else if (rawType === "quote") {
      const text = typeof block.text === "string" ? block.text.trim() : "";
      const citation = typeof block.citation === "string" ? block.citation.trim() : undefined;
      if (text) {
        validBlocks.push({ id, type: "quote", text, ...(citation && { citation }) });
      }
    } else if (rawType === "list") {
      const listType = block.listType === "ordered" ? "ordered" : "unordered";
      const items = Array.isArray(block.items)
        ? block.items
            .filter((i): i is string => typeof i === "string" && Boolean(i.trim()))
            .map((i) => i.trim())
        : [];
      if (items.length > 0) {
        validBlocks.push({ id, type: "list", listType, items });
      }
    } else if (rawType === "image") {
      const src = typeof block.src === "string" ? block.src.trim() : "";
      if (src) {
        validBlocks.push({
          id,
          type: "image",
          src,
          alt: typeof block.alt === "string" ? block.alt.trim() : "",
          caption: typeof block.caption === "string" ? block.caption.trim() : "",
          publicId: typeof block.publicId === "string" && block.publicId ? block.publicId.trim() : undefined,
          imageSource: block.imageSource === "upload" ? "upload" : "url",
        });
      }
    } else if (rawType === "callout") {
      const text = typeof block.text === "string" ? block.text.trim() : "";
      if (text) {
        const allowedCallouts = ["info", "warning", "tip", "danger"] as const;
        const calloutType = typeof block.calloutType === "string" && (allowedCallouts as readonly string[]).includes(block.calloutType)
          ? (block.calloutType as (typeof allowedCallouts)[number])
          : "tip";
        const title = typeof block.title === "string" ? block.title.trim() : undefined;
        validBlocks.push({ id, type: "callout", calloutType, text, ...(title && { title }) });
      }
    } else if (rawType === "divider") {
      validBlocks.push({ id, type: "divider" });
    } else {
      // Default: paragraph
      const text = typeof block.text === "string" ? block.text.trim() : "";
      const allowedAligns = ["left", "center", "justify", "right"] as const;
      const align = typeof block.align === "string" && (allowedAligns as readonly string[]).includes(block.align)
        ? (block.align as (typeof allowedAligns)[number])
        : undefined;
      if (text) {
        validBlocks.push({ id, type: "paragraph", text, ...(align && { align }) });
      }
    }
  });

  return validBlocks;
}

// ─── Utility: Parsing Tanggal & Waktu WIB (Asia/Jakarta) ──────────────────────
export function parseArticleDateTime(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function formatArticleDateWib(dateValue?: Date | string | null): string {
  const d = parseArticleDateTime(dateValue);
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(d);
}

export function formatArticleDateTimeWib(dateValue?: Date | string | null): string {
  const d = parseArticleDateTime(dateValue);
  if (!d) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d) + " WIB";
}

