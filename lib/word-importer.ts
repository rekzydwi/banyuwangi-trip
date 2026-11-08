import mammoth from "mammoth";
import { type ArticleBlock } from "./article-cms";

export interface ParsedWordArticle {
  title: string;
  category: string;
  excerpt: string;
  coverImageUrl?: string;
  coverImageAlt?: string;
  authorName?: string;
  authorRole?: string;
  tags?: string[];
  seoTitle?: string;
  seoDescription?: string;
  canonicalUrl?: string;
  featured?: boolean;
  status?: "DRAFT" | "SCHEDULED" | "PUBLISHED" | "ARCHIVED";
  scheduledAt?: string;
  content: ArticleBlock[];
  readingTimeMinutes: number;
}

function cleanQuoteText(text: string): string {
  let cleaned = text.trim();
  if (cleaned.startsWith(">")) {
    cleaned = cleaned.replace(/^>\s*/, "");
  } else if (cleaned.toLowerCase().startsWith("kutipan:")) {
    cleaned = cleaned.slice(8).trim();
  } else if (cleaned.toLowerCase().startsWith("quote:")) {
    cleaned = cleaned.slice(6).trim();
  }
  // Strip surrounding quotes
  cleaned = cleaned.replace(/^[\u201C\u201D"]+|[\u201C\u201D"]+$/g, "").trim();
  return cleaned;
}

function parseMetadataLine(line: string): { key: string; value: string } | null {
  const colonIdx = line.indexOf(":");
  if (colonIdx < 1) return null;

  const key = line.slice(0, colonIdx).trim().toLowerCase();
  const value = line.slice(colonIdx + 1).trim();

  const validKeys: Record<string, string> = {
    judul: "title",
    title: "title",
    kategori: "category",
    category: "category",
    ringkasan: "excerpt",
    excerpt: "excerpt",
    summary: "excerpt",
    cover: "coverImageUrl",
    "cover image": "coverImageUrl",
    "gambar cover": "coverImageUrl",
    "alt cover": "coverImageAlt",
    "alt teks": "coverImageAlt",
    penulis: "authorName",
    author: "authorName",
    "peran penulis": "authorRole",
    tag: "tags",
    tags: "tags",
    "seo title": "seoTitle",
    "seo judul": "seoTitle",
    "seo description": "seoDescription",
    "seo deskripsi": "seoDescription",
    "canonical url": "canonicalUrl",
    canonical: "canonicalUrl",
  };

  if (validKeys[key] && value) {
    return { key: validKeys[key], value };
  }

  return null;
}

/**
 * Mengurai file dokumen DOCX (dari Buffer atau ArrayBuffer) menjadi struktur blok ArticleBlock[].
 */
export async function parseDocxBuffer(inputBuffer: Buffer | ArrayBuffer): Promise<ParsedWordArticle> {
  const nodeBuffer = Buffer.isBuffer(inputBuffer) ? inputBuffer : Buffer.from(inputBuffer);

  // 1. Ekstrak HTML menggunakan Mammoth
  const htmlResult = await (mammoth as any).convertToHtml(
    { buffer: nodeBuffer },
    {
      styleMap: [
        "p[style-name='Quote'] => blockquote:fresh",
        "p[style-name='Intense Quote'] => blockquote:fresh",
        "p[style-name='Kutipan'] => blockquote:fresh",
      ],
      convertImage: (mammoth as any).images.imgElement((image: any) => {
        return image.read("base64").then((imageData: string) => {
          return {
            src: `data:${image.contentType};base64,${imageData}`,
          };
        });
      }),
    }
  );

  const rawTextResult = await (mammoth as any).extractRawText({ buffer: nodeBuffer });
  const rawLines = (rawTextResult.value as string)
    .split("\n")
    .map((l: string) => l.trim())
    .filter(Boolean);

  const parsedArticle: Partial<ParsedWordArticle> = {
    title: "",
    category: "Destinasi Wisata",
    excerpt: "",
    tags: ["banyuwangi", "wisata"],
    status: "DRAFT",
    featured: false,
    content: [],
  };

  const bodyLines: string[] = [];

  // 2. Periksa apakah baris awal adalah metadata (Key: Value)
  let inMetadata = true;
  for (const line of rawLines) {
    if (inMetadata) {
      const meta = parseMetadataLine(line);
      if (meta) {
        if (meta.key === "title") parsedArticle.title = meta.value;
        else if (meta.key === "category") parsedArticle.category = meta.value;
        else if (meta.key === "excerpt") parsedArticle.excerpt = meta.value;
        else if (meta.key === "coverImageUrl") parsedArticle.coverImageUrl = meta.value;
        else if (meta.key === "coverImageAlt") parsedArticle.coverImageAlt = meta.value;
        else if (meta.key === "authorName") parsedArticle.authorName = meta.value;
        else if (meta.key === "authorRole") parsedArticle.authorRole = meta.value;
        else if (meta.key === "seoTitle") parsedArticle.seoTitle = meta.value;
        else if (meta.key === "seoDescription") parsedArticle.seoDescription = meta.value;
        else if (meta.key === "canonicalUrl") parsedArticle.canonicalUrl = meta.value;
        else if (meta.key === "tags") {
          parsedArticle.tags = meta.value.split(",").map((t) => t.trim()).filter(Boolean);
        }
        continue;
      } else {
        inMetadata = false;
      }
    }
    bodyLines.push(line);
  }

  // 3. Jika judul belum ada, ambil baris teks pertama sebagai judul
  if (!parsedArticle.title && bodyLines.length > 0) {
    parsedArticle.title = bodyLines.shift() || "Judul Artikel";
  }

  // 4. Jika excerpt belum ada, ambil baris berikutnya
  if (!parsedArticle.excerpt && bodyLines.length > 0) {
    parsedArticle.excerpt = bodyLines[0].slice(0, 200);
  }

  // 5. Bangun blok konten dari baris-baris teks dan gambar
  const blocks: ArticleBlock[] = [];
  let blockCounter = 1;

  for (const line of bodyLines) {
    const id = `block-${Date.now()}-${blockCounter++}`;

    // Cek apakah heading (diawali ### atau ## atau kata kapital pendek)
    if (line.startsWith("### ")) {
      blocks.push({ id, type: "heading", level: 3, text: line.replace(/^###\s+/, "") });
    } else if (line.startsWith("## ")) {
      blocks.push({ id, type: "heading", level: 2, text: line.replace(/^##\s+/, "") });
    } else if (line.startsWith("# ")) {
      blocks.push({ id, type: "heading", level: 1, text: line.replace(/^#\s+/, "") });
    } else if (line.startsWith("- ") || line.startsWith("* ")) {
      // List item
      const itemText = line.replace(/^[-*]\s+/, "").trim();
      const lastBlock = blocks[blocks.length - 1];
      if (lastBlock && lastBlock.type === "list") {
        lastBlock.items.push(itemText);
      } else {
        blocks.push({ id, type: "list", items: [itemText] });
      }
    } else if (
      line.startsWith(">") ||
      line.toLowerCase().startsWith("kutipan:") ||
      line.toLowerCase().startsWith("quote:") ||
      (line.startsWith('"') && line.endsWith('"'))
    ) {
      blocks.push({ id, type: "quote", text: cleanQuoteText(line) });
    } else if (line.startsWith("http://") || line.startsWith("https://")) {
      // Baris berupa link gambar
      if (/\.(jpg|jpeg|png|webp|gif)/i.test(line)) {
        blocks.push({ id, type: "image", src: line, alt: "Gambar artikel", imageSource: "url" });
      } else {
        blocks.push({ id, type: "paragraph", text: line });
      }
    } else {
      blocks.push({ id, type: "paragraph", text: line });
    }
  }

  // Pastikan minimal ada 1 blok paragraf
  if (blocks.length === 0) {
    blocks.push({
      id: `block-${Date.now()}-1`,
      type: "paragraph",
      text: parsedArticle.excerpt || parsedArticle.title || "Konten artikel.",
    });
  }

  const wordCount = rawLines.join(" ").split(/\s+/).filter(Boolean).length;
  const readingTimeMinutes = Math.max(1, Math.ceil(wordCount / 200));

  return {
    title: parsedArticle.title || "Naskah Artikel Baru",
    category: parsedArticle.category || "Destinasi Wisata",
    excerpt: parsedArticle.excerpt || "Ringkasan naskah artikel dari dokumen Word.",
    coverImageUrl: parsedArticle.coverImageUrl,
    coverImageAlt: parsedArticle.coverImageAlt,
    authorName: parsedArticle.authorName,
    authorRole: parsedArticle.authorRole,
    tags: parsedArticle.tags && parsedArticle.tags.length > 0 ? parsedArticle.tags : ["banyuwangi", "wisata"],
    seoTitle: parsedArticle.seoTitle,
    seoDescription: parsedArticle.seoDescription,
    canonicalUrl: parsedArticle.canonicalUrl,
    featured: false,
    status: "DRAFT",
    content: blocks,
    readingTimeMinutes,
  };
}
