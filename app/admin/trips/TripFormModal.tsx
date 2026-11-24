"use client";

import { useState } from "react";
import dynamic from "next/dynamic";

const MeetingPointPickerMap = dynamic(
  () => import("@/components/maps/MeetingPointPickerMap"),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[360px] rounded-2xl bg-slate-100 border border-slate-200 flex flex-col items-center justify-center gap-3 text-slate-400 animate-pulse">
        <div className="w-10 h-10 rounded-full bg-slate-200 flex items-center justify-center text-xl">
          🗺️
        </div>
        <p className="text-xs font-semibold text-slate-500">
          Memuat peta interaktif titik kumpul Banyuwangi...
        </p>
      </div>
    ),
  }
);

export interface TripFormData {
  id?: string;
  title: string;
  slug: string;
  tagline: string;
  description: string;
  category: string;
  durationDays: number;
  durationNights: number;
  durationLabel: string;
  meetingPointName: string;
  meetingPointAddress: string;
  meetingPointLat?: number | null;
  meetingPointLng?: number | null;
  includes: string[];
  excludes: string[];
  highlights: string[];
  termsAndConditions: string;
  cancellationPolicy: string;
  depositType?: "PERCENTAGE" | "FIXED";
  depositValue?: number;
  coverImage: string;
  status: "DRAFT" | "PUBLISHED";
  isFeatured: boolean;
  sortOrder: number;
  seoTitle: string;
  seoDescription: string;
}

const CATEGORY_PRESETS = [
  "Gunung & Petualangan",
  "Taman Nasional & Safari",
  "Pantai & Bawah Laut",
  "Budaya & Edukasi",
  "Kuliner & Religi",
];

interface TripFormModalProps {
  isOpen: boolean;
  initialData?: TripFormData | null;
  onClose: () => void;
  onSuccess: () => void;
}

function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function TripFormModal({
  isOpen,
  initialData,
  onClose,
  onSuccess,
}: TripFormModalProps) {
  const isEdit = Boolean(initialData?.id);

  const [formData, setFormData] = useState<TripFormData>({
    title: "",
    slug: "",
    tagline: "",
    description: "",
    category: CATEGORY_PRESETS[0],
    durationDays: 1,
    durationNights: 0,
    durationLabel: "1 Hari",
    meetingPointName: "",
    meetingPointAddress: "",
    meetingPointLat: null,
    meetingPointLng: null,
    includes: [],
    excludes: [],
    highlights: [],
    termsAndConditions: "",
    cancellationPolicy: "",
    depositType: "PERCENTAGE",
    depositValue: 50,
    coverImage: "",
    status: "DRAFT",
    isFeatured: false,
    sortOrder: 0,
    seoTitle: "",
    seoDescription: "",
  });

  const [activeTab, setActiveTab] = useState<"general" | "details" | "features" | "policy">("general");
  const [submitting, setSubmitting] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  // Input states for arrays
  const [highlightInput, setHighlightInput] = useState("");
  const [includeInput, setIncludeInput] = useState("");
  const [excludeInput, setExcludeInput] = useState("");

  // Sync initialData when modal opens or initialData changes
  const [prevTrigger, setPrevTrigger] = useState<{ isOpen: boolean; initialData: typeof initialData }>({
    isOpen,
    initialData,
  });

  if (prevTrigger.isOpen !== isOpen || prevTrigger.initialData !== initialData) {
    setPrevTrigger({ isOpen, initialData });
    if (isOpen) {
      if (initialData) {
        setFormData({
          id: initialData.id,
          title: initialData.title || "",
          slug: initialData.slug || "",
          tagline: initialData.tagline || "",
          description: initialData.description || "",
          category: initialData.category || CATEGORY_PRESETS[0],
          durationDays: initialData.durationDays || 1,
          durationNights: initialData.durationNights || 0,
          durationLabel: initialData.durationLabel || "1 Hari",
          meetingPointName: initialData.meetingPointName || "",
          meetingPointAddress: initialData.meetingPointAddress || "",
          meetingPointLat: initialData.meetingPointLat ?? null,
          meetingPointLng: initialData.meetingPointLng ?? null,
          includes: Array.isArray(initialData.includes) ? initialData.includes : [],
          excludes: Array.isArray(initialData.excludes) ? initialData.excludes : [],
          highlights: Array.isArray(initialData.highlights) ? initialData.highlights : [],
          termsAndConditions: initialData.termsAndConditions || "",
          cancellationPolicy: initialData.cancellationPolicy || "",
          depositType: initialData.depositType || "PERCENTAGE",
          depositValue: initialData.depositValue !== undefined ? Number(initialData.depositValue) : 50,
          coverImage: initialData.coverImage || "",
          status: initialData.status === "PUBLISHED" ? "PUBLISHED" : "DRAFT",
          isFeatured: Boolean(initialData.isFeatured),
          sortOrder: initialData.sortOrder ?? 0,
          seoTitle: initialData.seoTitle || "",
          seoDescription: initialData.seoDescription || "",
        });
      } else {
        setFormData({
          title: "",
          slug: "",
          tagline: "",
          description: "",
          category: CATEGORY_PRESETS[0],
          durationDays: 1,
          durationNights: 0,
          durationLabel: "1 Hari",
          meetingPointName: "",
          meetingPointAddress: "",
          meetingPointLat: null,
          meetingPointLng: null,
          includes: [
            "Transportasi Antar-Jemput",
            "Tiket Masuk Destinasi",
            "Pemandu Wisata Lokal",
            "Air Mineral",
          ],
          excludes: ["Pengeluaran Pribadi", "Tipping Driver / Guide"],
          highlights: [],
          termsAndConditions:
            "Peserta wajib dalam kondisi kesehatan fisik yang baik dan mematuhi arahan pemandu wisata selama perjalanan.",
          cancellationPolicy:
            "Pembatalan lebih dari 7 hari sebelum tanggal tour dikenakan biaya administrasi 10%. Pembatalan kurang dari 3 hari tidak dapat dikembalikan.",
          coverImage: "",
          status: "DRAFT",
          isFeatured: false,
          sortOrder: 0,
          seoTitle: "",
          seoDescription: "",
        });
      }
      setErrorBanner(null);
      setFieldErrors({});
      setActiveTab("general");
    }
  }

  if (!isOpen) return null;

  function handleTitleChange(val: string) {
    setFormData((prev) => {
      const next = { ...prev, title: val };
      if (!isEdit && (!prev.slug || prev.slug === slugify(prev.title))) {
        next.slug = slugify(val);
      }
      return next;
    });
  }

  function handleDurationChange(days: number, nights: number) {
    let label = `${days} Hari`;
    if (nights > 0) {
      label = `${days} Hari ${nights} Malam`;
    }
    setFormData((prev) => ({
      ...prev,
      durationDays: days,
      durationNights: nights,
      durationLabel: label,
    }));
  }

  // Array helpers
  function addHighlight() {
    const val = highlightInput.trim();
    if (!val) return;
    setFormData((prev) => ({
      ...prev,
      highlights: [...prev.highlights, val],
    }));
    setHighlightInput("");
  }

  function removeHighlight(idx: number) {
    setFormData((prev) => ({
      ...prev,
      highlights: prev.highlights.filter((_, i) => i !== idx),
    }));
  }

  function addInclude() {
    const val = includeInput.trim();
    if (!val) return;
    setFormData((prev) => ({
      ...prev,
      includes: [...prev.includes, val],
    }));
    setIncludeInput("");
  }

  function removeInclude(idx: number) {
    setFormData((prev) => ({
      ...prev,
      includes: prev.includes.filter((_, i) => i !== idx),
    }));
  }

  function addExclude() {
    const val = excludeInput.trim();
    if (!val) return;
    setFormData((prev) => ({
      ...prev,
      excludes: [...prev.excludes, val],
    }));
    setExcludeInput("");
  }

  function removeExclude(idx: number) {
    setFormData((prev) => ({
      ...prev,
      excludes: prev.excludes.filter((_, i) => i !== idx),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorBanner(null);
    setFieldErrors({});

    // Client-side quick validation
    if (formData.title.trim().length < 3) {
      setErrorBanner("Judul paket minimal 3 karakter.");
      setSubmitting(false);
      return;
    }

    if (!isEdit && !formData.slug.trim()) {
      setErrorBanner("Slug URL wajib diisi.");
      setSubmitting(false);
      return;
    }

    if (formData.description.trim().length < 20) {
      setErrorBanner("Deskripsi paket minimal 20 karakter.");
      setActiveTab("general");
      setSubmitting(false);
      return;
    }

    if (!formData.coverImage.trim()) {
      setErrorBanner("URL Cover Image wajib diisi.");
      setActiveTab("details");
      setSubmitting(false);
      return;
    }

    if (formData.depositType === "PERCENTAGE") {
      const val = Number(formData.depositValue);
      if (isNaN(val) || val <= 0 || val > 100) {
        setErrorBanner("Persentase DP harus lebih dari 0% dan maksimal 100%.");
        setActiveTab("policy");
        setSubmitting(false);
        return;
      }
    } else if (formData.depositType === "FIXED") {
      const val = Number(formData.depositValue);
      if (isNaN(val) || val <= 0) {
        setErrorBanner("Nominal DP tetap harus lebih dari Rp0.");
        setActiveTab("policy");
        setSubmitting(false);
        return;
      }
    }

    try {
      const url = isEdit
        ? `/api/admin/trips/${formData.id}`
        : "/api/admin/trips";
      const method = isEdit ? "PUT" : "POST";

      const payload: Record<string, unknown> = {
        title: formData.title.trim(),
        tagline: formData.tagline.trim() || undefined,
        description: formData.description.trim(),
        category: formData.category.trim(),
        durationDays: Number(formData.durationDays),
        durationNights: Number(formData.durationNights),
        durationLabel: formData.durationLabel.trim() || "1 Hari",
        meetingPointName: formData.meetingPointName.trim(),
        meetingPointAddress: formData.meetingPointAddress.trim(),
        meetingPointLat:
          formData.meetingPointLat !== null && formData.meetingPointLat !== undefined && !isNaN(Number(formData.meetingPointLat))
            ? Number(formData.meetingPointLat)
            : undefined,
        meetingPointLng:
          formData.meetingPointLng !== null && formData.meetingPointLng !== undefined && !isNaN(Number(formData.meetingPointLng))
            ? Number(formData.meetingPointLng)
            : undefined,
        includes: formData.includes,
        excludes: formData.excludes,
        highlights: formData.highlights,
        termsAndConditions: formData.termsAndConditions.trim() || undefined,
        cancellationPolicy: formData.cancellationPolicy.trim() || undefined,
        depositType: formData.depositType || "PERCENTAGE",
        depositValue: Number(formData.depositValue) || 50,
        coverImage: formData.coverImage.trim(),
        status: formData.status,
        isFeatured: formData.isFeatured,
        sortOrder: Number(formData.sortOrder) || 0,
        seoTitle: formData.seoTitle.trim() || undefined,
        seoDescription: formData.seoDescription.trim() || undefined,
      };

      if (!isEdit) {
        payload.slug = formData.slug.trim();
      }

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const resData = await res.json();

      if (!res.ok) {
        if (resData.details) {
          setFieldErrors(resData.details);
        }
        throw new Error(resData.error || "Gagal menyimpan data paket trip.");
      }

      onSuccess();
      onClose();
    } catch (err) {
      console.error("[TripFormModal submit error]:", err);
      setErrorBanner(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan paket."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs overflow-y-auto animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="trip-form-modal-title"
    >
      <div className="w-full max-w-4xl bg-white rounded-2xl shadow-2xl border border-slate-200 my-8 flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-6 border-b border-slate-200 flex items-center justify-between shrink-0 bg-slate-50/50 rounded-t-2xl">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z"
                />
              </svg>
            </div>
            <div>
              <h2
                id="trip-form-modal-title"
                className="text-lg font-bold text-slate-900"
              >
                {isEdit ? "Edit Paket Wisata" : "Tambah Paket Wisata Baru"}
              </h2>
              <p className="text-xs text-slate-500">
                {isEdit
                  ? `Perbarui informasi paket wisata (${initialData?.title})`
                  : "Isi data formulir sesuai dengan Prisma schema dan API"}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
            aria-label="Tutup modal"
          >
            ✕
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 px-6 shrink-0 bg-white">
          <button
            type="button"
            onClick={() => setActiveTab("general")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition cursor-pointer ${
              activeTab === "general"
                ? "border-sky-500 text-sky-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            1. Informasi Umum
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition cursor-pointer ${
              activeTab === "details"
                ? "border-sky-500 text-sky-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            2. Durasi, Titik Kumpul & Media
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("features")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition cursor-pointer ${
              activeTab === "features"
                ? "border-sky-500 text-sky-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            3. Fasilitas & Sorotan
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("policy")}
            className={`py-3 px-4 text-xs font-semibold border-b-2 transition cursor-pointer ${
              activeTab === "policy"
                ? "border-sky-500 text-sky-600 font-bold"
                : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            4. Kebijakan & SEO
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {errorBanner && (
            <div
              role="alert"
              className="p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 space-y-1"
            >
              <p className="font-semibold">{errorBanner}</p>
              {Object.keys(fieldErrors).length > 0 && (
                <ul className="list-disc list-inside mt-1 space-y-0.5">
                  {Object.entries(fieldErrors).map(([f, msgs]) => (
                    <li key={f}>
                      <span className="font-semibold">{f}</span>: {msgs.join(", ")}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* TAB 1: INFORMASI UMUM */}
          {activeTab === "general" && (
            <div className="space-y-4">
              {/* Judul Trip */}
              <div>
                <label
                  htmlFor="trip-title"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Judul Paket Wisata <span className="text-red-500">*</span>
                </label>
                <input
                  id="trip-title"
                  type="text"
                  required
                  value={formData.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="Contoh: Midnight Tour Kawah Ijen & Blue Fire"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Minimal 3 karakter, maksimal 200 karakter.
                </p>
              </div>

              {/* Slug URL */}
              <div>
                <label
                  htmlFor="trip-slug"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Slug URL <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center rounded-xl border border-slate-300 overflow-hidden bg-slate-50 focus-within:border-sky-500 focus-within:ring-1 focus-within:ring-sky-500">
                  <span className="px-3 py-2 text-xs text-slate-400 font-mono bg-slate-100 border-r border-slate-200 select-none">
                    /trips/
                  </span>
                  <input
                    id="trip-slug"
                    type="text"
                    required
                    disabled={isEdit}
                    value={formData.slug}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, slug: slugify(e.target.value) }))
                    }
                    placeholder="midnight-tour-kawah-ijen"
                    className="flex-1 px-3 py-2 text-sm text-slate-900 bg-white font-mono disabled:bg-slate-100 disabled:text-slate-500 focus:outline-hidden"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  {isEdit
                    ? "Slug tidak dapat diubah setelah paket dibuat agar tautan pemesanan tetap valid."
                    : "Hanya huruf kecil, angka, dan tanda hubung (-). Otomatis dibuat dari judul."}
                </p>
              </div>

              {/* Tagline */}
              <div>
                <label
                  htmlFor="trip-tagline"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Tagline / Ringkasan Singkat
                </label>
                <input
                  id="trip-tagline"
                  type="text"
                  value={formData.tagline}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, tagline: e.target.value }))
                  }
                  placeholder="Contoh: Saksikan salah satu dari dua fenomena api biru alami terbesar di dunia"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              {/* Kategori & Status Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="trip-category"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Kategori <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="trip-category"
                    type="text"
                    list="category-options"
                    required
                    value={formData.category}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, category: e.target.value }))
                    }
                    placeholder="Pilih atau ketik kategori..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                  <datalist id="category-options">
                    {CATEGORY_PRESETS.map((cat) => (
                      <option key={cat} value={cat} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="trip-status"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Status Publikasi <span className="text-red-500">*</span>
                  </label>
                  <select
                    id="trip-status"
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        status: e.target.value as "DRAFT" | "PUBLISHED",
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  >
                    <option value="DRAFT">DRAFT (Disembunyikan dari Publik)</option>
                    <option value="PUBLISHED">PUBLISHED (Tampil di Katalog)</option>
                  </select>
                </div>
              </div>

              {/* Deskripsi Lengkap */}
              <div>
                <label
                  htmlFor="trip-description"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Deskripsi Lengkap <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="trip-description"
                  required
                  rows={4}
                  value={formData.description}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, description: e.target.value }))
                  }
                  placeholder="Jelaskan secara komprehensif daya tarik, pengalaman perjalanan, dan keunikan destinasi ini..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Minimal 20 karakter ({formData.description.length} karakter).
                </p>
              </div>

              {/* Tampilkan di Rekomendasi (isFeatured) & Urutan */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <label className="flex items-center gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-slate-50 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={formData.isFeatured}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, isFeatured: e.target.checked }))
                    }
                    className="w-4 h-4 text-sky-600 rounded-sm border-slate-300 focus:ring-sky-500"
                  />
                  <div>
                    <span className="text-xs font-bold text-slate-900 block">
                      Paket Unggulan (Featured)
                    </span>
                    <span className="text-[11px] text-slate-500 block">
                      Ditampilkan di beranda utama
                    </span>
                  </div>
                </label>

                <div>
                  <label
                    htmlFor="trip-sort"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Urutan Tampilan (Sort Order)
                  </label>
                  <input
                    id="trip-sort"
                    type="number"
                    value={formData.sortOrder}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        sortOrder: parseInt(e.target.value, 10) || 0,
                      }))
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: DURASI, TITIK KUMPUL & MEDIA */}
          {activeTab === "details" && (
            <div className="space-y-4">
              {/* Cover Image URL dengan Preview */}
              <div>
                <label
                  htmlFor="trip-cover"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  URL Cover Image (Foto Utama) <span className="text-red-500">*</span>
                </label>
                <input
                  id="trip-cover"
                  type="url"
                  required
                  value={formData.coverImage}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, coverImage: e.target.value }))
                  }
                  placeholder="https://images.unsplash.com/photo-..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                />

                {/* Preview Image */}
                {formData.coverImage && (
                  <div className="mt-2 relative w-full h-44 rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={formData.coverImage}
                      alt="Preview Cover"
                      className="w-full h-full object-cover"
                      onError={(e) => {
                        (e.target as HTMLImageElement).style.display = "none";
                      }}
                    />
                  </div>
                )}
              </div>

              {/* Durasi Perjalanan Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="trip-days"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Jumlah Hari <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="trip-days"
                    type="number"
                    min={1}
                    required
                    value={formData.durationDays}
                    onChange={(e) => {
                      const days = Math.max(1, parseInt(e.target.value, 10) || 1);
                      handleDurationChange(days, formData.durationNights);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="trip-nights"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Jumlah Malam
                  </label>
                  <input
                    id="trip-nights"
                    type="number"
                    min={0}
                    value={formData.durationNights}
                    onChange={(e) => {
                      const nights = Math.max(0, parseInt(e.target.value, 10) || 0);
                      handleDurationChange(formData.durationDays, nights);
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="trip-duration-label"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Label Durasi Tampilan
                  </label>
                  <input
                    id="trip-duration-label"
                    type="text"
                    value={formData.durationLabel}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, durationLabel: e.target.value }))
                    }
                    placeholder="Contoh: 1 Hari / 2 Hari 1 Malam"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>
              </div>

              {/* Titik Kumpul & Peta Interaktif */}
              <div className="space-y-4 pt-3 border-t border-slate-200">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Titik Kumpul (Meeting Point) & Peta Interaktif
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    Pilih titik di peta atau masukkan koordinat secara manual
                  </span>
                </div>

                {/* Komponen Peta Pemilih Lokasi */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Peta Lokasi Titik Kumpul
                  </label>
                  <MeetingPointPickerMap
                    latitude={formData.meetingPointLat}
                    longitude={formData.meetingPointLng}
                    meetingPointName={formData.meetingPointName}
                    meetingPointAddress={formData.meetingPointAddress}
                    isVisible={activeTab === "details"}
                    onChange={({ latitude, longitude }) => {
                      setFormData((p) => ({
                        ...p,
                        meetingPointLat: latitude,
                        meetingPointLng: longitude,
                      }));
                    }}
                    onApplyDetails={({ name, address }) => {
                      setFormData((p) => ({
                        ...p,
                        meetingPointName: name || p.meetingPointName,
                        meetingPointAddress: address || p.meetingPointAddress,
                      }));
                    }}
                  />
                </div>

                <div>
                  <label
                    htmlFor="trip-mp-name"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Nama Titik Kumpul <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="trip-mp-name"
                    type="text"
                    required
                    value={formData.meetingPointName}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, meetingPointName: e.target.value }))
                    }
                    placeholder="Contoh: Stasiun Karangasem / Banyuwangi Kota"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="trip-mp-address"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    Alamat Lengkap Titik Kumpul <span className="text-red-500">*</span>
                  </label>
                  <textarea
                    id="trip-mp-address"
                    required
                    rows={2}
                    value={formData.meetingPointAddress}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        meetingPointAddress: e.target.value,
                      }))
                    }
                    placeholder="Jl. Stasiun Karangasem, Bakungan, Kec. Glagah, Kabupaten Banyuwangi"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                {/* Koordinat dengan sinkronisasi manual ke peta */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="trip-mp-lat"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Latitude (Tersinkronisasi dengan Titik Pin)
                    </label>
                    <input
                      id="trip-mp-lat"
                      type="number"
                      step="any"
                      value={formData.meetingPointLat ?? ""}
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          meetingPointLat: e.target.value
                            ? parseFloat(e.target.value)
                            : null,
                        }))
                      }
                      placeholder="-8.2192"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500 font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="trip-mp-lng"
                      className="block text-xs font-bold text-slate-700 mb-1"
                    >
                      Longitude (Tersinkronisasi dengan Titik Pin)
                    </label>
                    <input
                      id="trip-mp-lng"
                      type="number"
                      step="any"
                      value={formData.meetingPointLng ?? ""}
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          meetingPointLng: e.target.value
                            ? parseFloat(e.target.value)
                            : null,
                        }))
                      }
                      placeholder="114.3692"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500 font-mono"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: FASILITAS & SOROTAN */}
          {activeTab === "features" && (
            <div className="space-y-6">
              {/* Highlights */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Sorotan Destinasi (Highlights)
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={highlightInput}
                    onChange={(e) => setHighlightInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addHighlight();
                      }
                    }}
                    placeholder="Contoh: Saksikan fenomena Blue Fire alami langka"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={addHighlight}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                  >
                    + Tambah
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 min-h-10 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  {formData.highlights.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">
                      Belum ada sorotan yang ditambahkan.
                    </span>
                  ) : (
                    formData.highlights.map((h, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-sky-50 text-sky-700 border border-sky-200"
                      >
                        {h}
                        <button
                          type="button"
                          onClick={() => removeHighlight(i)}
                          className="hover:text-red-600 font-bold ml-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Includes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Fasilitas Termasuk (Includes)
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={includeInput}
                    onChange={(e) => setIncludeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addInclude();
                      }
                    }}
                    placeholder="Contoh: Tiket Masuk Resmi TWA Kawah Ijen"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={addInclude}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                  >
                    + Tambah
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 min-h-10 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  {formData.includes.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">
                      Belum ada fasilitas termasuk.
                    </span>
                  ) : (
                    formData.includes.map((inc, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-teal-100 text-teal-800"
                      >
                        ✓ {inc}
                        <button
                          type="button"
                          onClick={() => removeInclude(i)}
                          className="hover:text-red-600 font-bold ml-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>

              {/* Excludes */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Fasilitas Tidak Termasuk (Excludes)
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    value={excludeInput}
                    onChange={(e) => setExcludeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addExclude();
                      }
                    }}
                    placeholder="Contoh: Pengeluaran pribadi & tip driver"
                    className="flex-1 px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                  <button
                    type="button"
                    onClick={addExclude}
                    className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer transition"
                  >
                    + Tambah
                  </button>
                </div>

                <div className="flex flex-wrap gap-2 min-h-10 p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  {formData.excludes.length === 0 ? (
                    <span className="text-xs text-slate-400 italic">
                      Belum ada fasilitas tidak termasuk.
                    </span>
                  ) : (
                    formData.excludes.map((exc, i) => (
                      <span
                        key={i}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-rose-100 text-rose-800"
                      >
                        ✕ {exc}
                        <button
                          type="button"
                          onClick={() => removeExclude(i)}
                          className="hover:text-red-600 font-bold ml-1 cursor-pointer"
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: KEBIJAKAN & SEO */}
          {activeTab === "policy" && (
            <div className="space-y-4">
              {/* Konfigurasi DP Fleksibel oleh Admin */}
              <div className="p-4 rounded-2xl bg-sky-50/70 border border-sky-200/80 space-y-3">
                <div>
                  <h4 className="text-xs font-bold text-sky-950 uppercase tracking-wide">
                    Ketentuan Uang Muka (DP Paket Wisata)
                  </h4>
                  <p className="text-[11px] text-sky-800">
                    Tentukan skema pembayaran uang muka untuk pemesanan paket ini.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Jenis DP
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((p) => ({
                            ...p,
                            depositType: "PERCENTAGE",
                            depositValue:
                              p.depositType === "PERCENTAGE" ? p.depositValue : 50,
                          }))
                        }
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                          (formData.depositType || "PERCENTAGE") === "PERCENTAGE"
                            ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        Persentase (%)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setFormData((p) => ({
                            ...p,
                            depositType: "FIXED",
                            depositValue:
                              p.depositType === "FIXED" ? p.depositValue : 500000,
                          }))
                        }
                        className={`px-3 py-2 rounded-xl text-xs font-bold border transition text-center cursor-pointer ${
                          formData.depositType === "FIXED"
                            ? "bg-sky-600 text-white border-sky-600 shadow-xs"
                            : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                        }`}
                      >
                        Nominal Tetap (Rp)
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="trip-dp-val"
                      className="block text-xs font-semibold text-slate-700 mb-1"
                    >
                      {formData.depositType === "FIXED"
                        ? "Nominal DP Tetap (Rp)"
                        : "Persentase DP (%)"}
                    </label>
                    <input
                      id="trip-dp-val"
                      type="number"
                      min={1}
                      max={
                        (formData.depositType || "PERCENTAGE") === "PERCENTAGE"
                          ? 100
                          : undefined
                      }
                      value={
                        formData.depositValue ??
                        (formData.depositType === "FIXED" ? 500000 : 50)
                      }
                      onChange={(e) =>
                        setFormData((p) => ({
                          ...p,
                          depositValue: parseFloat(e.target.value) || 0,
                        }))
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500 font-semibold"
                    />
                  </div>
                </div>

                <div className="p-3 bg-white/80 rounded-xl border border-sky-100 text-[11px] text-slate-600 space-y-1">
                  {formData.depositType === "FIXED" ? (
                    <p>
                      📌 <strong>DP Nominal Tetap:</strong> Berlaku{" "}
                      <strong>PER BOOKING</strong> (tidak dikalikan jumlah peserta).
                      (Contoh: total booking 3 orang Rp4.500.000 → DP Rp
                      {(formData.depositValue || 0).toLocaleString("id-ID")}, sisa
                      pelunasan Rp
                      {Math.max(
                        0,
                        4500000 - (formData.depositValue || 0)
                      ).toLocaleString("id-ID")}
                      ).
                    </p>
                  ) : (
                    <p>
                      💡 <strong>DP Persentase:</strong> Buyer membayar{" "}
                      <strong>{formData.depositValue || 0}%</strong> dari total biaya
                      reservasi. (Contoh: total booking Rp4.500.000 → DP Rp
                      {(
                        (4500000 * (formData.depositValue || 0)) /
                        100
                      ).toLocaleString("id-ID")}
                      , sisa pelunasan Rp
                      {(
                        4500000 -
                        (4500000 * (formData.depositValue || 0)) / 100
                      ).toLocaleString("id-ID")}
                      ).
                    </p>
                  )}
                </div>
              </div>

              <div>
                <label
                  htmlFor="trip-terms"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Syarat & Ketentuan Peserta (T&C)
                </label>
                <textarea
                  id="trip-terms"
                  rows={3}
                  value={formData.termsAndConditions}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      termsAndConditions: e.target.value,
                    }))
                  }
                  placeholder="Aturan pakaian, batas usia, kondisi fisik, dsb."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div>
                <label
                  htmlFor="trip-cancel"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Kebijakan Pembatalan & Refund
                </label>
                <textarea
                  id="trip-cancel"
                  rows={3}
                  value={formData.cancellationPolicy}
                  onChange={(e) =>
                    setFormData((p) => ({
                      ...p,
                      cancellationPolicy: e.target.value,
                    }))
                  }
                  placeholder="Aturan pengembalian dana jika buyer membatalkan pesanan..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                />
              </div>

              {/* SEO Meta */}
              <div className="pt-2 border-t border-slate-100 space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Optimasi Mesin Pencari (SEO - Opsional)
                </h4>

                <div>
                  <label
                    htmlFor="trip-seo-title"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    SEO Meta Title
                  </label>
                  <input
                    id="trip-seo-title"
                    type="text"
                    maxLength={70}
                    value={formData.seoTitle}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, seoTitle: e.target.value }))
                    }
                    placeholder="Judul untuk Google Search (Maks 70 karakter)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>

                <div>
                  <label
                    htmlFor="trip-seo-desc"
                    className="block text-xs font-bold text-slate-700 mb-1"
                  >
                    SEO Meta Description
                  </label>
                  <textarea
                    id="trip-seo-desc"
                    rows={2}
                    maxLength={300}
                    value={formData.seoDescription}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        seoDescription: e.target.value,
                      }))
                    }
                    placeholder="Deskripsi singkat untuk snippet hasil pencarian Google..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-sky-500 focus:ring-1 focus:ring-sky-500"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Footer Actions */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-100 transition disabled:opacity-50 cursor-pointer"
            >
              Batal
            </button>

            <div className="flex items-center gap-3">
              {activeTab !== "general" && (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === "details") setActiveTab("general");
                    if (activeTab === "features") setActiveTab("details");
                    if (activeTab === "policy") setActiveTab("features");
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 border border-slate-300 hover:bg-slate-50 transition cursor-pointer"
                >
                  Kembali
                </button>
              )}

              {activeTab !== "policy" ? (
                <button
                  type="button"
                  onClick={() => {
                    if (activeTab === "general") setActiveTab("details");
                    if (activeTab === "details") setActiveTab("features");
                    if (activeTab === "features") setActiveTab("policy");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-white bg-slate-800 hover:bg-slate-900 transition cursor-pointer"
                >
                  Lanjut
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold text-white bg-sky-500 hover:bg-sky-600 transition disabled:opacity-50 cursor-pointer shadow-xs shadow-sky-500/20"
                >
                  {submitting && (
                    <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  )}
                  <span>
                    {submitting
                      ? "Menyimpan..."
                      : isEdit
                      ? "Simpan Perubahan"
                      : "Buat Paket Wisata"}
                  </span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
