import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import {
  getArticleBySlugFromDb,
  getRelatedArticlesFromDb,
  getPrevNextArticles,
} from "@/lib/article-db";
import { extractHeadingsFromBlocks } from "@/lib/article-cms";
import { ArticleContentRenderer } from "@/components/articles/ArticleContentRenderer";
import { ArticleTableOfContents } from "@/components/articles/ArticleTableOfContents";
import { ArticleShareButtons } from "@/components/articles/ArticleShareButtons";
import { ArticleRelated } from "@/components/articles/ArticleRelated";
import { ArticleCoverImage } from "@/components/articles/ArticleCoverImage";
import { ArticlePrevNext } from "@/components/articles/ArticlePrevNext";
import { ReadingProgressBar } from "@/components/articles/ReadingProgressBar";
import { ArticleViewTracker } from "@/components/articles/ArticleViewTracker";

interface PageProps {
  params: Promise<{ slug: string }>;
}

function getAuthorInitials(name?: string): string {
  if (!name) return "TB";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "TB";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const article = await getArticleBySlugFromDb(slug);

  if (!article) {
    return {
      title: "Artikel Tidak Ditemukan | Trip Banyuwangi",
      description: "Halaman artikel yang Anda cari tidak tersedia atau telah diarsipkan.",
      robots: { index: false, follow: false },
    };
  }

  const title = article.seoTitle || `${article.title} | Trip Banyuwangi`;
  const description = article.seoDescription || article.excerpt;
  const canonicalUrl =
    article.canonicalUrl || `https://tripbanyuwangi.id/artikel/${article.slug}`;

  return {
    title,
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title,
      description,
      url: `https://tripbanyuwangi.id/artikel/${article.slug}`,
      siteName: "Trip Banyuwangi",
      locale: "id_ID",
      type: "article",
      publishedTime: article.publishedAt || undefined,
      modifiedTime: article.updatedAt || undefined,
      authors: [article.authorName],
      images: [
        {
          url: article.coverImage,
          alt: article.coverImageAlt || article.title,
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [article.coverImage],
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export default async function ArticleDetailPage({ params }: PageProps) {
  await connection();
  const { slug } = await params;

  // 1. Ambil detail artikel publik dari database
  const article = await getArticleBySlugFromDb(slug);

  // Keamanan: Jika artikel null (tidak ada, berstatus DRAFT/ARCHIVED, atau jadwal SCHEDULED belum tiba),
  // Next.js akan langsung mengalihkan ke halaman notFound (404)
  if (!article) {
    notFound();
  }

  // 2. Ambil artikel terkait, prev/next navigasi, dan ekstrak daftar isi secara paralel
  const [relatedArticles, prevNext, tocItems] = await Promise.all([
    getRelatedArticlesFromDb(article.slug, article.category, 3),
    getPrevNextArticles(article.slug, article.publishedAt),
    Promise.resolve(extractHeadingsFromBlocks(article.content)),
  ]);

  const authorInitials = getAuthorInitials(article.authorName);

  // 3. Susun Structured Data (JSON-LD) schema.org
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://tripbanyuwangi.id")
  ).replace(/\/$/, "");

  const articleUrl = `${baseUrl}/artikel/${article.slug}`;

  const breadcrumbJsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        name: "Home",
        item: `${baseUrl}/`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Artikel",
        item: `${baseUrl}/artikel`,
      },
      {
        "@type": "ListItem",
        position: 3,
        name: article.category,
        item: `${baseUrl}/artikel?category=${encodeURIComponent(article.category)}`,
      },
      {
        "@type": "ListItem",
        position: 4,
        name: article.title,
        item: articleUrl,
      },
    ],
  };

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
    headline: article.title,
    description: article.seoDescription || article.excerpt,
    image: [article.coverImage],
    datePublished: article.publishedAt || article.createdAt,
    dateModified: article.updatedAt,
    author: {
      "@type": "Person",
      name: article.authorName,
      ...(article.authorImage ? { image: article.authorImage } : {}),
    },
    publisher: {
      "@type": "Organization",
      name: "Trip Banyuwangi",
      logo: {
        "@type": "ImageObject",
        url: `${baseUrl}/favicon.ico`,
      },
    },
    ...(article.tags && article.tags.length > 0
      ? { keywords: article.tags.join(", ") }
      : {}),
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      {/* Bilah Progres Membaca di bagian atas */}
      <ReadingProgressBar />

      {/* Tracker View Kunjungan (hanya pada kunjungan nyata) */}
      <ArticleViewTracker slug={article.slug} />

      {/* Structured Data JSON-LD untuk Mesin Pencari */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(breadcrumbJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(articleJsonLd).replace(/</g, "\\u003c"),
        }}
      />

      <Navbar />

      {/* ─── 1. HEADER BANNER / HERO DETAIL ARTIKEL ─── */}
      <section className="bg-[#0a1626] py-12 sm:py-16 text-white border-b border-white/10 relative overflow-hidden">
        {/* Subtle glow ambient */}
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-10 w-80 h-80 bg-teal-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          {/* Breadcrumb navigasi */}
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400 mb-4 flex-wrap">
            <Link href="/" className="hover:text-white transition">
              Home
            </Link>
            <span className="text-slate-600">&gt;</span>
            <Link href="/artikel" className="hover:text-white transition">
              Artikel
            </Link>
            <span className="text-slate-600">&gt;</span>
            <Link
              href={`/artikel?category=${encodeURIComponent(article.category)}`}
              className="text-sky-400 hover:text-sky-300 transition truncate max-w-[180px]"
            >
              {article.category}
            </Link>
          </nav>

          {/* Kategori, Estimasi Waktu Baca, & Views */}
          <div className="flex items-center gap-2 mb-3.5 flex-wrap">
            <span className="inline-block text-[11px] font-bold uppercase tracking-wider text-sky-300 bg-sky-500/20 px-3 py-1 rounded-md border border-sky-400/30">
              {article.category}
            </span>
            <span className="text-xs text-slate-400 font-medium">
              • {article.readTime}
            </span>
            {article.views > 0 && (
              <span className="text-xs text-slate-400 font-medium flex items-center gap-1">
                • <span>👁️</span> <span>{article.views} pembaca</span>
              </span>
            )}
            {article.featured && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 bg-amber-500/20 px-2.5 py-1 rounded-md border border-amber-400/30">
                <span>★</span>
                <span>Pilihan Editor</span>
              </span>
            )}
          </div>

          {/* Judul Artikel H1 */}
          <h1 className="text-2xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight leading-tight text-white mb-6">
            {article.title}
          </h1>

          {/* Penulis & Tanggal Publikasi */}
          <div className="flex items-center gap-3.5 text-xs text-slate-300 pt-2 border-t border-white/10">
            {article.authorImage ? (
              <img
                src={article.authorImage}
                alt={article.authorName}
                className="w-10 h-10 rounded-full object-cover border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-sky-500 to-primary-600 text-white font-bold flex items-center justify-center text-xs shrink-0 shadow-sm">
                {authorInitials}
              </div>
            )}
            <div>
              <p className="font-semibold text-white leading-snug">
                {article.authorName}
              </p>
              <p className="text-[11px] text-slate-400">
                {article.authorRole ? `${article.authorRole} • ` : ""}
                {article.date}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ─── 2. MAIN READING CONTAINER ─── */}
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 w-full flex-1">
        {/* Cover Image dari Cloudinary dengan Fallback */}
        <ArticleCoverImage
          src={article.coverImage}
          alt={article.coverImageAlt || article.title}
          priority
        />

        {/* Excerpt / Ringkasan Artikel */}
        {article.excerpt && (
          <div className="my-6 pl-4 sm:pl-5 border-l-4 border-sky-500 py-3 italic bg-sky-50/60 rounded-r-2xl border border-y-sky-100/60 border-r-sky-100/60">
            <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
              {article.excerpt}
            </p>
          </div>
        )}

        {/* Daftar Isi Otomatis (jika ada H2 atau H3) */}
        <ArticleTableOfContents items={tocItems} />

        {/* Konten Artikel Utama (7 Jenis Blok Berurutan) */}
        <ArticleContentRenderer blocks={article.content} />

        {/* Tags Topik Artikel (Interaktif menuju Katalog dengan Filter Tag) */}
        {article.tags && article.tags.length > 0 && (
          <div className="mt-10 pt-6 border-t border-slate-200/80">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block mb-3">
              Topik Terkait:
            </span>
            <div className="flex flex-wrap gap-2">
              {article.tags.map((tag, idx) => (
                <Link
                  key={idx}
                  href={`/artikel?tag=${encodeURIComponent(tag)}`}
                  className="inline-block text-xs font-medium text-slate-700 bg-slate-100 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-300 px-3 py-1 rounded-lg border border-slate-200 transition active:scale-95 cursor-pointer"
                  title={`Lihat artikel bertag #${tag}`}
                >
                  #{tag}
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Fitur Berbagi (Share WhatsApp, Facebook, Salin Tautan) */}
        <ArticleShareButtons title={article.title} slug={article.slug} />

        {/* Navigasi Artikel Sebelumnya dan Berikutnya (D1) */}
        <ArticlePrevNext prev={prevNext.prev} next={prevNext.next} />

        {/* Navigasi Kembali & CTA Paket Wisata */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-200/60">
          <Link
            href="/artikel"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-sky-600 hover:text-sky-700 transition px-4 py-2.5 rounded-xl hover:bg-sky-50 border border-transparent hover:border-sky-200"
          >
            <span>← Kembali ke Katalog Artikel</span>
          </Link>
          <Link
            href="/packages"
            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold transition shadow-sm active:scale-98"
          >
            Jelajahi Paket Wisata Banyuwangi →
          </Link>
        </div>

        {/* ─── 3. ARTIKEL TERKAIT (RELATED ARTICLES) ─── */}
        <ArticleRelated articles={relatedArticles} />
      </main>

      <Footer />
    </div>
  );
}
