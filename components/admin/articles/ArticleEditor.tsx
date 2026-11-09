"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ArticleBlock,
  type ArticleBlockType,
  type ArticleStatusValue,
  PREDEFINED_CATEGORIES,
  calculateReadingTime,
  slugifyArticle,
} from "@/lib/article-cms";
import { ArticleContentRenderer } from "@/components/articles/ArticleContentRenderer";

export interface ArticleEditorInitialData {
  id?: string;
  title?: string;
  slug?: string;
  category?: string;
  excerpt?: string;
  content?: ArticleBlock[];
  coverImage?: string;
  coverImageAlt?: string | null;
  coverImagePublicId?: string | null;
  featured?: boolean;
  status?: ArticleStatusValue;
  tags?: string[];
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  authorName?: string;
  authorRole?: string | null;
  authorImage?: string | null;
  scheduledAt?: string | null;
  publishedAt?: string | null;
  views?: number;
}

interface DraftArticlePayload {
  title?: string;
  slug?: string;
  isManualSlug?: boolean;
  category?: string;
  excerpt?: string;
  coverImage?: string;
  coverImageAlt?: string | null;
  coverImagePublicId?: string | null;
  status?: ArticleStatusValue;
  featured?: boolean;
  tags?: string[];
  authorName?: string;
  authorRole?: string | null;
  authorImage?: string | null;
  scheduledAtInput?: string;
  seoTitle?: string | null;
  seoDescription?: string | null;
  canonicalUrl?: string | null;
  blocks?: ArticleBlock[];
}

interface ArticleEditorProps {
  initialData?: ArticleEditorInitialData;
  isEditMode?: boolean;
}

export function ArticleEditor({ initialData, isEditMode = false }: ArticleEditorProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  // Local Storage Key untuk Auto-Save
  const storageKey = `tb_draft_article_${initialData?.id || "new"}`;
  const [draftAvailable, setDraftAvailable] = useState<{
    timestamp: number;
    savedAtText: string;
    data: DraftArticlePayload;
  } | null>(null);
  const [lastAutoSavedTime, setLastAutoSavedTime] = useState<string | null>(null);

  // Mode Tab: Form Editor vs Live Preview
  const [activeTab, setActiveTab] = useState<"edit" | "preview">("edit");

  // Form Fields
  const [title, setTitle] = useState(initialData?.title || "");
  const [slug, setSlug] = useState(initialData?.slug || "");
  const [isManualSlug, setIsManualSlug] = useState(Boolean(initialData?.slug));
  const [category, setCategory] = useState(initialData?.category || PREDEFINED_CATEGORIES[0] || "Destinasi Wisata");
  const [excerpt, setExcerpt] = useState(initialData?.excerpt || "");
  const [coverImage, setCoverImage] = useState(initialData?.coverImage || "");
  const [coverImageAlt, setCoverImageAlt] = useState(initialData?.coverImageAlt || "");
  const [coverImagePublicId, setCoverImagePublicId] = useState(initialData?.coverImagePublicId || "");
  const [status, setStatus] = useState<ArticleStatusValue>(initialData?.status || "DRAFT");
  const [featured, setFeatured] = useState<boolean>(Boolean(initialData?.featured));
  const [tags, setTags] = useState<string[]>(initialData?.tags && initialData.tags.length > 0 ? initialData.tags : ["wisata", "banyuwangi"]);
  const [tagInput, setTagInput] = useState("");

  // Penulis
  const [authorName, setAuthorName] = useState(initialData?.authorName || "Tim Trip Banyuwangi");
  const [authorRole, setAuthorRole] = useState(initialData?.authorRole || "Editorial & Travel Specialist");
  const [authorImage, setAuthorImage] = useState(initialData?.authorImage || "");

  // Jadwal
  const [scheduledAtInput, setScheduledAtInput] = useState(() => {
    if (initialData?.scheduledAt) {
      try {
        const d = new Date(initialData.scheduledAt);
        // Format to YYYY-MM-DDTHH:mm
        const tzOffset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - tzOffset).toISOString().slice(0, 16);
      } catch {
        return "";
      }
    }
    return "";
  });

  // SEO
  const [seoTitle, setSeoTitle] = useState(initialData?.seoTitle || "");
  const [seoDescription, setSeoDescription] = useState(initialData?.seoDescription || "");
  const [canonicalUrl, setCanonicalUrl] = useState(initialData?.canonicalUrl || "");

  // Content Blocks
  const [blocks, setBlocks] = useState<ArticleBlock[]>(() => {
    if (initialData?.content && Array.isArray(initialData.content) && initialData.content.length > 0) {
      return initialData.content;
    }
    return [
      {
        id: `block-${Date.now()}-1`,
        type: "paragraph",
        text: "",
      },
    ];
  });

  // UI States
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingCover, setIsUploadingCover] = useState(false);
  const [uploadingBlockId, setUploadingBlockId] = useState<string | null>(null);
  const [isImportingDocx, setIsImportingDocx] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const docxInputRef = useRef<HTMLInputElement>(null);

  // Auto-generate slug dari judul jika tidak diubah manual
  const handleTitleChange = (val: string) => {
    setTitle(val);
    if (!isManualSlug) {
      setSlug(slugifyArticle(val));
    }
  };

  // Notifikasi Toast
  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Estimasi waktu baca
  const readingTime = calculateReadingTime(blocks);

  // ─── Auto-Save Draft Lokal (localStorage) ──────────────────────────────────
  useEffect(() => {
    let ignore = false;
    const checkDraft = () => {
      try {
        const raw = localStorage.getItem(storageKey);
        if (!raw || ignore) return;
        const parsed = JSON.parse(raw);
        if (parsed && parsed.data && !ignore) {
          // Cek apakah data tersimpan berbeda secara signifikan dari initialData
          const isDiff =
            (parsed.data.title && parsed.data.title !== (initialData?.title || "")) ||
            (parsed.data.excerpt && parsed.data.excerpt !== (initialData?.excerpt || "")) ||
            (Array.isArray(parsed.data.blocks) && parsed.data.blocks.length > 1);

          if (isDiff) {
            setDraftAvailable({
              timestamp: parsed.timestamp || Date.now(),
              savedAtText: parsed.savedAtText || new Date(parsed.timestamp).toLocaleTimeString("id-ID"),
              data: parsed.data,
            });
          }
        }
      } catch {
        // Abaikan jika localStorage diblokir
      }
    };

    const animId = requestAnimationFrame(checkDraft);
    return () => {
      ignore = true;
      cancelAnimationFrame(animId);
    };
  }, [storageKey, initialData]);

  // Debounce auto-save ke localStorage setiap ada perubahan form
  useEffect(() => {
    const timer = setTimeout(() => {
      const hasMeaningfulContent = Boolean(
        title.trim() ||
        excerpt.trim() ||
        blocks.some((b) => ("text" in b && b.text?.trim()) || ("src" in b && b.src?.trim()))
      );

      if (!hasMeaningfulContent) return;

      try {
        const payload = {
          timestamp: Date.now(),
          savedAtText: new Date().toLocaleTimeString("id-ID"),
          data: {
            title,
            slug,
            isManualSlug,
            category,
            excerpt,
            coverImage,
            coverImageAlt,
            coverImagePublicId,
            status,
            featured,
            tags,
            authorName,
            authorRole,
            authorImage,
            scheduledAtInput,
            seoTitle,
            seoDescription,
            canonicalUrl,
            blocks,
          },
        };
        localStorage.setItem(storageKey, JSON.stringify(payload));
        setLastAutoSavedTime(payload.savedAtText);
      } catch {
        // Abaikan jika penyimpanan penuh
      }
    }, 2000);

    return () => clearTimeout(timer);
  }, [
    title,
    slug,
    isManualSlug,
    category,
    excerpt,
    coverImage,
    coverImageAlt,
    coverImagePublicId,
    status,
    featured,
    tags,
    authorName,
    authorRole,
    authorImage,
    scheduledAtInput,
    seoTitle,
    seoDescription,
    canonicalUrl,
    blocks,
    storageKey,
  ]);

  const handleRestoreDraft = () => {
    if (!draftAvailable) return;
    const d = draftAvailable.data;
    if (d.title !== undefined) setTitle(d.title);
    if (d.slug !== undefined) setSlug(d.slug);
    if (d.isManualSlug !== undefined) setIsManualSlug(Boolean(d.isManualSlug));
    if (d.category !== undefined) setCategory(d.category);
    if (d.excerpt !== undefined) setExcerpt(d.excerpt);
    if (d.coverImage !== undefined) setCoverImage(d.coverImage);
    if (d.coverImageAlt !== undefined) setCoverImageAlt(d.coverImageAlt || "");
    if (d.coverImagePublicId !== undefined) setCoverImagePublicId(d.coverImagePublicId || "");
    if (d.status !== undefined) setStatus(d.status);
    if (d.featured !== undefined) setFeatured(Boolean(d.featured));
    if (d.tags && Array.isArray(d.tags)) setTags(d.tags);
    if (d.authorName !== undefined) setAuthorName(d.authorName);
    if (d.authorRole !== undefined) setAuthorRole(d.authorRole || "");
    if (d.authorImage !== undefined) setAuthorImage(d.authorImage || "");
    if (d.scheduledAtInput !== undefined) setScheduledAtInput(d.scheduledAtInput);
    if (d.seoTitle !== undefined) setSeoTitle(d.seoTitle || "");
    if (d.seoDescription !== undefined) setSeoDescription(d.seoDescription || "");
    if (d.canonicalUrl !== undefined) setCanonicalUrl(d.canonicalUrl || "");
    if (d.blocks && Array.isArray(d.blocks)) setBlocks(d.blocks);

    setDraftAvailable(null);
    showToast("Draf otomatis berhasil dipulihkan!");
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(storageKey);
    } catch {}
    setDraftAvailable(null);
    showToast("Draf otomatis diabaikan dan dibersihkan.");
  };

  // ─── Manajemen Tags ──────────────────────────────────────────────────────────
  const handleAddTag = () => {
    const trimmed = tagInput.trim().toLowerCase();
    if (trimmed && !tags.includes(trimmed)) {
      setTags([...tags, trimmed]);
      setTagInput("");
    }
  };

  const handleRemoveTag = (tagToRemove: string) => {
    setTags(tags.filter((t) => t !== tagToRemove));
  };

  // ─── Upload Gambar Cover ─────────────────────────────────────────────────────
  const handleCoverFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 8 * 1024 * 1024) {
      setErrorBanner("Ukuran file gambar cover melebihi batas maksimum 8MB.");
      return;
    }

    setIsUploadingCover(true);
    setErrorBanner(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/articles/upload", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengunggah cover ke Cloudinary.");
      }

      setCoverImage(json.data.url);
      setCoverImagePublicId(json.data.publicId);
      if (!coverImageAlt && title) {
        setCoverImageAlt(title);
      }
      showToast("Cover artikel berhasil diunggah ke Cloudinary!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengunggah gambar cover.";
      setErrorBanner(msg);
    } finally {
      setIsUploadingCover(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ─── Upload Gambar Inline Blok ───────────────────────────────────────────────
  const handleInlineImageUpload = async (blockId: string, file: File) => {
    if (file.size > 8 * 1024 * 1024) {
      setErrorBanner("Ukuran file gambar inline melebihi batas maksimum 8MB.");
      return;
    }

    setUploadingBlockId(blockId);
    setErrorBanner(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/articles/upload", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengunggah gambar ke Cloudinary.");
      }

      setBlocks((prev) =>
        prev.map((b) =>
          b.id === blockId && b.type === "image"
            ? {
                ...b,
                src: json.data.url,
                publicId: json.data.publicId,
                imageSource: "upload",
              }
            : b
        )
      );

      showToast("Gambar konten berhasil diunggah ke Cloudinary!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengunggah gambar konten.";
      setErrorBanner(msg);
    } finally {
      setUploadingBlockId(null);
    }
  };

  // ─── Import Naskah Word (.docx) ─────────────────────────────────────────────
  const handleDocxImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith(".docx")) {
      setErrorBanner("Format file tidak didukung. Harap pilih dokumen Word dengan ekstensi .docx");
      return;
    }

    setIsImportingDocx(true);
    setErrorBanner(null);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/admin/articles/import", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengurai dokumen Word .docx");
      }

      const imported = json.data;
      if (imported.title) handleTitleChange(imported.title);
      if (imported.category) setCategory(imported.category);
      if (imported.excerpt) setExcerpt(imported.excerpt);
      if (imported.coverImageUrl) setCoverImage(imported.coverImageUrl);
      if (imported.authorName) setAuthorName(imported.authorName);
      if (imported.authorRole) setAuthorRole(imported.authorRole);
      if (imported.tags && Array.isArray(imported.tags) && imported.tags.length > 0) {
        setTags(imported.tags);
      }
      if (imported.content && Array.isArray(imported.content) && imported.content.length > 0) {
        setBlocks(imported.content);
      }

      showToast("Naskah Word berhasil diimpor ke editor!");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Gagal mengimpor file Word.";
      setErrorBanner(msg);
    } finally {
      setIsImportingDocx(false);
      if (docxInputRef.current) docxInputRef.current.value = "";
    }
  };

  // ─── Manajemen Blok Konten ───────────────────────────────────────────────────
  const addBlock = (type: ArticleBlockType) => {
    const id = `block-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    let newBlock: ArticleBlock;

    switch (type) {
      case "heading":
        newBlock = { id, type: "heading", level: 2, text: "" };
        break;
      case "image":
        newBlock = { id, type: "image", src: "", alt: "", caption: "", imageSource: "url" };
        break;
      case "quote":
        newBlock = { id, type: "quote", text: "", citation: "" };
        break;
      case "list":
        newBlock = { id, type: "list", listType: "unordered", items: [""] };
        break;
      case "callout":
        newBlock = { id, type: "callout", calloutType: "tip", title: "Tips Perjalanan", text: "" };
        break;
      case "divider":
        newBlock = { id, type: "divider" };
        break;
      case "paragraph":
      default:
        newBlock = { id, type: "paragraph", text: "", align: "left" };
        break;
    }

    setBlocks([...blocks, newBlock]);
  };

  const updateBlock = (id: string, patch: Partial<ArticleBlock>) => {
    setBlocks((prev) => prev.map((b) => (b.id === id ? ({ ...b, ...patch } as ArticleBlock) : b)));
  };

  const removeBlock = (id: string) => {
    if (blocks.length <= 1) {
      setErrorBanner("Artikel harus memiliki minimal 1 blok konten.");
      return;
    }
    setBlocks(blocks.filter((b) => b.id !== id));
  };

  const moveBlock = (index: number, direction: "up" | "down") => {
    const targetIndex = direction === "up" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= blocks.length) return;

    const updated = [...blocks];
    const [moved] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, moved);
    setBlocks(updated);
  };

  // ─── Submit Form (Save / Update) ─────────────────────────────────────────────
  const handleSubmit = async (overrideStatus?: ArticleStatusValue) => {
    setErrorBanner(null);

    const finalStatus = overrideStatus || status;

    if (!title.trim()) {
      setErrorBanner("Judul artikel wajib diisi.");
      return;
    }

    if (!slug.trim()) {
      setErrorBanner("Slug artikel wajib diisi.");
      return;
    }

    if (!excerpt.trim()) {
      setErrorBanner("Ringkasan artikel wajib diisi (minimal 20 karakter).");
      return;
    }

    if (!coverImage.trim()) {
      setErrorBanner("Gambar cover artikel wajib diunggah atau diisi URL-nya.");
      return;
    }

    if (finalStatus === "SCHEDULED" && !scheduledAtInput) {
      setErrorBanner("Jadwal publikasi wajib diisi untuk artikel dengan status Terjadwal (SCHEDULED).");
      return;
    }

    // Bersihkan blok kosong
    const cleanedBlocks = blocks.filter((b) => {
      if (b.type === "paragraph" || b.type === "quote") return Boolean(b.text.trim());
      if (b.type === "heading") return Boolean(b.text.trim());
      if (b.type === "image") return Boolean(b.src.trim());
      if (b.type === "list") return b.items.some((item) => item.trim());
      if (b.type === "callout") return Boolean(b.text.trim());
      if (b.type === "divider") return true;
      return true;
    });

    if (cleanedBlocks.length === 0) {
      setErrorBanner("Konten artikel tidak boleh kosong.");
      return;
    }

    setIsSubmitting(true);

    try {
      const payload = {
        title: title.trim(),
        slug: slug.trim(),
        category,
        excerpt: excerpt.trim(),
        coverImage: coverImage.trim(),
        coverImageAlt: coverImageAlt.trim() || title.trim(),
        coverImagePublicId: coverImagePublicId.trim() || null,
        status: finalStatus,
        featured,
        tags,
        authorName: authorName.trim(),
        authorRole: authorRole?.trim() || null,
        authorImage: authorImage.trim() || null,
        content: cleanedBlocks,
        readingTimeMinutes: readingTime.minutes,
        seoTitle: seoTitle.trim() || null,
        seoDescription: seoDescription.trim() || null,
        canonicalUrl: canonicalUrl.trim() || null,
        scheduledAt: finalStatus === "SCHEDULED" && scheduledAtInput ? new Date(scheduledAtInput).toISOString() : null,
        publishedAt: finalStatus === "PUBLISHED" ? new Date().toISOString() : null,
      };

      const url = isEditMode && initialData?.id ? `/api/admin/articles/${initialData.id}` : "/api/admin/articles";
      const method = isEditMode ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        throw new Error(json.error || (json.details ? JSON.stringify(json.details) : "Gagal menyimpan artikel."));
      }

      showToast(isEditMode ? "Artikel berhasil diperbarui!" : "Artikel berhasil diterbitkan!");

      try {
        localStorage.removeItem(storageKey);
      } catch {}
      setDraftAvailable(null);

      startTransition(() => {
        router.push("/admin/articles");
        router.refresh();
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan artikel.";
      setErrorBanner(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 bg-slate-900 text-white px-4 py-3 rounded-2xl shadow-xl border border-white/10 text-xs font-semibold flex items-center gap-2 animate-in fade-in duration-200">
          <span className="text-emerald-400 font-bold">✓</span>
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Error Banner */}
      {errorBanner && (
        <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-center justify-between animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <span>⚠</span>
            <span>{errorBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            className="hover:opacity-70 cursor-pointer text-sm"
          >
            ✕
          </button>
        </div>
      )}

      {/* Auto-Save Draft Recovery Banner */}
      {draftAvailable && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs animate-in slide-in-from-top-2 duration-200">
          <div className="flex items-center gap-3">
            <span className="text-xl">💾</span>
            <div>
              <p className="font-bold text-amber-950">Draf Otomatis Tersimpan Ditemukan!</p>
              <p className="text-amber-800 text-[11px] mt-0.5">
                Tersimpan di perangkat lokal pada pukul {draftAvailable.savedAtText}. Pulihkan perubahan yang belum sempat disimpan ke server?
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="px-3.5 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs shadow-xs transition cursor-pointer inline-flex items-center gap-1.5"
            >
              <span>↺</span>
              <span>Pulihkan Draf</span>
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="px-3 py-1.5 rounded-xl border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 font-semibold text-xs transition cursor-pointer"
            >
              Abaikan
            </button>
          </div>
        </div>
      )}

      {/* Top Bar Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/articles"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 transition cursor-pointer"
          >
            Kembali ke Daftar
          </Link>
          <div className="h-4 w-px bg-slate-300" />
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab("edit")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "edit"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              ✍️ Editor Form
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("preview")}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === "preview"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              👁️ Pratinjau ({readingTime.readTime})
            </button>
          </div>
          {lastAutoSavedTime && (
            <span className="hidden xl:inline-block text-[11px] text-emerald-600 font-medium bg-emerald-50 px-2 py-1 rounded-md border border-emerald-100">
              ✓ Auto-save {lastAutoSavedTime}
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Tombol Import Word DOCX */}
          <input
            type="file"
            ref={docxInputRef}
            onChange={handleDocxImport}
            accept=".docx"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => docxInputRef.current?.click()}
            disabled={isImportingDocx || isSubmitting}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-sky-200 bg-sky-50 text-sky-800 text-xs font-semibold hover:bg-sky-100 transition cursor-pointer disabled:opacity-50"
            title="Import teks, judul, dan blok dari naskah Microsoft Word .docx"
          >
            {isImportingDocx ? "Mengurai DOCX..." : "📄 Import Word (.docx)"}
          </button>

          {/* Simpan Draft */}
          <button
            type="button"
            onClick={() => handleSubmit("DRAFT")}
            disabled={isSubmitting}
            className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer disabled:opacity-50"
          >
            Simpan Draft
          </button>

          {/* Terbitkan / Update Utama */}
          <button
            type="button"
            onClick={() => handleSubmit()}
            disabled={isSubmitting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs shadow-emerald-600/20 transition cursor-pointer disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>Menyimpan...</span>
              </>
            ) : isEditMode ? (
              "Perbarui Artikel"
            ) : status === "PUBLISHED" ? (
              "Terbitkan Sekarang"
            ) : status === "SCHEDULED" ? (
              "Jadwalkan Artikel"
            ) : (
              "Simpan Artikel"
            )}
          </button>
        </div>
      </div>

      {/* ─── TAB 1: FORM EDITOR ────────────────────────────────────────────────── */}
      {activeTab === "edit" ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* KOLOM KIRI (2/3): KONTEN UTAMA */}
          <div className="lg:col-span-2 space-y-6">
            {/* Kartu Judul, Slug & Excerpt */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Judul Artikel <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Misal: Eksplorasi Pesona Blue Fire Kawah Ijen Banyuwangi"
                  className="w-full px-4 py-3 rounded-xl border border-slate-200 text-base sm:text-lg font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                />
              </div>

              {/* Slug URL */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Slug URL <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setIsManualSlug(!isManualSlug);
                      if (isManualSlug) setSlug(slugifyArticle(title));
                    }}
                    className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
                  >
                    {isManualSlug ? "Kunci Otomatis" : "Edit Manual"}
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-xs">
                  <span className="text-slate-400 select-none mr-1">/artikel/</span>
                  <input
                    type="text"
                    value={slug}
                    onChange={(e) => {
                      setIsManualSlug(true);
                      setSlug(slugifyArticle(e.target.value));
                    }}
                    placeholder="eksplorasi-pesona-blue-fire"
                    className="flex-1 bg-transparent font-mono text-slate-800 focus:outline-none"
                  />
                </div>
              </div>

              {/* Ringkasan / Excerpt */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                    Ringkasan Artikel (Excerpt) <span className="text-red-500">*</span>
                  </label>
                  <span className={`text-[11px] ${excerpt.length < 20 ? "text-amber-600 font-semibold" : "text-slate-400"}`}>
                    {excerpt.length}/500 karakter
                  </span>
                </div>
                <textarea
                  rows={3}
                  value={excerpt}
                  onChange={(e) => setExcerpt(e.target.value)}
                  placeholder="Tulis ringkasan menarik 1-2 kalimat untuk preview di beranda dan hasil pencarian Google..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                />
              </div>
            </div>

            {/* ─── KONTEN BLOK EDITOR ────────────────────────────────────────── */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div>
                  <h3 className="font-extrabold text-sm sm:text-base text-slate-900 tracking-tight">
                    Blok Konten Artikel ({blocks.length} blok)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Susun konten modular artikel menggunakan paragraf, subjudul, gambar, kutipan, list, dan callout.
                  </p>
                </div>
              </div>

              {/* Daftar Blok */}
              <div className="space-y-4">
                {blocks.map((block, index) => (
                  <div
                    key={block.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 hover:border-slate-300 transition space-y-3"
                  >
                    {/* Header Blok: Type, Move, Delete */}
                    <div className="flex items-center justify-between text-xs pb-2 border-b border-slate-200/60">
                      <div className="flex items-center gap-2">
                        <span className="font-bold uppercase tracking-wider text-[10px] px-2 py-0.5 rounded bg-slate-200/80 text-slate-700">
                          #{index + 1} {block.type}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveBlock(index, "up")}
                          disabled={index === 0}
                          className="p-1 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                          title="Geser ke atas"
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(index, "down")}
                          disabled={index === blocks.length - 1}
                          className="p-1 rounded hover:bg-slate-200 text-slate-500 disabled:opacity-30 cursor-pointer"
                          title="Geser ke bawah"
                        >
                          ↓
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlock(block.id)}
                          className="p-1 rounded hover:bg-red-100 text-red-600 cursor-pointer ml-1"
                          title="Hapus blok"
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Form Isi Blok berdasarkan Tipe */}
                    {block.type === "paragraph" && (
                      <div className="space-y-2">
                        <textarea
                          rows={4}
                          value={block.text}
                          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                          placeholder="Tulis paragraf teks di sini... (Dukung markdown: **tebal**, *miring*, `kode`, [link](url))"
                          className="w-full p-3 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                        />
                        <div className="flex items-center gap-3 text-xs text-slate-500">
                          <span>Perataan Teks:</span>
                          {(["left", "center", "justify", "right"] as const).map((align) => (
                            <button
                              key={align}
                              type="button"
                              onClick={() => updateBlock(block.id, { align })}
                              className={`px-2 py-0.5 rounded text-[11px] capitalize cursor-pointer ${
                                (block.align || "left") === align
                                  ? "bg-emerald-600 text-white font-semibold"
                                  : "bg-slate-200/60 text-slate-600 hover:bg-slate-200"
                              }`}
                            >
                              {align}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {block.type === "heading" && (
                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                        <div className="sm:col-span-1">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Level Heading
                          </label>
                          <select
                            value={block.level || 2}
                            onChange={(e) => updateBlock(block.id, { level: parseInt(e.target.value) as 2 | 3 | 4 })}
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          >
                            <option value={2}>Heading H2 (Bab)</option>
                            <option value={3}>Heading H3 (Subbab)</option>
                            <option value={4}>Heading H4 (Poin)</option>
                          </select>
                        </div>
                        <div className="sm:col-span-3">
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Teks Subjudul
                          </label>
                          <input
                            type="text"
                            value={block.text}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            placeholder="Contoh: Rute dan Jalur Pendakian"
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === "image" && (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="flex-1">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              URL Gambar
                            </label>
                            <input
                              type="text"
                              value={block.src}
                              onChange={(e) => updateBlock(block.id, { src: e.target.value, imageSource: "url" })}
                              placeholder="https://images.unsplash.com/... atau upload di samping"
                              className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                            />
                          </div>
                          <div className="sm:w-48 shrink-0">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Upload Cloudinary
                            </label>
                            <label className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold cursor-pointer transition">
                              <span>{uploadingBlockId === block.id ? "Mengunggah..." : "📷 Pilih File"}</span>
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                className="hidden"
                                disabled={uploadingBlockId === block.id}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) handleInlineImageUpload(block.id, file);
                                }}
                              />
                            </label>
                          </div>
                        </div>

                        {/* Thumbnail Preview */}
                        {block.src && (
                          <div className="relative aspect-video max-w-xs rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                            <img src={block.src} alt={block.alt || "Preview"} className="w-full h-full object-cover" />
                          </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Caption Gambar (Opsional)
                            </label>
                            <input
                              type="text"
                              value={block.caption || ""}
                              onChange={(e) => updateBlock(block.id, { caption: e.target.value })}
                              placeholder="Keterangan gambar..."
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Alt Teks (Aksesibilitas / SEO)
                            </label>
                            <input
                              type="text"
                              value={block.alt || ""}
                              onChange={(e) => updateBlock(block.id, { alt: e.target.value })}
                              placeholder="Deskripsi gambar..."
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {block.type === "quote" && (
                      <div className="space-y-3">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Kutipan Teks
                          </label>
                          <textarea
                            rows={2}
                            value={block.text}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            placeholder="Kutipan penting atau testimoni perjalanan..."
                            className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs sm:text-sm italic text-slate-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Sitasi / Sumber Kutipan (Opsional)
                          </label>
                          <input
                            type="text"
                            value={block.citation || ""}
                            onChange={(e) => updateBlock(block.id, { citation: e.target.value })}
                            placeholder="Contoh: Pemandu Lokal Kawah Ijen"
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === "list" && (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-semibold text-slate-600">Tipe List:</span>
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { listType: "unordered" })}
                              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                                block.listType !== "ordered"
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-200/70 text-slate-700"
                              }`}
                            >
                              Bullet (Simbol)
                            </button>
                            <button
                              type="button"
                              onClick={() => updateBlock(block.id, { listType: "ordered" })}
                              className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                                block.listType === "ordered"
                                  ? "bg-emerald-600 text-white"
                                  : "bg-slate-200/70 text-slate-700"
                              }`}
                            >
                              Numbered (Angka)
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateBlock(block.id, { items: [...(block.items || []), ""] })}
                            className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                          >
                            + Tambah Item
                          </button>
                        </div>

                        <div className="space-y-2">
                          {(block.items || []).map((item, itemIdx) => (
                            <div key={itemIdx} className="flex items-center gap-2">
                              <span className="text-xs font-bold text-slate-400 w-5 text-right">
                                {block.listType === "ordered" ? `${itemIdx + 1}.` : "•"}
                              </span>
                              <input
                                type="text"
                                value={item}
                                onChange={(e) => {
                                  const updatedItems = [...block.items];
                                  updatedItems[itemIdx] = e.target.value;
                                  updateBlock(block.id, { items: updatedItems });
                                }}
                                placeholder={`Item list ke-${itemIdx + 1}...`}
                                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (block.items.length <= 1) return;
                                  const updatedItems = block.items.filter((_, i) => i !== itemIdx);
                                  updateBlock(block.id, { items: updatedItems });
                                }}
                                className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                                title="Hapus item"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {block.type === "callout" && (
                      <div className="space-y-3">
                        <div className="flex flex-col sm:flex-row gap-3">
                          <div className="sm:w-48">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Tipe Callout
                            </label>
                            <select
                              value={block.calloutType || "tip"}
                              onChange={(e) =>
                                updateBlock(block.id, {
                                  calloutType: e.target.value as "info" | "warning" | "tip" | "danger",
                                })
                              }
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-800"
                            >
                              <option value="tip">💡 Tips</option>
                              <option value="info">ℹ️ Informasi</option>
                              <option value="warning">⚠️ Peringatan</option>
                              <option value="danger">🚨 Larangan</option>
                            </select>
                          </div>
                          <div className="flex-1">
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              Judul Callout (Opsional)
                            </label>
                            <input
                              type="text"
                              value={block.title || ""}
                              onChange={(e) => updateBlock(block.id, { title: e.target.value })}
                              placeholder="Misal: Waktu Keberangkatan Ideal"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-800"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                            Pesan / Catatan
                          </label>
                          <textarea
                            rows={2}
                            value={block.text}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            placeholder="Tulis instruksi khusus atau tips penting bagi wisatawan..."
                            className="w-full p-2.5 rounded-lg border border-slate-200 bg-white text-xs text-slate-800"
                          />
                        </div>
                      </div>
                    )}

                    {block.type === "divider" && (
                      <div className="py-2 text-center text-xs text-slate-400 font-mono">
                        ─── Garis Pembatas Bab Artikel (Divider) ───
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Bilah Tombol Tambah Blok */}
              <div className="pt-4 border-t border-slate-100">
                <span className="block text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                  + Tambahkan Blok Konten Baru:
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => addBlock("paragraph")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Paragraf
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("heading")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Subjudul (Heading)
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("image")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Gambar
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("quote")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Kutipan (Quote)
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("list")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Daftar List
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("callout")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Callout Tips
                  </button>
                  <button
                    type="button"
                    onClick={() => addBlock("divider")}
                    className="px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold shadow-xs transition cursor-pointer"
                  >
                    + Pembatas (Divider)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* KOLOM KANAN (1/3): PENGATURAN & METADATA */}
          <div className="space-y-6">
            {/* 1. Pengaturan Status & Publikasi */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 pb-2 border-b border-slate-100 flex items-center justify-between">
                <span>Pengaturan Publikasi</span>
                {isEditMode && (
                  <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                    👁️ {initialData?.views ?? 0} views
                  </span>
                )}
              </h3>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Status Artikel
                </label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ArticleStatusValue)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  <option value="DRAFT">Draft (Disimpan Sementara)</option>
                  <option value="PUBLISHED">Terbitkan (Tayang Publik)</option>
                  <option value="SCHEDULED">Jadwalkan (Terbit Otomatis)</option>
                  <option value="ARCHIVED">Arsip (Nonaktifkan)</option>
                </select>
              </div>

              {/* Input Tanggal Jika Terjadwal */}
              {status === "SCHEDULED" && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5 animate-in fade-in duration-150">
                  <label className="block text-xs font-bold text-amber-900">
                    Jadwal Terbit (WIB) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={scheduledAtInput}
                    onChange={(e) => setScheduledAtInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-amber-300 bg-white text-xs font-semibold text-slate-800"
                  />
                  <p className="text-[11px] text-amber-700 leading-snug">
                    Artikel akan otomatis tayang saat waktu di atas tiba.
                  </p>
                </div>
              )}

              {/* Toggle Featured */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <span className="block text-xs font-bold text-slate-800">Artikel Unggulan</span>
                  <span className="block text-[11px] text-slate-500">Tampilkan di barisan teratas homepage</span>
                </div>
                <input
                  type="checkbox"
                  checked={featured}
                  onChange={(e) => setFeatured(e.target.checked)}
                  className="w-4 h-4 text-emerald-600 rounded border-slate-300 focus:ring-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            {/* 2. Cover Image */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 pb-2 border-b border-slate-100">
                Gambar Cover <span className="text-red-500">*</span>
              </h3>

              {coverImage ? (
                <div className="space-y-3">
                  <div className="relative aspect-video rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <img src={coverImage} alt={coverImageAlt || "Cover"} className="w-full h-full object-cover" />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCoverImage("");
                      setCoverImagePublicId("");
                    }}
                    className="w-full py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 text-xs font-semibold hover:bg-red-100 transition cursor-pointer"
                  >
                    Ganti / Hapus Gambar Cover
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handleCoverFileUpload}
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isUploadingCover}
                    className="w-full p-6 border-2 border-dashed border-slate-200 hover:border-emerald-500 rounded-xl bg-slate-50 text-center transition cursor-pointer"
                  >
                    <span className="block text-2xl mb-1">🖼️</span>
                    <span className="block text-xs font-bold text-slate-700">
                      {isUploadingCover ? "Mengunggah ke Cloudinary..." : "Klik untuk Unggah Cover"}
                    </span>
                    <span className="block text-[11px] text-slate-400 mt-1">
                      Maksimal 8 MB (JPG, PNG, WebP)
                    </span>
                  </button>

                  <div className="text-center text-[11px] text-slate-400 font-semibold">— ATAU MASUKKAN URL —</div>
                  <input
                    type="text"
                    value={coverImage}
                    onChange={(e) => setCoverImage(e.target.value)}
                    placeholder="https://images.unsplash.com/..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Alt Teks Cover (SEO)
                </label>
                <input
                  type="text"
                  value={coverImageAlt}
                  onChange={(e) => setCoverImageAlt(e.target.value)}
                  placeholder="Deskripsi cover untuk pembaca layar..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                />
              </div>
            </div>

            {/* 3. Kategori & Tags */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 pb-2 border-b border-slate-100">
                Kategori & Tag
              </h3>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Kategori
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                >
                  {PREDEFINED_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                  Tags Artikel
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Ketik tag lalu tekan Enter..."
                    className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200/80 text-[11px] font-semibold text-emerald-800"
                    >
                      #{tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="hover:text-red-600 cursor-pointer ml-0.5"
                      >
                        ✕
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* 4. Penulis (Author) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 pb-2 border-b border-slate-100">
                Informasi Penulis
              </h3>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Nama Penulis
                </label>
                <input
                  type="text"
                  value={authorName}
                  onChange={(e) => setAuthorName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Peran / Jabatan Penulis
                </label>
                <input
                  type="text"
                  value={authorRole}
                  onChange={(e) => setAuthorRole(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                />
              </div>
            </div>

            {/* 5. Optimasi SEO */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
              <h3 className="font-extrabold text-sm text-slate-900 pb-2 border-b border-slate-100">
                Pengaturan SEO
              </h3>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  SEO Title (Opsional)
                </label>
                <input
                  type="text"
                  value={seoTitle}
                  onChange={(e) => setSeoTitle(e.target.value)}
                  placeholder={title || "Judul di mesin pencari..."}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  SEO Description (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={seoDescription}
                  onChange={(e) => setSeoDescription(e.target.value)}
                  placeholder={excerpt || "Deskripsi di mesin pencari..."}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs text-slate-800"
                />
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* ─── TAB 2: LIVE PREVIEW ─────────────────────────────────────────────── */
        <div className="bg-white rounded-2xl border border-slate-200 p-6 md:p-10 shadow-sm max-w-4xl mx-auto space-y-8">
          {/* Header Preview */}
          <div className="space-y-4 border-b border-slate-100 pb-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                {category}
              </span>
              <span className="text-xs text-slate-400">•</span>
              <span className="text-xs font-semibold text-slate-500">
                {readingTime.readTime}
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {title || "Judul Artikel Anda"}
            </h1>

            <p className="text-sm sm:text-base text-slate-600 leading-relaxed italic">
              {excerpt || "Ringkasan naskah artikel akan muncul di sini..."}
            </p>

            {/* Author Bar */}
            <div className="flex items-center gap-3 pt-3">
              <div className="w-10 h-10 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                {authorName.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-xs sm:text-sm font-bold text-slate-900">{authorName}</p>
                <p className="text-[11px] text-slate-500">{authorRole}</p>
              </div>
            </div>
          </div>

          {/* Cover Image Preview */}
          {coverImage && (
            <div className="aspect-video w-full rounded-2xl overflow-hidden shadow-sm border border-slate-200 bg-slate-100">
              <img src={coverImage} alt={coverImageAlt || title} className="w-full h-full object-cover" />
            </div>
          )}

          {/* Render Seluruh Blok Konten */}
          <div className="pt-2">
            <ArticleContentRenderer blocks={blocks} preview={true} />
          </div>

          {/* Tags Preview */}
          {tags.length > 0 && (
            <div className="pt-6 border-t border-slate-100 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  #{tag}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

