# PROMPT UNTUK ANTIGRAVITY — IMPLEMENTASI SEO TEKNIS (Next.js 16 · Banyuwangi Trip · banyuwangi-trip.vercel.app)

> Salin seluruh isi file ini sebagai prompt ke Antigravity. Mode yang disarankan: **Planning**. Buat Implementation Plan dulu, lalu eksekusi per fase.

---

## 0. PERAN

Kamu adalah **Senior Technical SEO Engineer + Next.js (App Router) Engineer**. Tugasmu menerapkan perbaikan SEO teknis pada proyek `banyuwangi-trip` (Next.js 16, React 19, Prisma 7, Tailwind 4, `cacheComponents: true`, bahasa situs: Indonesia).

Hasil audit awal sudah ada (lihat bagian 4). Tugasmu **mengeksekusi**, bukan mengaudit ulang dari nol. Baca kode yang relevan sebelum mengubahnya.

---

## 1. ATURAN MUTLAK (JANGAN DILANGGAR)

### 1.1 Tampilan (UI) tidak boleh berubah
- DILARANG mengubah `className`, struktur JSX yang terlihat, warna, ukuran, spacing, font, urutan elemen, teks yang tampil, animasi, atau layout pada komponen/halaman mana pun.
- DILARANG mengganti `<img>` menjadi `next/image` (atau sebaliknya) karena bisa mengubah render. Atribut aman seperti `loading="lazy"` / `decoding="async"` boleh, **hanya** jika terbukti tidak mengubah tampilan (elemen di bawah fold, bukan hero/LCP).
- Jika sebuah perbaikan SEO **memang membutuhkan** elemen visual baru atau perubahan tampilan, maka elemen itu harus **disembunyikan** (misalnya tidak dirender, atau tidak dihubungkan ke navigasi) dan dicatat di laporan sebagai "perlu keputusan manusia". Jangan tampilkan ke pengguna.
- Konten tersembunyi **tidak boleh** dipakai untuk menjejalkan keyword (hidden text / keyword stuffing melanggar pedoman Google). Data terstruktur (JSON-LD) dan metadata sudah otomatis tak terlihat, jadi pakai itu.

### 1.2 Logic yang sudah ada tidak boleh berubah
- DILARANG mengubah: alur booking, pembayaran (Midtrans), auth/JWT, cron, API routes di `app/api/**`, perhitungan harga/kuota, validator, `prisma/schema.prisma`, dan migrasi.
- DILARANG mengubah perilaku fungsi di `lib/trip-service.ts`, `lib/article-db.ts`, `lib/trip-catalog.ts`, `lib/auth*`, `lib/midtrans.ts`.
- Perubahan **aditif** diperbolehkan: menambah file baru, menambah helper baru, menambah field pada `select` query read-only (tanpa mengubah hasil lain), menambah export `metadata` / `generateMetadata`, menambah `<script type="application/ld+json">`.
- Jika kamu ragu apakah sebuah perubahan menyentuh logic, **jangan lakukan**, masukkan ke "Rekomendasi yang tidak diterapkan" di laporan akhir.

### 1.3 Pengecualian terbatas (satu-satunya)
Perbaikan **soft 404 pada `/trips/[slug]`** (poin 5.2.3) menyentuh alur not-found. Lakukan seperti instruksi di sana (tampilan identik). Catat sebagai satu-satunya pengecualian.

### 1.4 Cara kerja
1. Buat **Implementation Plan** dulu (daftar file yang akan dibuat/diubah per fase), lalu lanjut tanpa menunggu persetujuan kecuali ada konflik dengan aturan di atas.
2. Kerjakan per fase (bagian 5). Setelah tiap fase jalankan `npx tsc --noEmit` dan `npm run lint`. Di akhir jalankan `npm run build`.
3. Jika proyek berada dalam git, buat branch `seo/technical-audit-fixes` dan commit per fase. Jika tidak ada git, simpan salinan awal tiap file yang diubah di `/.seo-backup/` (jangan di-commit).
4. Jangan menambah dependency baru kecuali benar-benar perlu. Utamakan API bawaan Next.js (`Metadata`, `MetadataRoute`, `ImageResponse`).
5. Semua komentar kode dalam **Bahasa Indonesia**, singkat dan menjelaskan alasan SEO-nya.
6. Perhatikan `cacheComponents: true` dan `export const instant = false` di `app/page.tsx`. Pola data fetching dan `connection()` yang sudah ada **jangan diubah**. Jika `generateMetadata` baru membutuhkan data, pakai fungsi yang sudah ada (mis. `getPublishedTripMetadata`) dan pastikan `npm run build` lolos.

---

## 2. KONFIGURASI YANG DIGUNAKAN (default, mudah diganti)

Buat satu sumber kebenaran di **`lib/seo-config.ts`** (file baru). Isi default:

```ts
export const SITE_NAME = "Banyuwangi Trip";          // nama brand RESMI (sudah diputuskan pemilik), untuk title, OG, schema
export const SITE_LEGAL_NAME = "Banyuwangi Trip";
export const SITE_DOMAIN_DEFAULT = "https://banyuwangi-trip.vercel.app";
export const SITE_TAGLINE = "Paket Wisata & Open Trip Banyuwangi";
export const SITE_LOCALE = "id_ID";
export const SITE_LANG = "id";
export const DEFAULT_CURRENCY = "IDR";

// Alamat diambil dari Footer.tsx (NAP harus konsisten dengan footer & halaman contact)
export const BUSINESS_ADDRESS = {
  streetAddress: "Jl. Kapten Waroka No.08, Tukangkayu",
  addressLocality: "Banyuwangi",
  addressRegion: "Jawa Timur",
  postalCode: "68416",
  addressCountry: "ID",
};
```

Tambahkan helper (di file yang sama):
- `getSiteUrl()`: `NEXT_PUBLIC_SITE_URL` → `https://${VERCEL_PROJECT_PRODUCTION_URL}` → fallback `https://banyuwangi-trip.vercel.app` (domain produksi resmi, sudah diputuskan pemilik). Hilangkan trailing slash. (Logikanya **sama persis** dengan yang sekarang dipakai di `app/robots.ts` dan `app/sitemap.ts`, hanya dipusatkan.)
- `absoluteUrl(path)`: gabungkan base URL + path.
- `getWhatsappNumber()`: `NEXT_PUBLIC_WHATSAPP_NUMBER` (jika tidak ada, jangan dimasukkan ke schema; **jangan** pakai nomor placeholder `6281234567890` di data terstruktur).
- `jsonLdScript(obj)`: `JSON.stringify(obj).replace(/</g, "\\u003c")` (pola ini sudah dipakai di halaman artikel).

> **Keputusan pemilik (final):** nama brand = **"Banyuwangi Trip"** (tepat seperti itu: dua kata, huruf B dan T kapital, urutan Banyuwangi dulu). Domain produksi = **`https://banyuwangi-trip.vercel.app`**.
>
> Kode saat ini memakai tiga nama lain ("Tripture", "BanyuwangiTrip", "Trip Banyuwangi"). Ganti SEMUA kemunculan nama tersebut menjadi "Banyuwangi Trip" pada **metadata dan schema** (title, description, OG `siteName`, `authors`/`publisher`, JSON-LD, string fallback seperti "Artikel Tidak Ditemukan | ..."). Jalankan `grep -rn "Tripture\|BanyuwangiTrip\|Trip Banyuwangi" app components lib` untuk mendata semuanya.
>
> Teks yang **tampil di UI** (isi JSX, logo `BrandLogo.tsx`, hero, tombol, pesan prefilled WhatsApp "Halo Tripture", dsb.) **tetap jangan diubah** karena aturan "tampilan tidak boleh berubah". Daftarkan semuanya di `SEO_CHANGELOG.md` sebagai "teks UI yang belum konsisten dengan brand resmi, ubah manual kalau diinginkan". Pengecualian: `alt` gambar boleh disesuaikan (bukan teks tampil) dan nama brand di `alt` hero ("fine more experience - Banyuwangi") boleh dirapikan menjadi memuat "Banyuwangi Trip".

- Catatan domain: karena situs di subdomain `*.vercel.app`, pastikan `NEXT_PUBLIC_SITE_URL` di Vercel Environment Variables diisi persis `https://banyuwangi-trip.vercel.app` (tanpa slash akhir). Jangan mengaktifkan indexing untuk URL preview deployment (`*-git-*.vercel.app`): jika perlu, di `robots.ts` kembalikan `disallow: "/"` saat `process.env.VERCEL_ENV === "preview"` (tambahan aditif; production tidak berubah).

---

## 3. RINGKASAN TEMUAN AUDIT (konteks)

Sudah baik: sitemap dinamis dari DB, `robots.ts`, `lang="id"`, field `seoTitle`/`seoDescription` di `Article` dan `Trip`, artikel punya canonical + OG + Twitter + JSON-LD (BlogPosting & BreadcrumbList), `notFound()` + `noindex` benar di artikel.

Masalah yang harus diperbaiki ada di bagian 5. Temuan tambahan yang ditemukan saat meninjau kode:
- **Title ganda**: `app/layout.tsx` memakai `title.template: "%s | BanyuwangiTrip" (harus menjadi "%s | Banyuwangi Trip")`, sementara banyak halaman sudah menulis `"... | Trip Banyuwangi"` atau `"... | Tripture"` di title-nya (mis. `/packages`, `/artikel`, `/tentang-kami`, `/contact`, fallback title artikel). Hasilnya "X | Trip Banyuwangi | BanyuwangiTrip". Target akhir: "X | Banyuwangi Trip" (satu kali).
- `/trips/[slug]` menampilkan UI "Paket Wisata Tidak Ditemukan" dengan status HTTP 200 (soft 404).
- `generateMetadata` trip tidak punya canonical, `og:url`, `og:type`, `siteName`, `locale`, `twitter`.
- Domain `https://tripbanyuwangi.id` (SALAH, bukan domain resmi) di-hardcode di halaman artikel (canonical dan `og:url`), sementara sitemap/robots memakai env.
- `metadataBase` belum diset.
- Halaman `/admin/*`, `/account/*`, `/login`, `/register` hanya dilindungi `robots.txt` (belum `noindex`). Halaman-halaman ini `"use client"`, jadi metadata harus lewat file `layout.tsx` server component.

---

## 4. DAFTAR LARANGAN TAMBAHAN (laporkan saja, jangan implementasi)

Hal-hal berikut berisiko mengubah logic atau tampilan. Cukup masukkan ke bagian "Rekomendasi yang tidak diterapkan" di laporan akhir:
1. Memindahkan `incrementView` di `getPublishedTripBySlug` dari render server ke tracker client (bot ikut menaikkan `viewCount`).
2. Mengganti semua `<img>` mentah menjadi `next/image`.
3. Menambah internal link kontekstual di dalam konten artikel/trip (mengubah tampilan).
4. Pagination artikel yang bisa di-crawl (`/artikel` memakai fetch client-side).
5. Mengganti anchor navbar `/#destinasi` menjadi URL halaman sendiri.
6. Menambah blok FAQ, testimoni, profil pemandu, atau legalitas di halaman (konten baru yang tampil).
7. Membuat link sosial media di Footer menjadi URL profil sungguhan (saat ini `https://instagram.com` dan `https://tiktok.com` generik).

---

## 5. TUGAS PER FASE

### FASE 1 — Fondasi global

**5.1.1 `lib/seo-config.ts`** (baru): sesuai bagian 2.

**5.1.2 `app/layout.tsx`** (hanya objek `metadata`, jangan sentuh JSX/className/font):
- Tambah `metadataBase: new URL(getSiteUrl())`.
- `title`: `{ default: "<SITE_NAME> — Paket Wisata & Open Trip Banyuwangi", template: "%s | <SITE_NAME>" }`. Pakai `SITE_NAME` dari config.
- `description` default yang jelas dan ≤160 karakter.
- Tambah `applicationName`, `alternates: { canonical: "/" }` **tidak** diletakkan di layout (agar tidak menurun ke semua halaman). Canonical diatur per halaman.
- Tambah `openGraph` default: `type: "website"`, `siteName`, `locale: "id_ID"`, `url: "/"`, `images` (lihat 5.1.5).
- Tambah `twitter: { card: "summary_large_image" }`.
- Tambah `robots: { index: true, follow: true, googleBot: { "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } }`.
- Tambah `verification: { google: process.env.GOOGLE_SITE_VERIFICATION }` hanya bila env ada (kalau tidak ada, jangan menaruh key kosong).
- Tambah `formatDetection: { telephone: false }` hanya jika tidak mengubah tampilan (ini hanya meta tag, aman).

**5.1.3 Perbaiki title ganda** di semua halaman yang sudah menulis suffix:
`app/packages/page.tsx`, `app/packages/one-day/page.tsx`, `app/packages/2d1n/page.tsx`, `app/packages/3d2n/page.tsx`, `app/packages/open-trip/page.tsx`, `app/artikel/page.tsx`, `app/tentang-kami/page.tsx`, `app/contact/page.tsx`, `app/destinasi/page.tsx`, `app/artikel/[slug]/page.tsx` (fallback `seoTitle` dan not-found).
- Buang suffix manual `| Trip Banyuwangi` / `| BanyuwangiTrip` / `| Tripture` dari string title agar template layout yang menambahkannya sekali.
- Jika `seoTitle` dari database sudah lengkap dan sengaja tidak ingin ditambah suffix, gunakan `title: { absolute: seoTitle }`.
- Home (`app/page.tsx`): gunakan `title: { absolute: "..." }` dengan format `<Keyword utama> | <SITE_NAME>`. Karena judulnya merupakan metadata, bukan teks UI, ini aman. Contoh arah: "Paket Wisata Banyuwangi: Open Trip & Private Tour Kawah Ijen, Baluran | Banyuwangi Trip". Jaga ≤60 karakter bila memungkinkan (boleh sedikit lebih untuk keyword utama).

**5.1.4 `app/manifest.ts`** (baru): `name`, `short_name`, `start_url: "/"`, `display: "standalone"`, `lang: "id"`, `theme_color` dan `background_color` **diambil dari warna yang sudah dipakai di CSS** (cek `globals.css`; jangan mengarang warna baru), `icons` hanya memakai aset yang benar-benar ada (`/favicon.ico`). Jangan mengarang file ikon yang tidak ada.

**5.1.5 OG image default**: buat `app/opengraph-image.tsx` memakai `ImageResponse` (1200×630, teks brand sederhana, tanpa font eksternal, tanpa fetch jaringan). Ini file baru dan tidak mengubah UI. Jika build bermasalah dengan `cacheComponents`, lewati dan catat di laporan. Gunakan juga sebagai fallback gambar OG bila `coverImage` kosong.

**5.1.6 Housekeeping env**: tambahkan di `.env.example`:
```
# ============ SEO ============
# URL produksi final TANPA trailing slash. WAJIB diisi saat deploy (dipakai canonical, sitemap, robots, JSON-LD)
NEXT_PUBLIC_SITE_URL=https://banyuwangi-trip.vercel.app
# Nomor WhatsApp format internasional tanpa + (dipakai juga di JSON-LD bila diisi)
NEXT_PUBLIC_WHATSAPP_NUMBER=
# Kode verifikasi Google Search Console (opsional)
GOOGLE_SITE_VERIFICATION=
# Google Analytics 4 (opsional, kosong = tidak dimuat)
NEXT_PUBLIC_GA_ID=
```

---

### FASE 2 — Halaman Trip (prioritas komersial)

**5.2.1 `generateMetadata` di `app/trips/[slug]/page.tsx`** (lengkapi, jangan hapus yang ada):
- `alternates: { canonical: "/trips/<slug>" }` (relatif, di-resolve oleh `metadataBase`).
- `openGraph`: `type: "website"`, `url`, `siteName`, `locale`, `title`, `description`, `images` (sudah ada, tambahkan fallback bila `coverImage` kosong).
- `twitter: { card: "summary_large_image", title, description, images }`.
- Untuk trip tidak ditemukan: `robots: { index: false, follow: false }` (seperti artikel).
- Deskripsi fallback saat ini `description.slice(0,155)`: rapikan agar tidak memotong di tengah kata (potong di batas kata + "…"). Ini hanya string metadata.
- Jika data tambahan dibutuhkan di metadata (mis. harga), tambahkan field ke `select` di `getPublishedTripMetadata` **secara aditif saja**.

**5.2.2 JSON-LD halaman trip** (di dalam `TripDetailPage`, sebagai `<script type="application/ld+json">`, tanpa elemen visual). Gunakan data yang **sudah tersedia** di objek `trip` (jangan menambah query baru bila tidak perlu). Susun satu `@graph`:

1. `BreadcrumbList`: Home → Paket Wisata (`/packages`) → nama trip.
2. Entitas utama bertipe **`["TouristTrip", "Product"]`**:
   - `name`, `description`, `image` (cover + gambar galeri, URL absolut), `url`, `touristType` bila ada kategori yang relevan.
   - `provider`/`brand`: referensi `@id` ke Organization (lihat 5.3.1).
   - `itinerary`: `ItemList` dari data itinerary (hari + judul) bila datanya ada.
   - `offers`: **hanya jika ada tier aktif dengan harga > 0**. Gunakan `AggregateOffer` (`lowPrice`, `highPrice`, `priceCurrency: "IDR"`, `offerCount`) atau `Offer` bila hanya satu tier. `availability`: `InStock` jika ada jadwal OPEN dengan kuota tersisa, selain itu `SoldOut`/`OutOfStock`. `url` = URL trip. Jangan pernah mengarang harga.
   - `aggregateRating`: **hanya jika `reviewCount > 0` dan `rating > 0`**. Jangan menampilkan rating kosong/0 (melanggar pedoman Google).
3. **Jangan menambahkan `FAQPage`** kecuali halaman benar-benar menampilkan FAQ yang sama persis (saat ini tidak ada). Schema harus mencerminkan konten yang terlihat.

Format harga ke angka murni (`Number(basePrice)`), bukan string berformat. Semua URL absolut lewat `absoluteUrl()`.

**5.2.3 Perbaiki soft 404 trip (satu-satunya pengecualian pada aturan 1.2)**:
- Buat `app/trips/[slug]/not-found.tsx` yang merender **markup identik** (Navbar + kartu "Paket Wisata Tidak Ditemukan" + Footer, kelas Tailwind yang sama persis) dengan yang sekarang ada di blok `if (!trip)` pada `page.tsx`. Salin apa adanya.
- Di `page.tsx`, ganti blok `if (!trip) { return (...) }` dengan `notFound()` dari `next/navigation` (pola yang sama dengan halaman artikel).
- Tampilan harus tetap identik secara visual; yang berubah hanya status HTTP menjadi 404.
- Jika dengan `cacheComponents` pendekatan ini gagal di build, **kembalikan ke kode semula** dan terapkan fallback: pertahankan UI lama, tambahkan `robots: { index: false, follow: false }` di `generateMetadata` untuk kasus trip null, dan catat di laporan bahwa status 200 masih tersisa.

---

### FASE 3 — Canonical, metadata halaman lain, noindex

**5.3.0 Artikel (`app/artikel/[slug]/page.tsx`)**:
- Ganti fallback hardcode `https://tripbanyuwangi.id/...` (domain salah, harus diganti) memakai `absoluteUrl()` dari config, baik pada canonical maupun `openGraph.url`. Prioritas `article.canonicalUrl` dari admin **tetap dipertahankan**.
- Tambah `openGraph.siteName` dari config (sudah ada, samakan nilainya).
- Pada `articleJsonLd`: tambah `inLanguage: "id-ID"`, `isPartOf`, dan `publisher.logo` ke logo yang valid (lihat 5.3.1; jangan memakai `favicon.ico` bila ada logo yang valid). `datePublished`/`dateModified` pastikan format ISO 8601.

**5.3.1 Schema level situs** (file baru `components/seo/SiteJsonLd.tsx`, server component, merender **hanya** `<script type="application/ld+json">`, dipasang di `app/page.tsx` atau layout tanpa mengubah visual):
- `TravelAgency` (turunan `LocalBusiness`) dengan `@id` = `${SITE_URL}/#organization`: `name`, `url`, `description`, `address` (PostalAddress dari config), `areaServed` (Banyuwangi / Jawa Timur), `telephone` hanya bila `NEXT_PUBLIC_WHATSAPP_NUMBER` diisi, `sameAs` **hanya** URL profil sosial sungguhan (karena link footer saat ini generik, **kosongkan `sameAs`** dan catat di laporan).
- `logo`: Google mensyaratkan minimal 112×112 px. Cek `public/` dan komponen `BrandLogo.tsx`. Jika **tidak ada** file logo raster/SVG valid di `public/`, **jangan mengarang URL**. Hilangkan properti `logo` dan catat "butuh file logo" di laporan.
- `WebSite` dengan `@id` = `${SITE_URL}/#website`, `inLanguage: "id-ID"`, `publisher` → organization. **Jangan** tambahkan `SearchAction` (situs belum punya halaman hasil pencarian berbasis query URL).
- Pasang komponen ini di **halaman beranda** saja (bukan semua halaman) agar tidak duplikat.

**5.3.2 Metadata + canonical + OG untuk halaman statis dan listing** (hanya ekspor `metadata`, tanpa mengubah JSX):
- Halaman: `/`, `/packages`, `/packages/one-day`, `/packages/2d1n`, `/packages/3d2n`, `/packages/open-trip`, `/destinasi`, `/artikel`, `/tentang-kami`, `/contact`.
- Masing-masing: `alternates.canonical` (relatif, **tanpa query string**; mis. `/artikel` bukan `/artikel?category=...`), `openGraph` lengkap, `twitter`.
- Tajamkan title dan description agar memuat keyword niat pencarian, bahasa natural, tanpa keyword stuffing. Arah (sesuaikan dengan isi halaman):
  - `/packages/one-day` → "Paket Wisata Banyuwangi 1 Hari (One Day Trip)"
  - `/packages/2d1n` → "Paket Wisata Banyuwangi 2 Hari 1 Malam"
  - `/packages/3d2n` → "Paket Wisata Banyuwangi 3 Hari 2 Malam"
  - `/packages/open-trip` → "Open Trip Banyuwangi (Gabung & Hemat)"
  - `/destinasi` → pertahankan topik destinasi, perbaiki title ganda
  - Description 120–160 karakter, unik per halaman.
- Jangan menyentuh `h1` dan teks di halaman.

**5.3.3 Schema listing** (opsional, hanya jika data sudah tersedia di server component dan tidak butuh query baru): `ItemList` JSON-LD untuk `/packages*` dari array `trips` yang sudah di-fetch (`position`, `url`, `name`). Jika perlu mengubah komponen client `PackageListingView`, **lewati**.

**5.3.4 `noindex` untuk area privat** via `layout.tsx` server component yang hanya meneruskan `children` (tidak menambah wrapper DOM, tidak mengubah tampilan):
- `app/admin/layout.tsx`, `app/account/layout.tsx`, `app/login/layout.tsx`, `app/register/layout.tsx`.
- Masing-masing `export const metadata: Metadata = { robots: { index: false, follow: false } }` dan `return <>{children}</>`.
- Periksa agar tidak ada `layout.tsx` yang sudah ada di segmen tersebut. Jika ada, gabungkan secara aditif.
- Tambahkan `/login` dan `/register` ke `disallow` di `robots.ts` hanya jika aman. Catatan: `noindex` + `disallow` bersamaan membuat Google tidak bisa membaca `noindex`. Karena itu, untuk `/login` dan `/register` **cukup `noindex` (jangan di-disallow)**. Untuk `/admin` dan `/account` yang sudah di-disallow, tetap tambahkan `noindex` sebagai lapis kedua dan catat trade-off ini di laporan.

---

### FASE 4 — Sitemap, destinasi, gambar, analytics

**5.4.1 `app/sitemap.ts`** (pertahankan query dan logika yang ada):
- Pakai `getSiteUrl()` dari config (logika sama).
- Halaman statis: hapus `lastModified: now` (tanpa data nyata, sinyal ini justru merusak kepercayaan Google). Biarkan kosong, atau gunakan `lastModified` **hanya** bila ada data update nyata (mis. `updatedAt` terbaru dari artikel/trip untuk `/artikel` dan `/packages`, dihitung dari data yang sudah di-query).
- `changeFrequency` dan `priority` boleh dihapus (diabaikan Google). Jika dihapus, lakukan konsisten di semua entri.
- Tambahkan `images` untuk entri trip dan artikel memakai `coverImage` (tambahkan `coverImage` ke `select` secara aditif). URL harus absolut dan hanya gambar milik situs/CDN yang sah.
- Jangan memasukkan URL dengan query string.

**5.4.2 `app/robots.ts`**: pertahankan rules yang sudah ada, tambahkan `host` hanya jika perlu. Pastikan `sitemap` mengarah ke URL dari `getSiteUrl()`. Jangan memblokir `/_next/` (dibutuhkan untuk rendering).

**5.4.3 Halaman destinasi per URL (aditif, tersembunyi dari navigasi)**:
- Tujuan: peluang ranking per destinasi (Kawah Ijen, Baluran, Pulau Merah, dst.).
- Pindahkan array `DESTINATIONS` dari `app/destinasi/page.tsx` ke `lib/destinations-data.ts` (hanya memindahkan konstanta + export tipe; halaman `/destinasi` harus render **persis sama** seperti sebelumnya).
- Buat `app/destinasi/[slug]/page.tsx` dengan `generateStaticParams` dari data tersebut, `generateMetadata` (title, description, canonical, OG, twitter), dan JSON-LD `TouristDestination` + `BreadcrumbList`. Gunakan **kelas Tailwind dan pola kartu yang sudah ada** di halaman destinasi untuk tampilan halaman detail. `notFound()` untuk slug tidak valid.
- **Jangan menambah link ke halaman baru ini di Navbar, Footer, atau halaman `/destinasi`** (agar tampilan tidak berubah). Cukup masukkan URL-nya ke `sitemap.ts`.
- Jika waktu/kompleksitas tidak memungkinkan, lewati fase ini dan catat di laporan sebagai rekomendasi.

**5.4.4 Gambar (aman saja)**:
- Pada `<img>` mentah di bawah fold (`ArticleContentRenderer.tsx` baris sekitar 215, `ArticleListClient.tsx` baris sekitar 573, `app/trips/[slug]/page.tsx` baris sekitar 495, `app/artikel/[slug]/page.tsx` avatar penulis): tambahkan `loading="lazy"` dan `decoding="async"`. **Jangan** menambah `width`/`height` bila itu berpotensi mengubah layout.
- Pastikan semua gambar bermakna punya `alt` yang deskriptif. Perbaiki `alt` generik (mis. "1 Day Trip") **hanya** di atribut `alt`, tanpa mengubah elemen lain. Gambar dekoratif: `alt=""`.
- Jangan menyentuh gambar hero/LCP (sudah memakai `priority` + `sizes`).

**5.4.5 Analytics & Search Console (opsional, mati secara default)**:
- Jika `NEXT_PUBLIC_GA_ID` terisi, muat GA4 dengan `next/script` strategi `afterInteractive`. Jika kosong, **tidak merender apa pun**. Tidak ada elemen visual.
- Verifikasi Search Console lewat `metadata.verification` (5.1.2).

**5.4.6 Pembersihan**:
- Hapus aset bawaan Next.js di `public/` (`next.svg`, `vercel.svg`, `file.svg`, `globe.svg`, `window.svg`) **hanya setelah** `grep` membuktikan tidak ada referensi di kode. Jika ada yang dipakai, biarkan.
- Ganti `README.md` bawaan create-next-app dengan dokumentasi singkat: stack, cara menjalankan, daftar env (terutama `NEXT_PUBLIC_SITE_URL`), dan bagian "SEO" yang menjelaskan `lib/seo-config.ts`, pola metadata, JSON-LD, dan checklist deploy.

---

## 6. VERIFIKASI (WAJIB)

Jalankan dan lampirkan hasilnya di laporan:
1. `npx tsc --noEmit`, `npm run lint`, `npm run build` harus lolos.
2. **Bukti tampilan tidak berubah**: bandingkan `git diff` (atau `.seo-backup`) dan konfirmasi bahwa **tidak ada** perubahan pada `className`, teks JSX yang tampil, atau struktur elemen, kecuali penambahan atribut `loading`/`decoding`/`alt` dan elemen `<script type="application/ld+json">`. Tampilkan ringkasan diff per file.
3. Jalankan `npm run start` (atau dev) dan periksa HTML hasil render dengan `curl` untuk: `/`, `/packages`, `/packages/one-day`, `/trips/<slug-contoh-jika-ada-data>`, `/artikel`, `/artikel/<slug>`, `/destinasi`, `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest`. Cek:
   - `<title>` tidak ganda dan satu kali suffix brand.
   - Ada `<link rel="canonical">` absolut dan benar, `og:*`, `twitter:*`.
   - JSON-LD valid (parse sebagai JSON; tipe sesuai).
   - `/trips/slug-yang-tidak-ada` mengembalikan **HTTP 404**.
   - `/admin`, `/account`, `/login`, `/register` punya `<meta name="robots" content="noindex...">` (kecuali yang diblokir robots.txt, jelaskan).
   - Sitemap tidak berisi query string, tidak berisi halaman privat/draft.
4. Jika tidak ada database lokal sehingga halaman dinamis tidak bisa dirender, jelaskan keterbatasannya dan verifikasi dengan membaca kode + build.

---

## 7. LAPORAN AKHIR (buat file `SEO_CHANGELOG.md` di root proyek)

Isi:
1. **Bukti konsistensi brand/domain**: hasil `grep` akhir yang membuktikan `tripbanyuwangi.id` tidak tersisa di kode, dan nama lama tidak tersisa di metadata/schema.
2. **Daftar file** baru/diubah per fase dan alasan SEO singkat.
3. **Hal yang tidak diterapkan** (bagian 4 plus apa pun yang kamu lewati) beserta alasannya.
4. **Butuh keputusan manusia**: daftar teks UI yang masih memakai nama lama (Tripture / BanyuwangiTrip / Trip Banyuwangi) beserta file dan barisnya, file logo ≥112×112 px, URL profil sosial sungguhan, nomor WhatsApp/telepon resmi, serta data bisnis (izin usaha, dsb.).
5. **Pengecualian** yang dipakai (soft 404 trip) dan hasilnya.
6. **Langkah manual setelah deploy** (untuk pemilik situs): set `NEXT_PUBLIC_SITE_URL`, verifikasi Google Search Console dan kirim sitemap, daftarkan Google Business Profile (NAP sama dengan footer), uji URL di Rich Results Test dan PageSpeed Insights, pantau laporan Indexing dan Core Web Vitals.

---

## 8. DEFINISI SELESAI

- Tidak ada perubahan visual yang dapat dilihat pengguna.
- Tidak ada perubahan perilaku bisnis (booking, pembayaran, auth, cron, API).
- Build, tipe, dan lint lolos.
- Semua poin bagian 5 diterapkan, atau dicatat alasannya di `SEO_CHANGELOG.md`.
